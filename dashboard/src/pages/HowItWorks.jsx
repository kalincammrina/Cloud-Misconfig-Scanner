import { CHECKS } from "../checks.js";

const FLOW = [
  { t: "EventBridge", d: "Starts a scan every 6 hours" },
  { t: "Scanner Lambda", d: "Python + boto3, read-only calls to S3, EC2 and IAM" },
  { t: "DynamoDB", d: "Stores each scan and a pointer to the latest one" },
  { t: "API Lambda", d: "A Function URL that returns the latest scan as JSON" },
  { t: "This website", d: "React, hosted free on GitHub Pages" },
];

const SEV = [
  ["HIGH", "Exposed to the internet right now. Fix today."],
  ["MEDIUM", "Weak but not directly exposed, like an access-key user without MFA."],
  ["LOW", "The scanner couldn't check something. Look at it by hand."],
];

export default function HowItWorks() {
  return (
    <div className="page narrow">
      <div className="page-head">
        <p className="eyebrow">How it works</p>
        <h1>A small, serverless security scanner for AWS</h1>
        <p className="lead">It looks for the three mistakes behind most cloud breaches, using read-only permissions, and costs close to nothing to run.</p>
      </div>

      <section className="panel">
        <h2>The flow</h2>
        <ol className="flow">
          {FLOW.map((s, i) => (
            <li key={s.t}><span className="flow-n">{i + 1}</span><b>{s.t}</b><small>{s.d}</small></li>
          ))}
        </ol>
      </section>

      <section className="panel">
        <h2>What it checks</h2>
        <div className="checks">
          {Object.entries(CHECKS).map(([id, c]) => (
            <article key={id} className="check">
              <span className="tag">{c.short}</span>
              <h3>{c.label}</h3>
              <p>{c.what}</p>
              <p className="muted">{c.why}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="panel">
        <h2>Severity levels</h2>
        <ul className="sevlist">
          {SEV.map(([s, d]) => <li key={s}><span className={`badge ${s.toLowerCase()}`}>{s}</span>{d}</li>)}
        </ul>
        <p className="muted small">The security score starts at 100 and loses 10 per high, 4 per medium and 1 per low finding.</p>
      </section>

      <section className="panel">
        <h2>Use it on your own account</h2>
        <ol className="steps">
          <li>Deploy the infrastructure: <code>cd infra && terraform init && terraform apply</code></li>
          <li>Run a first scan: <code>aws lambda invoke --function-name misconfig-scanner out.json</code></li>
          <li>Copy the <code>api_url</code> output and build the site with it: <code>VITE_API_URL=&lt;api_url&gt; npm run build</code></li>
          <li>Open the site. The "Demo data" badge disappears once it's reading your account.</li>
        </ol>
        <div className="note">
          <b>Read-only by design.</b> The scanner's IAM role uses the AWS-managed <code>SecurityAudit</code> policy (read-only) and may only write to its own DynamoDB table. It never changes your resources; fixes are yours to run.
        </div>
      </section>
    </div>
  );
}
