import { useCallback, useEffect, useMemo, useState } from "react";
import { sample } from "./sampleData.js";
import { CHECKS, SEVERITIES, keyOf, scoreOf, unknownCheck } from "./checks.js";
import Overview from "./pages/Overview.jsx";
import Findings from "./pages/Findings.jsx";
import HowItWorks from "./pages/HowItWorks.jsx";
import FindingDetail from "./components/FindingDetail.jsx";

const API_URL = import.meta.env.VITE_API_URL;
const ROUTES = [
  { id: "overview", label: "Overview" },
  { id: "findings", label: "Findings" },
  { id: "how-it-works", label: "How it works" },
];
const ACK_KEY = "misconfig-scanner.acknowledged";

const routeFromHash = () => {
  const h = location.hash.slice(1);
  return ROUTES.some((r) => r.id === h) ? h : "overview";
};

function loadAck() {
  try { return new Set(JSON.parse(localStorage.getItem(ACK_KEY) || "[]")); } catch { return new Set(); }
}

export const checkInfo = (id) => CHECKS[id] || unknownCheck(id);

const DEFAULT_FILTERS = { q: "", sev: [], type: "ALL", region: "ALL", sort: "severity", showAck: true };

export default function App() {
  const boot = window.claude?.hot?.data || {};
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [route, setRoute] = useState(routeFromHash);
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS, ...(boot.filters || {}) });
  const [ack, setAck] = useState(loadAck);
  const [openKey, setOpenKey] = useState(null);

  // ---- data ------------------------------------------------------------
  const load = useCallback(() => {
    setError(null);
    if (!API_URL) { setData(sample); return; }
    setData(null);
    fetch(API_URL)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  // ---- routing (plain #name) ------------------------------------------
  useEffect(() => {
    const onHash = () => setRoute(routeFromHash());
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, []);
  const go = (id, patch) => {
    if (patch) setFilters((f) => ({ ...f, ...patch }));
    if (location.hash.slice(1) !== id) location.hash = id;
    setRoute(id);
    window.scrollTo({ top: 0 });
  };

  // ---- remember filters across reloads of a new version ----------------
  useEffect(() => { window.claude?.hot?.snapshot?.(() => ({ filters })); }, [filters]);

  const toggleAck = (k) => setAck((prev) => {
    const next = new Set(prev);
    next.has(k) ? next.delete(k) : next.add(k);
    try { localStorage.setItem(ACK_KEY, JSON.stringify([...next])); } catch { /* storage unavailable */ }
    return next;
  });

  const findings = useMemo(() => (data?.findings || []).map((f) => ({ ...f, key: keyOf(f) })), [data]);
  const open = findings.filter((f) => !ack.has(f.key));
  const counts = Object.fromEntries(SEVERITIES.map((s) => [s, open.filter((f) => f.severity === s).length]));
  const openFinding = findings.find((f) => f.key === openKey) || null;

  let body;
  if (error) {
    body = (
      <section className="state">
        <h1>Couldn't load scan results</h1>
        <p>The API answered: <code>{error}</code>. Check that <code>VITE_API_URL</code> is the <code>api_url</code> output from Terraform and that the dashboard's address is allowed in the Lambda's CORS settings.</p>
        <button className="btn primary" onClick={load}>Try again</button>
      </section>
    );
  } else if (!data) {
    body = <section className="state"><div className="spinner" aria-hidden="true" /><p>Loading scan results…</p></section>;
  } else if (!data.scan_id) {
    body = (
      <section className="state">
        <h1>No scans yet</h1>
        <p>Run the scanner once: <code>aws lambda invoke --function-name misconfig-scanner out.json</code>, then reload this page.</p>
        <button className="btn primary" onClick={load}>Reload</button>
      </section>
    );
  } else if (route === "findings") {
    body = <Findings findings={findings} ack={ack} filters={filters} setFilters={setFilters}
                     reset={() => setFilters(DEFAULT_FILTERS)} onOpen={setOpenKey} />;
  } else if (route === "how-it-works") {
    body = <HowItWorks />;
  } else {
    body = <Overview data={data} findings={findings} open={open} counts={counts}
                     score={scoreOf(open)} go={go} onOpen={setOpenKey} />;
  }

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <header className="top">
        <div className="bar">
          <a className="brand" href="#overview" onClick={(e) => { e.preventDefault(); go("overview"); }}>
            <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
              <path d="M16 2 4 7v8c0 7.5 5.1 13.4 12 15 6.9-1.6 12-7.5 12-15V7L16 2Z" fill="#3b4fd8" />
              <path d="m11 16 3.5 3.5L21.5 12" fill="none" stroke="#f7e463" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>Misconfig Scanner</span>
          </a>
          <nav aria-label="Main">
            {ROUTES.map((r) => (
              <a key={r.id} href={`#${r.id}`} aria-current={route === r.id ? "page" : undefined}
                 onClick={(e) => { e.preventDefault(); go(r.id); }}>
                {r.label}
                {r.id === "findings" && data?.scan_id && <span className="pill">{open.length}</span>}
              </a>
            ))}
          </nav>
          {data?.scan_id && (
            <div className="scanmeta">
              {(data.demo || !API_URL) && <span className="demo" title="Set VITE_API_URL to show your own AWS account">Demo data</span>}
            </div>
          )}
        </div>
      </header>

      <main id="main">{body}</main>

      <footer className="foot">
        <p>Scans AWS for public S3 buckets, internet-open security groups and IAM users without MFA, using read-only permissions.</p>
        <p>Built by P Kalin Cammrina · <a href="https://github.com/kalincammrina/cloud-misconfig-scanner">Source on GitHub</a></p>
      </footer>

      {openFinding && (
        <FindingDetail finding={openFinding} acknowledged={ack.has(openFinding.key)}
                       onToggleAck={() => toggleAck(openFinding.key)} onClose={() => setOpenKey(null)} />
      )}
    </>
  );
}
