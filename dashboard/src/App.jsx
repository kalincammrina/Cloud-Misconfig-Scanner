import { useEffect, useMemo, useState } from "react";
import { sample } from "./sampleData.js";

const API_URL = import.meta.env.VITE_API_URL;
const LABELS = {
  S3_PUBLIC_BUCKET: "Public S3 bucket",
  SG_OPEN_TO_WORLD: "Open security group",
  IAM_USER_NO_MFA: "IAM user without MFA",
};

export default function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState("ALL");

  useEffect(() => {
    if (!API_URL) {
      setData(sample);
      return;
    }
    fetch(API_URL)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);

  const rows = useMemo(() => {
    if (!data) return [];
    return filter === "ALL" ? data.findings : data.findings.filter((f) => f.severity === filter);
  }, [data, filter]);

  if (error) return <main><p className="error">Could not load findings: {error}</p></main>;
  if (!data) return <main><p>Loading…</p></main>;
  if (!data.scan_id) return <main><p>No scans yet. Invoke the scanner Lambda once.</p></main>;

  const s = data.summary || {};
  return (
    <main>
      <header>
        <h1>Cloud Misconfiguration Scanner</h1>
        <p className="muted">
          Scan {data.scan_id}
          {!API_URL && " · demo data (set VITE_API_URL to use your account)"}
        </p>
      </header>

      <section className="tiles">
        {["HIGH", "MEDIUM", "LOW"].map((sev) => (
          <button key={sev} className={`tile ${sev.toLowerCase()} ${filter === sev ? "active" : ""}`}
                  onClick={() => setFilter(filter === sev ? "ALL" : sev)}>
            <span className="count">{s[sev] ?? 0}</span>
            <span>{sev}</span>
          </button>
        ))}
      </section>

      <table>
        <thead>
          <tr><th>Severity</th><th>Check</th><th>Resource</th><th>Region</th><th>Details</th></tr>
        </thead>
        <tbody>
          {rows.map((f) => (
            <tr key={`${f.check}-${f.resource}-${f.message}`}>
              <td><span className={`badge ${f.severity.toLowerCase()}`}>{f.severity}</span></td>
              <td>{LABELS[f.check] ?? f.check}</td>
              <td><code>{f.resource}</code></td>
              <td>{f.region}</td>
              <td>{f.message}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan="5">No findings 🎉</td></tr>}
        </tbody>
      </table>
    </main>
  );
}
