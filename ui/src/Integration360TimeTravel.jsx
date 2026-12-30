import React, { useEffect, useState } from "react";

/**
 * Time travel on one pipeline and business date, from Integration 360's /timeline: every moment the date was seen (a verdict
 * change, a count change, a correction, a run, a note) on one line, a slider to stand at any of them, the date as it stood
 * there, and what changed between then and now (or between two moments). Pure drawing: the timeline comes in as a prop.
 */
const MONO = "ui-monospace, Menlo, monospace";
const TEAL = "#0e8f7e", RED = "#cc3344", AMBER = "#e0a13d", NAVY = "#10193b", BLUE = "#1168bd", PURPLE = "#5b3fa6";
const n = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString());
const when = (v) => String(v || "").replace("T", " ").slice(0, 16);
const KIND = { verdict: ["verdict", NAVY], counts: ["counts", BLUE], correction: ["correction", PURPLE], run: ["run", "#b8800f"], note: ["note", "#5c7c94"], file: ["file", TEAL] };
const TONE = { green: TEAL, amber: "#b8800f", red: RED, none: "#5c7c94" };

export function stateSummary(st) {
  if (!st) return "";
  const v = st.verdict;
  return v ? `${v.status || "none"} · complete ${v.completeness || "?"} · on time ${v.timeliness || "?"} · correct ${v.correctness || "?"}${v.reason ? ` · ${v.reason}` : ""}` : "not judged yet";
}

/** The moments numbered as versions of the date: version 0 is the first thing Integration 360 saw, every later moment is one more. */
export function versionsOf(events) {
  return (events || []).map((e, i) => ({ version: i, timestamp: e.at, operation: e.kind === "verdict" ? "JUDGE" : e.kind === "counts" ? "RECONCILE" : e.kind === "correction" ? `CORRECT ${String(e.subkind || "").toUpperCase()}` : e.kind === "run" ? "RUN" : e.kind === "file" ? `FILE ${e.status || ""}`.trim() : "NOTE",
    parameters: e.kind === "counts" || e.kind === "file" ? { interface: e.interface } : e.kind === "correction" ? { file: e.file_name || "" } : e.kind === "run" ? { run: e.run_key ? String(e.run_key).split(":").slice(1).join(":") : "" } : e.kind === "verdict" ? { status: e.status } : {},
    metrics: e.kind === "counts" ? { promised: e.detail.promised, loaded: e.detail.loaded, held: e.detail.held, passed: e.detail.passed, merged: e.detail.merged, landed: e.detail.landed }
      : e.kind === "verdict" ? { held_rows: e.detail.held_rows, failing_checks: e.detail.failing_checks } : e.kind === "correction" ? { rows: e.detail && e.detail.after_rows } : {},
    event: e }));
}

/** The change ledger between two versions: one line per thing that changed, a before line and an after line for a value that
 * moved, and an "appeared" line for something seen for the first time. */
export function changeFeed(events, fromV, toV) {
  const lo = Math.min(fromV, toV), hi = Math.max(fromV, toV);
  const out = [];
  const lastVerdict = {}, lastCounts = {};
  (events || []).forEach((e, v) => {
    if (v > hi) return;
    if (e.kind === "verdict") {
      const prev = lastVerdict.v; lastVerdict.v = e; lastVerdict.at = v;
      if (v > lo) {
        if (prev) ["status", "completeness", "timeliness", "correctness", "closed", "held_rows", "failing_checks", "reason"].forEach((k) => { const a = k === "status" ? prev.status : prev.detail[k], b = k === "status" ? e.status : e.detail[k]; if ((a == null ? null : String(a)) !== (b == null ? null : String(b))) { out.push({ change: "before", version: v, at: e.at, entity: "verdict", key: k, value: a }); out.push({ change: "after", version: v, at: e.at, entity: "verdict", key: k, value: b }); } });
        else out.push({ change: "appeared", version: v, at: e.at, entity: "verdict", key: "status", value: e.status });
      }
    } else if (e.kind === "counts") {
      const prev = lastCounts[e.interface]; lastCounts[e.interface] = e;
      if (v > lo) {
        if (prev) ["status", "promised", "loaded", "staged", "held", "passed", "merged", "landed"].forEach((k) => { const a = prev.detail[k], b = e.detail[k]; if ((a == null ? null : String(a)) !== (b == null ? null : String(b))) { out.push({ change: "before", version: v, at: e.at, entity: e.interface, key: k, value: a }); out.push({ change: "after", version: v, at: e.at, entity: e.interface, key: k, value: b }); } });
        else out.push({ change: "appeared", version: v, at: e.at, entity: e.interface, key: "counts", value: `promised ${e.detail.promised ?? ""} loaded ${e.detail.loaded ?? ""}` });
      }
    } else if (v > lo) {
      out.push({ change: "appeared", version: v, at: e.at, entity: e.kind === "correction" ? `correction ${e.subkind || ""}`.trim() : e.kind, key: e.file_name || (e.run_key ? String(e.run_key).split(":").slice(1).join(":") : e.kind), value: e.title });
    }
  });
  return out;
}

const LONG_S = 8;   // after this many seconds of waiting the screen says what it is probably waiting on

export default function Integration360TimeTravel({ t = {}, p, date, timeline, asOf, onAsOf, compare, onCompare, onRetry }) {
  const th = { text: t.text || NAVY, sub: t.sub || "#5c7c94", panel: t.panel || "#fff", border: t.border || "#d9dee3" };
  const [open, setOpen] = useState(null);
  // how long the screen has waited for the service: a long wait is told, not hidden behind a spinner
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    if (timeline) return undefined;
    setWaited(0);
    const id = setInterval(() => setWaited((w) => w + 1), 1000);
    return () => clearInterval(id);
  }, [timeline, date]);
  const retryBtn = onRetry ? <button type="button" onClick={onRetry} style={{ font: "inherit", fontSize: 11.5, padding: "3px 10px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: th.text, cursor: "pointer", marginLeft: 8 }}>try again</button> : null;
  if (!timeline) return (
    <div data-time-travel="loading" data-waited={waited} style={{ marginTop: 10, color: th.sub, fontSize: 12 }}>
      Reading every moment the date was seen…{waited >= 3 ? ` ${waited} s` : ""}
      {waited >= LONG_S && <div style={{ marginTop: 6, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${AMBER}`, borderRadius: 8, padding: "6px 12px", color: th.text }}>
        Still waiting. The service is reading the date's events from the hub and the store, and the planned schedule from the Airflow metadata database. A wait this long usually means one of those connections is not answering, most often the Airflow database from a laptop outside the cluster. The service log prints <span style={{ fontFamily: MONO }}>timeline slow</span> with the part that took the time.{retryBtn}
      </div>}
    </div>);
  if (timeline.error) return <div data-time-travel="error" style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${RED}`, borderRadius: 10, padding: "10px 14px", fontSize: 12.5 }}><b style={{ color: RED }}>The timeline could not be read.</b> <span style={{ color: th.sub }}>{timeline.error}</span>{retryBtn}</div>;
  const events = timeline.events || [], moments = timeline.moments || [];
  if (!events.length) return <div data-time-travel="empty" style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px", fontSize: 12.5, color: th.sub }}>Integration 360 has not seen this date yet. The first collection records what it finds; every later observation that changes something adds a moment here.</div>;
  // standing at a moment means everything recorded up to and including that timestamp: the last index at or before it
  const lastAt = (m0) => { let i = -1; moments.forEach((m, k) => { if (m <= m0) i = k; }); return i < 0 ? Math.max(0, moments.findIndex((m) => m >= m0)) : i; };
  const idx = asOf ? lastAt(asOf) : moments.length - 1;
  const at = moments[idx] || moments[moments.length - 1];
  const stThen = timeline.as_of || timeline.now, stNow = timeline.now, diff = timeline.diff;
  const cell = { padding: "4px 8px", verticalAlign: "top" };
  const head = (cols) => <thead><tr style={{ color: th.sub, textAlign: "left" }}>{cols.map((h) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}`, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>;
  const verdictBox = (label, st, tone) => { const v = st && st.verdict; return (
    <div style={{ background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${v ? TONE[v.status] || TONE.none : th.border}`, borderRadius: 10, padding: "10px 14px", minWidth: 0 }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4 }}>{label}{st && st.as_of ? <span style={{ fontFamily: MONO, fontWeight: 400, textTransform: "none", letterSpacing: 0 }}> · {when(st.as_of)}</span> : null}</div>
      {v ? <>
        <div style={{ fontSize: 16, fontWeight: 800, color: TONE[v.status] || th.text, fontFamily: MONO }}>{v.status}</div>
        <div style={{ fontSize: 11.5, color: th.text, marginTop: 2 }}>complete <b>{v.completeness || "?"}</b> · on time <b>{v.timeliness || "?"}</b> · correct <b>{v.correctness || "?"}</b>{v.closed ? <> · date <b>{v.closed}</b></> : null}</div>
        <div style={{ fontSize: 11.5, color: th.sub, marginTop: 2 }}>{v.reason || ""}{v.failed_task ? ` · ${v.failed_task}${v.error_code ? ` (${v.error_code})` : ""}` : ""}</div>
      </> : <div style={{ fontSize: 12, color: th.sub }}>not judged yet at that moment</div>}
      <div style={{ fontSize: 11, color: th.sub, marginTop: 4 }}>{(st && st.counts || []).length} interfaces · {(st && st.corrections || []).length} corrections · {(st && st.runs || []).length} runs · {(st && st.notes || []).length} notes seen by then</div>
    </div>); };
  return (
    <div data-time-travel={events.length} style={{ marginTop: 10 }}>
      <div style={{ background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px 12px" }}>
        <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
          <b style={{ fontSize: 12.5, color: th.text }}>Time travel · {p.name} · <span style={{ fontFamily: MONO }}>{date}</span></b>
          <span>{events.length} moments from {when(timeline.first_seen)} to {when(timeline.last_seen)} · drag to stand at a moment; the date is shown as it stood then, and what changed since</span>
        </div>
        <div data-time-slider style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr auto", gap: 12, alignItems: "center" }}>
          <input type="range" min={0} max={Math.max(0, moments.length - 1)} value={idx} onChange={(e) => onAsOf && onAsOf(moments[Number(e.target.value)])} aria-label="moment" style={{ width: "100%" }} />
          <span style={{ fontFamily: MONO, fontSize: 12, color: th.text, whiteSpace: "nowrap" }}>{when(at)}{idx === moments.length - 1 ? <span style={{ color: th.sub }}> · now</span> : null}</span>
        </div>
        <div data-time-strip style={{ display: "flex", gap: 2, marginTop: 6, overflowX: "auto", paddingBottom: 2 }}>
          {events.map((e, i) => { const k = KIND[e.kind] || [e.kind, th.sub]; const sel = i === idx; return (
            <span key={i} role="link" tabIndex={0} title={`${when(e.at)} · ${e.kind}: ${e.title}`} onClick={() => { onAsOf && onAsOf(e.at); setOpen(i); }}
              data-moment={e.kind} style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 7px", borderRadius: 6, fontSize: 10.5, cursor: "pointer", whiteSpace: "nowrap",
                background: sel ? NAVY : "#f1f4f8", color: sel ? "#fff" : th.text, border: `1px solid ${sel ? NAVY : th.border}` }}>
              <span style={{ width: 7, height: 7, borderRadius: 7, background: e.kind === "verdict" ? (TONE[e.status] || TONE.none) : k[1] }} /> {k[0]}{e.interface ? ` ${e.interface}` : ""}{e.subkind ? ` ${e.subkind}` : ""}
            </span>); })}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8, fontSize: 11.5, color: th.sub }}>
          <span>Compare with</span>
          <select value={compare || ""} onChange={(e) => onCompare && onCompare(e.target.value || null)} aria-label="compare moment" style={{ font: "inherit", fontSize: 11.5, padding: "3px 6px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: th.text }}>
            <option value="">now</option>{moments.map((m, i) => <option key={m + i} value={m}>{when(m)} · {(events[i] || {}).kind}</option>)}
          </select>
          {asOf && <button type="button" onClick={() => { onAsOf && onAsOf(null); onCompare && onCompare(null); }} style={{ font: "inherit", fontSize: 11.5, padding: "3px 10px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: th.text, cursor: "pointer" }}>Back to now</button>}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 10 }}>
        {verdictBox(compare ? "Compared moment" : "At that moment", compare ? timeline.compare : stThen)}
        {verdictBox(compare ? "Chosen moment" : "Now", compare ? stThen : stNow)}
      </div>

      {diff && (diff.verdict.length || diff.counts.length || diff.corrections_added.length || diff.runs_added.length) ? (
        <div data-time-diff style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${PURPLE}`, borderRadius: 10, padding: "10px 14px 12px" }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: th.text, marginBottom: 6 }}>What changed {compare ? "between the two moments" : "since then"}</div>
          {diff.verdict.length > 0 && <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, marginBottom: 8 }}>{head(["Verdict", "Was", "Now"])}<tbody>{diff.verdict.map((d) => <tr key={d.field} data-diff-verdict={d.field}><td style={{ ...cell, color: th.sub }}>{d.field.replace("_", " ")}</td><td style={{ ...cell, fontFamily: MONO, color: RED }}>{String(d.from == null ? "" : d.from)}</td><td style={{ ...cell, fontFamily: MONO, color: TEAL }}>{String(d.to == null ? "" : d.to)}</td></tr>)}</tbody></table>}
          {diff.counts.length > 0 && <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, marginBottom: 8 }}>{head(["Interface", "What moved"])}<tbody>{diff.counts.map((c) => <tr key={c.interface} data-diff-counts={c.interface}><td style={{ ...cell, fontFamily: MONO, color: th.text }}>{c.interface}</td><td style={{ ...cell, fontFamily: MONO }}>{Object.entries(c.changed).map(([k, v]) => <span key={k} style={{ marginRight: 12 }}><span style={{ color: th.sub }}>{k} </span><span style={{ color: RED }}>{v.from == null ? "none" : (k === "status" ? String(v.from) : n(v.from))}</span> → <span style={{ color: TEAL }}>{v.to == null ? "none" : (k === "status" ? String(v.to) : n(v.to))}</span></span>)}</td></tr>)}</tbody></table>}
          {diff.corrections_added.length > 0 && <div style={{ fontSize: 11.5, color: th.text }}><b>Corrections seen in between:</b> {diff.corrections_added.map((c, i) => <div key={i} style={{ fontFamily: MONO, fontSize: 11, color: PURPLE, marginTop: 2 }}>{when(c.at)} · {c.title}</div>)}</div>}
          {diff.runs_added.length > 0 && <div style={{ fontSize: 11.5, color: th.text, marginTop: 4 }}><b>Runs in between:</b> {diff.runs_added.map((r, i) => <span key={i} style={{ fontFamily: MONO, fontSize: 11, marginLeft: 6 }}>{when(r.at)} {r.title}</span>)}</div>}
        </div>) : (asOf || compare) ? <div data-time-diff="none" style={{ marginTop: 10, fontSize: 11.5, color: th.sub }}>Nothing changed between the two moments.</div> : null}

      {(() => {
        // the version ledger: every moment numbered, and the change ledger between the two versions in play
        const versions = versionsOf(events);
        const toV = asOf ? idx : versions.length - 1;
        const fromV = compare ? lastAt(compare) : (asOf ? idx : Math.max(0, versions.length - 2));
        const feed = asOf || compare ? changeFeed(events, compare ? fromV : fromV, compare ? toV : versions.length - 1) : [];
        const lo = Math.min(fromV, compare ? toV : versions.length - 1), hi = Math.max(fromV, compare ? toV : versions.length - 1);
        const CT = { appeared: [BLUE, "#e3eefb"], before: [RED, "#fae0e2"], after: [TEAL, "#e6f4f2"] };
        return (
          <div data-version-ledger style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${BLUE}`, borderRadius: 10, padding: "10px 14px 12px" }}>
            <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}>
              <b style={{ fontSize: 12.5, color: th.text }}>Version ledger</b>
              <span style={{ fontSize: 11, color: th.sub }}>every moment the date was seen is a version of the date; you are standing at version {asOf ? idx : versions.length - 1} ({when(at)}){asOf || compare ? `, compared with version ${lo === (asOf ? idx : versions.length - 1) ? hi : lo}` : ""}; click a version to stand there</span>
            </div>
            <table data-version-history style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
              {head(["Version", "When", "What happened", "On what", "Figures"])}
              <tbody>{versions.slice().reverse().map((v) => <tr key={v.version} onClick={() => onAsOf && onAsOf(v.timestamp)} style={{ cursor: "pointer", background: v.version === (asOf ? idx : versions.length - 1) ? "#f1f4f8" : (v.version === fromV && (asOf || compare)) ? "#fdf6e7" : "transparent" }}>
                <td style={{ ...cell, fontFamily: MONO, fontWeight: 700, color: th.text }}>{v.version}</td><td style={{ ...cell, fontFamily: MONO, color: th.sub }}>{when(v.timestamp)}</td>
                <td style={{ ...cell, fontFamily: MONO, color: v.operation === "JUDGE" ? (TONE[v.event.status] || th.text) : v.operation.startsWith("CORRECT") ? PURPLE : v.operation === "RECONCILE" ? BLUE : th.text }}>{v.operation}</td>
                <td style={{ ...cell, fontFamily: MONO, fontSize: 10.5, color: th.sub }}>{Object.entries(v.parameters).map(([k, x]) => `${k}: ${x}`).join(", ")}</td>
                <td style={{ ...cell, fontFamily: MONO, fontSize: 10.5, color: th.sub }}>{Object.entries(v.metrics).filter(([, x]) => x != null).map(([k, x]) => `${k}: ${n(x)}`).join(", ")}</td>
              </tr>)}</tbody>
            </table>
            {(asOf || compare) && (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: th.text, marginBottom: 4 }}>Change ledger · version {lo} to version {hi} · {feed.length} lines</div>
                {feed.length ? <table data-change-ledger style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
                  {head(["Change", "Version", "When", "What", "Field", "Value"])}
                  <tbody>{feed.map((c, i) => { const col = CT[c.change] || [th.text, "#eef2f6"]; return (
                    <tr key={i} data-change={c.change}>
                      <td style={cell}><span style={{ fontSize: 10.5, fontWeight: 700, padding: "1px 7px", borderRadius: 6, background: col[1], color: col[0] }}>{c.change}</span></td>
                      <td style={{ ...cell, fontFamily: MONO, color: th.text }}>{c.version}</td><td style={{ ...cell, fontFamily: MONO, color: th.sub }}>{when(c.at)}</td>
                      <td style={{ ...cell, fontFamily: MONO, color: th.text }}>{c.entity}</td><td style={{ ...cell, fontFamily: MONO, color: th.sub }}>{c.key}</td>
                      <td style={{ ...cell, fontFamily: MONO, color: c.change === "before" ? RED : th.text }}>{c.value == null ? "none" : (typeof c.value === "number" ? n(c.value) : String(c.value))}</td>
                    </tr>); })}</tbody>
                </table> : <div style={{ fontSize: 11.5, color: th.sub }}>no change between the two versions</div>}
              </div>)}
          </div>);
      })()}

      <div style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px 12px" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: th.text, marginBottom: 6 }}>Counts as they stood {compare ? "at the chosen moment" : asOf ? "then" : "now"}</div>
        {(stThen.counts || []).length ? <table data-time-counts style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>{head(["Interface", "Status", "Promised", "Loaded", "Staged", "Held", "Passed", "Merged", "Landed", "Seen at"])}
          <tbody>{stThen.counts.map((c) => <tr key={c.interface}><td style={{ ...cell, fontFamily: MONO, color: th.text }}>{c.interface}</td><td style={{ ...cell, fontWeight: 700, color: /QUARANTINED|FAILED/.test(String(c.status)) ? RED : TEAL }}>{c.status || ""}</td>{["promised", "loaded", "staged", "held", "passed", "merged", "landed"].map((k) => <td key={k} style={{ ...cell, fontFamily: MONO, color: k === "held" && c.held ? RED : th.text }}>{n(c[k])}</td>)}<td style={{ ...cell, fontFamily: MONO, color: th.sub }}>{when(c.as_of)}</td></tr>)}</tbody></table>
          : <div style={{ fontSize: 11.5, color: th.sub }}>no counts had been observed by then</div>}
      </div>

      <div style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px 12px" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: th.text, marginBottom: 6 }}>Every moment, oldest first</div>
        <table data-time-events style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>{head(["When", "Kind", "What was seen"])}
          <tbody>{events.map((e, i) => { const k = KIND[e.kind] || [e.kind, th.sub]; return (
            <tr key={i} data-event={e.kind} onClick={() => setOpen(open === i ? null : i)} style={{ cursor: "pointer", background: i === idx ? "#f1f4f8" : "transparent" }}>
              <td style={{ ...cell, fontFamily: MONO, color: th.sub, whiteSpace: "nowrap" }}>{when(e.at)}</td>
              <td style={cell}><span style={{ fontSize: 10.5, fontWeight: 700, padding: "1px 7px", borderRadius: 6, background: "#eef2f6", color: e.kind === "verdict" ? (TONE[e.status] || TONE.none) : k[1] }}>{k[0]}{e.subkind ? ` · ${e.subkind}` : ""}</span></td>
              <td style={{ ...cell, color: th.text }}>{e.title}{open === i && e.detail ? <pre style={{ margin: "4px 0 0", fontFamily: MONO, fontSize: 10.5, color: th.sub, whiteSpace: "pre-wrap" }}>{JSON.stringify(e.detail, null, 1).replace(/[{}"]/g, "")}</pre> : null}</td>
            </tr>); })}</tbody></table>
      </div>
      <div style={{ fontSize: 10.5, color: th.sub, marginTop: 8 }}>A moment is recorded only when an observation changed something: the verdict, an interface's counts, a correction, a run or a note. The hub's row values are not kept here; a dbt snapshot behind the current-state tables is what gives time travel on the values themselves (see the hub design, corrections section).</div>
    </div>);
}
