import { useEffect, useRef, useState } from "react";
import { checkInfo } from "../App.jsx";
import { copyText, fmtDate } from "../util.js";

export default function FindingDetail({ finding: f, acknowledged, onToggleAck, onClose }) {
  const c = checkInfo(f.check);
  const closeRef = useRef(null);
  const [copied, setCopied] = useState(false);
  const cmd = c.fix(f);

  const closeFn = useRef(onClose);
  closeFn.current = onClose;

  useEffect(() => {
    const prev = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e) => { if (e.key === "Escape") closeFn.current(); };
    addEventListener("keydown", onKey);
    document.body.classList.add("noscroll");
    return () => {
      removeEventListener("keydown", onKey);
      document.body.classList.remove("noscroll");
      prev?.focus?.();
    };
  }, []);

  const copy = async () => {
    if (await copyText(cmd)) { setCopied(true); setTimeout(() => setCopied(false), 1800); }
  };

  return (
    <div className="scrim" onClick={onClose}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="dtitle" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <span className={`badge ${f.severity.toLowerCase()}`}>{f.severity}</span>
          <span className="muted">{c.label}</span>
          <button ref={closeRef} className="icon-btn" onClick={onClose} aria-label="Close details">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>

        <h2 id="dtitle">{f.message}</h2>
        <dl className="facts">
          <div><dt>Resource</dt><dd><code>{f.resource}</code></dd></div>
          <div><dt>Region</dt><dd>{f.region}</dd></div>
          <div><dt>Found</dt><dd>{fmtDate(f.found_at)}</dd></div>
        </dl>

        {c.what && <section><h3>What's wrong</h3><p>{c.what}</p></section>}
        {c.why && <section><h3>Why it matters</h3><p>{c.why}</p></section>}
        {c.steps.length > 0 && (
          <section>
            <h3>How to fix it</h3>
            <ol className="steps">{c.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          </section>
        )}
        {cmd && (
          <section>
            <div className="cmd-head">
              <h3>Or with the AWS CLI</h3>
              <button className="btn ghost sm" onClick={copy}>{copied ? "Copied ✓" : "Copy"}</button>
            </div>
            <pre className="cmd"><code>{cmd}</code></pre>
            <p className="muted small">Read the command before you run it in your own account.</p>
          </section>
        )}

        <div className="drawer-foot">
          <button className={`btn ${acknowledged ? "ghost" : "primary"}`} onClick={onToggleAck} aria-pressed={acknowledged}>
            {acknowledged ? "Reopen finding" : "Mark as accepted risk"}
          </button>
          {c.docs && <a className="btn ghost" href={c.docs} target="_blank" rel="noreferrer">AWS docs ↗</a>}
        </div>
        <p className="muted small">"Accepted" is saved in this browser only. It hides the finding from your score; the scanner will still report it.</p>
      </aside>
    </div>
  );
}
