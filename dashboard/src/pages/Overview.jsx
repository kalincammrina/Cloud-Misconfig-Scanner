import { CHECKS, SEVERITIES } from "../checks.js";
import { checkInfo } from "../App.jsx";
import { SEV_ORDER, fmtDate, timeAgo } from "../util.js";

function grade(score) {
  if (score >= 90) return { word: "Good", tone: "low" };
  if (score >= 60) return { word: "Needs work", tone: "medium" };
  return { word: "At risk", tone: "high" };
}

function ScoreRing({ score }) {
  const r = 52, c = 2 * Math.PI * r, g = grade(score);
  return (
    <div className="score">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={r} className="track" />
        <circle cx="60" cy="60" r={r} className={`arc ${g.tone}`} strokeDasharray={`${(score / 100) * c} ${c}`} />
      </svg>
      <div className="score-num"><strong>{score}</strong><span>/ 100</span></div>
      <p className={`grade ${g.tone}`}>{g.word}</p>
    </div>
  );
}

export default function Overview({ data, findings, open, counts, score, go, onOpen }) {
  const last = findings[0]?.found_at;
  const priorities = [...open].sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity]).slice(0, 4);
  const byType = Object.keys(CHECKS).map((id) => ({
    id, label: CHECKS[id].label,
    sev: SEVERITIES.map((s) => open.filter((f) => f.check === id && f.severity === s).length),
  }));
  const maxType = Math.max(1, ...byType.map((t) => t.sev.reduce((a, b) => a + b, 0)));
  const history = data.history || [];
  const maxHist = Math.max(1, ...history.map((h) => h.HIGH + h.MEDIUM + h.LOW));
  const prev = history.length > 1 ? history[history.length - 2] : null;
  const regions = Object.entries(open.reduce((m, f) => ((m[f.region] = (m[f.region] || 0) + 1), m), {}))
    .sort((a, b) => b[1] - a[1]);
  const totalNow = open.length;
  const totalPrev = prev ? prev.HIGH + prev.MEDIUM + prev.LOW : null;

  const headline = counts.HIGH
    ? `${counts.HIGH} high-risk ${counts.HIGH === 1 ? "issue needs" : "issues need"} fixing`
    : open.length ? "No high-risk issues: tidy up the rest" : "All clear: no open findings";

  return (
    <div className="page">
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">Latest scan · {last ? `${timeAgo(last)} (${fmtDate(last)})` : data.scan_id}</p>
          <h1>{headline}</h1>
          <p className="lead">
            {totalNow} open {totalNow === 1 ? "finding" : "findings"} across S3, security groups and IAM
            {totalPrev !== null && totalPrev !== totalNow &&
              <> · <span className={totalNow > totalPrev ? "up" : "down"}>
                {totalNow > totalPrev ? "▲" : "▼"} {Math.abs(totalNow - totalPrev)} since the previous scan</span></>}
          </p>
          <div className="tiles">
            {SEVERITIES.map((s) => (
              <button key={s} className={`tile ${s.toLowerCase()}`} onClick={() => go("findings", { sev: [s] })}>
                <strong>{counts[s]}</strong>
                <span>{s[0] + s.slice(1).toLowerCase()}</span>
                <small>View →</small>
              </button>
            ))}
          </div>
        </div>
        <ScoreRing score={score} />
      </section>

      <section className="grid2">
        <div className="panel">
          <div className="panel-head">
            <h2>Fix these first</h2>
            <a href="#findings" onClick={(e) => { e.preventDefault(); go("findings", { sev: [] }); }}>All findings →</a>
          </div>
          {priorities.length === 0 ? <p className="muted">Nothing open. Nice work.</p> : (
            <ol className="prio">
              {priorities.map((f) => (
                <li key={f.key}>
                  <button onClick={() => onOpen(f.key)}>
                    <span className={`badge ${f.severity.toLowerCase()}`}>{f.severity}</span>
                    <span className="prio-main">
                      <b>{f.message}</b>
                      <small>{checkInfo(f.check).label} · <code>{f.resource}</code></small>
                    </span>
                    <span className="chev" aria-hidden="true">›</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="panel">
          <h2>Open findings by type</h2>
          <div className="bars">
            {byType.map((t) => {
              const total = t.sev.reduce((a, b) => a + b, 0);
              return (
                <button key={t.id} className="barrow" onClick={() => go("findings", { type: t.id, sev: [] })}>
                  <span className="barlabel">{t.label}<b>{total}</b></span>
                  <span className="btrack">
                    {SEVERITIES.map((s, i) => t.sev[i] > 0 && (
                      <span key={s} className={`seg ${s.toLowerCase()}`} style={{ width: `${(t.sev[i] / maxType) * 100}%` }}
                            title={`${t.sev[i]} ${s}`} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="legend">
            {SEVERITIES.map((s) => <span key={s}><i className={`dot ${s.toLowerCase()}`} />{s[0] + s.slice(1).toLowerCase()}</span>)}
          </div>
        </div>
      </section>

      <section className="grid2">
        <div className="panel">
          <h2>Scan history</h2>
          {history.length < 2 ? (
            <p className="muted">History appears after a few scans. The scanner runs every 6 hours.</p>
          ) : (
            <>
              <div className="hist" role="img" aria-label={`Findings per scan, last ${history.length} scans`}>
                {history.map((h) => {
                  const tot = h.HIGH + h.MEDIUM + h.LOW;
                  return (
                    <div key={h.scan_id} className="hcol" title={`${fmtDate(h.at)}: ${h.HIGH} high, ${h.MEDIUM} medium, ${h.LOW} low`}>
                      <span className="hnum">{tot}</span>
                      <span className="hstack" style={{ height: `${(tot / maxHist) * 100}%` }}>
                        {["LOW", "MEDIUM", "HIGH"].map((s) => h[s] > 0 &&
                          <span key={s} className={`seg ${s.toLowerCase()}`} style={{ flexGrow: h[s] }} />)}
                      </span>
                      <span className="hlabel">{fmtDate(h.at).split(",")[0]}</span>
                    </div>
                  );
                })}
              </div>
              <p className="muted small">One bar per scan (every 6 h), newest on the right.</p>
            </>
          )}
        </div>

        <div className="panel">
          <h2>Where they are</h2>
          <ul className="regions">
            {regions.map(([r, n]) => (
              <li key={r}>
                <button onClick={() => go("findings", { region: r, sev: [] })}>
                  <span>{r === "global" ? "Global (S3, IAM)" : r}</span><b>{n}</b>
                </button>
              </li>
            ))}
          </ul>
          <p className="muted small">S3 buckets and IAM users are account-wide, so they show as Global.</p>
        </div>
      </section>
    </div>
  );
}
