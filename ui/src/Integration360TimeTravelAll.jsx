import React from "react";
import { stateSummary } from "./Integration360TimeTravel.jsx";

/**
 * Time travel across every pipeline for one business date, from Integration 360's /timelines: one slider over the union of
 * every pipeline's moments; at the chosen moment, each pipeline as it stood then beside now, with what changed since. Pure
 * drawing: the timelines come in as a prop.
 */
const MONO = "ui-monospace, Menlo, monospace";
const TEAL = "#0e8f7e", RED = "#cc3344", NAVY = "#10193b", BLUE = "#1168bd", PURPLE = "#5b3fa6";
const TONE = { green: TEAL, amber: "#b8800f", red: RED, none: "#5c7c94" };
const KIND = { verdict: NAVY, counts: BLUE, correction: PURPLE, run: "#b8800f", note: "#5c7c94", file: "#0e8f7e" };
const when = (v) => String(v || "").replace("T", " ").slice(0, 16);
const n = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString());

export default function Integration360TimeTravelAll({ t = {}, date, timelines, asOf, onAsOf, onOpen }) {
  const th = { text: t.text || NAVY, sub: t.sub || "#5c7c94", panel: t.panel || "#fff", border: t.border || "#d9dee3" };
  if (!timelines) return <div data-time-all="loading" style={{ marginTop: 12, color: th.sub, fontSize: 12 }}>Reading every moment of {date} across the pipelines…</div>;
  if (timelines.error) return <div data-time-all="error" style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${RED}`, borderRadius: 10, padding: "10px 14px", fontSize: 12.5 }}><b style={{ color: RED }}>The timelines could not be read.</b> <span style={{ color: th.sub }}>{timelines.error}</span></div>;
  const moments = timelines.moments || [], pipes = (timelines.pipelines || []).filter((p) => (p.events || []).length);
  if (!moments.length) return <div data-time-all="empty" style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px", fontSize: 12.5, color: th.sub }}>Nothing has been seen for {date} on any pipeline yet.</div>;
  let idx = moments.length - 1;
  if (asOf) { idx = -1; moments.forEach((m, k) => { if (m <= asOf) idx = k; }); if (idx < 0) idx = 0; }
  const at = moments[idx];
  const lo = moments[0], hi = moments[moments.length - 1];
  const pos = (m) => { const a = Date.parse(lo), b = Date.parse(hi), x = Date.parse(m); return b > a ? Math.max(0, Math.min(100, ((x - a) / (b - a)) * 100)) : 50; };
  const verdictOf = (st) => st && st.verdict ? st.verdict.status : "none";
  const changed = pipes.filter((p) => p.diff && (p.diff.verdict.length || p.diff.counts.length || p.diff.corrections_added.length || p.diff.runs_added.length));
  return (
    <div data-time-all={pipes.length} style={{ marginTop: 12 }}>
      <div style={{ background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px 12px" }}>
        <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
          <b style={{ fontSize: 12.5, color: th.text }}>Time travel · every pipeline · <span style={{ fontFamily: MONO }}>{date}</span></b>
          <span>{moments.length} moments across {pipes.length} pipelines, from {when(lo)} to {when(hi)} · drag to stand every pipeline at the same instant</span>
        </div>
        <div data-time-all-slider style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr auto", gap: 12, alignItems: "center" }}>
          <input type="range" min={0} max={Math.max(0, moments.length - 1)} value={idx} onChange={(e) => onAsOf && onAsOf(moments[Number(e.target.value)])} aria-label="moment" style={{ width: "100%" }} />
          <span style={{ fontFamily: MONO, fontSize: 12, color: th.text, whiteSpace: "nowrap" }}>{when(at)}{idx === moments.length - 1 ? <span style={{ color: th.sub }}> · now</span> : null}</span>
        </div>
        {asOf && <button type="button" onClick={() => onAsOf && onAsOf(null)} style={{ marginTop: 6, font: "inherit", fontSize: 11.5, padding: "3px 10px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: th.text, cursor: "pointer" }}>Back to now</button>}
        <div data-time-all-lanes style={{ marginTop: 10, display: "grid", gap: 6 }}>
          {pipes.map((p) => (
            <div key={p.dag_id} data-lane={p.dag_id} style={{ display: "grid", gridTemplateColumns: "180px 1fr", gap: 10, alignItems: "center" }}>
              <span role="link" tabIndex={0} onClick={() => onOpen && onOpen(p.pipeline_id, date)} style={{ fontSize: 11.5, color: BLUE, cursor: "pointer", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.name}</span>
              <div style={{ position: "relative", height: 16, background: "#f1f4f8", borderRadius: 8 }}>
                <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${pos(at)}%`, background: "#e3eefb", borderRadius: 8 }} />
                {p.events.map((e, i) => <span key={i} title={`${when(e.at)} · ${e.kind}: ${e.title}`} style={{ position: "absolute", left: `calc(${pos(e.at)}% - 4px)`, top: 4, width: 8, height: 8, borderRadius: 8, background: e.kind === "verdict" ? (TONE[e.status] || TONE.none) : KIND[e.kind] || th.sub, opacity: e.at <= at ? 1 : 0.3 }} />)}
                <div style={{ position: "absolute", left: `${pos(at)}%`, top: -2, bottom: -2, width: 2, background: NAVY }} />
              </div>
            </div>))}
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 8, fontSize: 10.5, color: th.sub, flexWrap: "wrap" }}>{Object.entries(KIND).map(([k, c]) => <span key={k}><span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 8, background: c, marginRight: 4 }} />{k}</span>)}<span>· a verdict dot takes its colour from the verdict</span></div>
      </div>

      <div style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px 12px" }}>
        <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}>
          <b style={{ fontSize: 12.5, color: th.text }}>Every pipeline {asOf ? `at ${when(at)}` : "now"}</b>
          {asOf && <span style={{ fontSize: 11, color: th.sub }}>· {changed.length} pipeline{changed.length === 1 ? "" : "s"} changed since then</span>}
        </div>
        <table data-time-all-table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
          <thead><tr style={{ color: th.sub, textAlign: "left" }}>{["Pipeline", asOf ? "Then" : "Now", asOf ? "Now" : "", "Moments", "Files", "What changed since then"].filter(Boolean).map((h) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}`, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
          <tbody>{pipes.map((p) => {
            const then = asOf ? p.as_of : p.now, now = p.now, d = p.diff;
            const cnt = (st) => ((st && st.counts) || []).reduce((a, c) => ({ loaded: a.loaded + Number(c.loaded || 0), held: a.held + Number(c.held || 0), landed: a.landed + Number(c.landed || 0) }), { loaded: 0, held: 0, landed: 0 });
            const ct = cnt(then);
            const parts = [];
            if (asOf && d) {
              d.verdict.forEach((x) => parts.push(<span key={"v" + x.field} style={{ marginRight: 10 }}><span style={{ color: th.sub }}>{x.field.replace("_", " ")} </span><span style={{ color: RED }}>{String(x.from == null ? "none" : x.from)}</span> → <span style={{ color: TEAL }}>{String(x.to == null ? "none" : x.to)}</span></span>));
              d.counts.forEach((c) => parts.push(<span key={"c" + c.interface} style={{ marginRight: 10, fontFamily: MONO }}>{c.interface}: {Object.entries(c.changed).map(([k, v]) => `${k} ${v.from == null ? "none" : v.from} → ${v.to == null ? "none" : v.to}`).join(", ")}</span>));
              if (d.corrections_added.length) parts.push(<span key="corr" style={{ color: PURPLE }}>{d.corrections_added.length} correction{d.corrections_added.length > 1 ? "s" : ""}</span>);
              if (d.runs_added.length) parts.push(<span key="runs" style={{ color: "#b8800f", marginLeft: 6 }}>{d.runs_added.length} run{d.runs_added.length > 1 ? "s" : ""}</span>);
            }
            return (
            <tr key={p.dag_id} data-time-all-row={p.dag_id} data-then={verdictOf(then)} data-now={verdictOf(now)}>
              <td style={{ padding: "5px 8px", verticalAlign: "top" }}><span role="link" tabIndex={0} onClick={() => onOpen && onOpen(p.pipeline_id, date)} style={{ color: BLUE, cursor: "pointer" }}>{p.name}</span></td>
              <td style={{ padding: "5px 8px", verticalAlign: "top" }}><b style={{ color: TONE[verdictOf(then)] || TONE.none, fontFamily: MONO }}>{verdictOf(then)}</b><div style={{ fontSize: 10.5, color: th.sub }}>{stateSummary(then).split(" · ").slice(1).join(" · ")}</div></td>
              {asOf && <td style={{ padding: "5px 8px", verticalAlign: "top" }}><b style={{ color: TONE[verdictOf(now)] || TONE.none, fontFamily: MONO }}>{verdictOf(now)}</b><div style={{ fontSize: 10.5, color: th.sub }}>{stateSummary(now).split(" · ").slice(1).join(" · ")}</div></td>}
              <td style={{ padding: "5px 8px", verticalAlign: "top", fontFamily: MONO }}>{(then && then.events_seen) || 0} / {p.events.length}</td>
              <td style={{ padding: "5px 8px", verticalAlign: "top", fontFamily: MONO, fontSize: 10.5, color: th.sub }}>loaded {n(ct.loaded)} · held <span style={{ color: ct.held ? RED : th.sub }}>{n(ct.held)}</span> · landed {n(ct.landed)}</td>
              <td style={{ padding: "5px 8px", verticalAlign: "top", fontSize: 11 }}>{asOf && d ? (parts.length ? parts : <span style={{ color: th.sub }}>unchanged</span>) : <span style={{ color: th.sub }}>{p.events.length ? `${p.events.length} moments; stand at one to see the change` : "nothing seen"}</span>}</td>
            </tr>); })}</tbody>
        </table>
      </div>
    </div>);
}
