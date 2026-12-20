import { useEffect, useMemo, useState } from "react";
import { CHECKS, SEVERITIES } from "../checks.js";
import { checkInfo } from "../App.jsx";
import { SEV_ORDER, copyText, timeAgo } from "../util.js";

const SORTS = {
  severity: (a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || a.check.localeCompare(b.check),
  type: (a, b) => a.check.localeCompare(b.check) || SEV_ORDER[a.severity] - SEV_ORDER[b.severity],
  resource: (a, b) => a.resource.localeCompare(b.resource),
  region: (a, b) => a.region.localeCompare(b.region),
};

export default function Findings({ findings, ack, filters, setFilters, reset, onOpen }) {
  const [copied, setCopied] = useState("");
  const set = (patch) => setFilters((f) => ({ ...f, ...patch }));
  const regions = [...new Set(findings.map((f) => f.region))].sort();

  const rows = useMemo(() => {
    const q = filters.q.trim().toLowerCase();
    return findings
      .filter((f) => filters.showAck || !ack.has(f.key))
      .filter((f) => !filters.sev.length || filters.sev.includes(f.severity))
      .filter((f) => filters.type === "ALL" || f.check === filters.type)
      .filter((f) => filters.region === "ALL" || f.region === filters.region)
      .filter((f) => !q || [f.resource, f.message, f.region, checkInfo(f.check).label].join(" ").toLowerCase().includes(q))
      .sort(SORTS[filters.sort] || SORTS.severity);
  }, [findings, ack, filters]);

  const exportRows = rows.map((f) => ({
    Severity: f.severity, Type: checkInfo(f.check).label, Resource: f.resource, Region: f.region,
    Details: f.message, Status: ack.has(f.key) ? "Accepted" : "Open",
  }));

  // Let the viewer export the full filtered list (not just what's on screen).
  useEffect(() => {
    const h = (e) => e.detail?.setRows?.("#findings-table", exportRows);
    addEventListener("claude:export", h);
    return () => removeEventListener("claude:export", h);
  });

  const csv = () => {
    const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const head = Object.keys(exportRows[0] || { Severity: "" });
    return [head.map(esc).join(","), ...exportRows.map((r) => head.map((k) => esc(r[k])).join(","))].join("\n");
  };
  const doCopy = async () => setCopied((await copyText(csv())) ? "Copied as CSV" : "Copy failed");
  useEffect(() => { if (copied) { const t = setTimeout(() => setCopied(""), 2000); return () => clearTimeout(t); } }, [copied]);

  const active = filters.q || filters.sev.length || filters.type !== "ALL" || filters.region !== "ALL" || !filters.showAck;
  const toggleSev = (s) => set({ sev: filters.sev.includes(s) ? filters.sev.filter((x) => x !== s) : [...filters.sev, s] });

  return (
    <div className="page">
      <div className="page-head">
        <h1>Findings</h1>
        <p className="lead">Click a finding to see why it matters and how to fix it.</p>
      </div>

      <div className="toolbar" role="search">
        <label className="search">
          <span className="sr">Search findings</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
          <input id="q" type="search" placeholder="Search bucket, group, user, message…" value={filters.q}
                 onChange={(e) => set({ q: e.target.value })} />
        </label>
        <div className="chips" role="group" aria-label="Severity">
          {SEVERITIES.map((s) => (
            <button key={s} className={`chip ${s.toLowerCase()}`} aria-pressed={filters.sev.includes(s)} onClick={() => toggleSev(s)}>
              <i className={`dot ${s.toLowerCase()}`} />{s[0] + s.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <label className="sel">
          <span>Type</span>
          <select id="type" value={filters.type} onChange={(e) => set({ type: e.target.value })}>
            <option value="ALL">All types</option>
            {Object.entries(CHECKS).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}
          </select>
        </label>
        <label className="sel">
          <span>Region</span>
          <select id="region" value={filters.region} onChange={(e) => set({ region: e.target.value })}>
            <option value="ALL">All regions</option>
            {regions.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <label className="sel">
          <span>Sort</span>
          <select id="sort" value={filters.sort} onChange={(e) => set({ sort: e.target.value })}>
            <option value="severity">Severity</option>
            <option value="type">Type</option>
            <option value="resource">Resource</option>
            <option value="region">Region</option>
          </select>
        </label>
        <label className="switch">
          <input id="showAck" type="checkbox" checked={filters.showAck} onChange={(e) => set({ showAck: e.target.checked })} />
          <span>Show accepted</span>
        </label>
      </div>

      <div className="resultbar">
        <span aria-live="polite">{rows.length} of {findings.length} findings</span>
        <span className="resultbar-actions">
          {active ? <button className="btn ghost" onClick={reset}>Clear filters</button> : null}
          <button className="btn ghost" onClick={doCopy} disabled={!rows.length}>{copied || "Copy as CSV"}</button>
        </span>
      </div>

      {rows.length === 0 ? (
        <div className="empty">
          <p><b>No findings match.</b></p>
          <p className="muted">Try a different search, or clear the filters.</p>
          <button className="btn primary" onClick={reset}>Clear filters</button>
        </div>
      ) : (
        <table className="ftable" id="findings-table">
          <thead>
            <tr><th>Severity</th><th>Type</th><th>Resource</th><th>Region</th><th>Details</th><th><span className="sr">Open</span></th></tr>
          </thead>
          <tbody>
            {rows.map((f) => {
              const accepted = ack.has(f.key);
              return (
                <tr key={f.key} className={accepted ? "accepted" : ""} tabIndex={0}
                    onClick={() => onOpen(f.key)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpen(f.key); } }}
                    aria-label={`${f.severity} ${checkInfo(f.check).label}: ${f.resource}. Open details`}>
                  <td data-l="Severity"><span className={`badge ${f.severity.toLowerCase()}`}>{f.severity}</span></td>
                  <td data-l="Type">{checkInfo(f.check).label}</td>
                  <td data-l="Resource"><code>{f.resource}</code></td>
                  <td data-l="Region">{f.region}</td>
                  <td data-l="Details">
                    {f.message}
                    <small className="muted">{accepted ? "Accepted risk · " : ""}{timeAgo(f.found_at)}</small>
                  </td>
                  <td className="go" aria-hidden="true">›</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
