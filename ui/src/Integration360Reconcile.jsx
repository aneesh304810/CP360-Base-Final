import React from "react";
import { PIPELINES } from "./hubPipelines.js";

/**
 * Reconcile: every correction Integration 360 saw across all pipelines in a window, after the fact. Two families:
 * transformation corrections (a DAG rerun or backfill for a date, a dbt rebuild) and data corrections (a file re-delivered
 * after a quarantine, a file reloaded, a later load rewriting rows of earlier dates). Each row says which pipeline, which
 * business date, what changed from what to what, and how that date reconciles now, from its current verdict.
 * Pure drawing: the corrections and the history come in as props.
 */
const MONO = "ui-monospace, Menlo, monospace";
const TEAL = "#0e8f7e", RED = "#cc3344", AMBER = "#e0a13d", NAVY = "#10193b", PURPLE = "#5b3fa6", BLUE = "#1168bd";
const n = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString());
const KIND = {
  corrected_file: { label: "corrected file", family: "data", fg: PURPLE, bg: "#e8e4f7" },
  reloaded: { label: "reloaded", family: "data", fg: PURPLE, bg: "#e8e4f7" },
  regressed: { label: "regressed", family: "data", fg: RED, bg: "#fae0e2" },
  restated: { label: "restated data", family: "data", fg: BLUE, bg: "#e3eefb" },
  restated_by: { label: "rewritten later", family: "data", fg: BLUE, bg: "#e3eefb" },
  rerun: { label: "rerun", family: "transformation", fg: "#b8800f", bg: "#fdf1d8" },
  backfill: { label: "backfill run", family: "transformation", fg: "#b8800f", bg: "#fdf1d8" },
};
const kindOf = (k) => KIND[k] || { label: k, family: "data", fg: NAVY, bg: "#eef2f6" };
const STATUS = { green: ["reconciled", TEAL], amber: ["warning", "#b8800f"], red: ["failing", RED], none: ["not observed", "#5c7c94"] };

/** The window's corrections folded per pipeline, with the date's current verdict from the history. */
export function reconcileRows(corrections, hist, pipelines = PIPELINES) {
  const byDag = Object.fromEntries(pipelines.filter((p) => p.dag_id).map((p) => [p.dag_id, p]));
  const statusOf = (p, bd) => { const rows = (p && hist && hist[p.id]) || []; const r = rows.find((x) => x.business_date === bd); return r ? r.status : "none"; };
  const per = {};
  const rows = (corrections || []).map((c) => {
    const p = byDag[c.dag_id] || null;
    const k = kindOf(c.kind);
    const status = statusOf(p, c.business_date);
    const key = p ? p.id : c.dag_id || "?";
    const agg = per[key] || (per[key] = { pipeline: p, dag_id: c.dag_id, dates: new Set(), data: 0, transformation: 0, restated_rows: 0, dates_rewritten: new Set(), files: new Set(), unreconciled: new Set() });
    agg.dates.add(c.business_date);
    if (k.family === "data") agg.data += 1; else agg.transformation += 1;
    if (c.kind === "restated") agg.restated_rows += Number(c.after_rows || 0);
    if (c.kind === "restated_by") agg.dates_rewritten.add(c.business_date);
    if (c.file_name && c.kind !== "restated" && c.kind !== "restated_by") agg.files.add(c.file_name);
    if (status === "red" || status === "amber") agg.unreconciled.add(c.business_date);
    return { ...c, pipeline: p, family: k.family, label: k.label, status };
  });
  const summary = Object.values(per).map((a) => ({ pipeline: a.pipeline, dag_id: a.dag_id, dates: a.dates.size, data: a.data, transformation: a.transformation, restated_rows: a.restated_rows,
    dates_rewritten: a.dates_rewritten.size, files: [...a.files].sort(), unreconciled: [...a.unreconciled].sort() }))
    .sort((a, b) => (b.data + b.transformation) - (a.data + a.transformation));
  return { rows, summary };
}

/** The whole reconciliation for one business date, every pipeline: the counts carried through the stages, the three answers of the
 * verdict, the checks that fail and the rows held. recon: the service's /recon rows for the date; hist: the console's history. */
export function ReconciliationForDate({ th, date, recon, hist, pipelines = PIPELINES, onOpen }) {
  const cell = { padding: "5px 8px", verticalAlign: "top" };
  const head = (cols) => <thead><tr style={{ color: th.sub, textAlign: "left" }}>{cols.map((h) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}`, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>;
  const byDag = Object.fromEntries(pipelines.filter((p) => p.dag_id).map((p) => [p.dag_id, p]));
  const rows = recon && !recon.error ? (recon.rows || []) : [];
  const tone = (st) => (/QUARANTINED|FAILED/.test(String(st || "")) ? RED : /ARCHIVED|ACCEPTED/.test(String(st || "")) ? TEAL : th.sub);
  const word = (v, good) => (!v || v === "unknown" ? ["unknown", th.sub] : good.includes(v) ? [v, TEAL] : v === "pending" || v === "warning" || v === "held" ? [v, "#b8800f"] : [v, RED]);
  const judged = pipelines.filter((p) => p.dag_id).map((p) => { const r = ((hist && hist[p.id]) || []).find((x) => x.business_date === date); return { p, r }; }).filter((x) => x.r && x.r.status !== "none" && !x.r.illustrative);
  const gaps = rows.filter((r) => r.ok === false).length;
  return (
    <div data-reconcile-date={date} style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${gaps ? RED : TEAL}`, borderRadius: 10, padding: "10px 14px 12px" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}>
        <b style={{ fontSize: 12.5, color: th.text }}>Reconciliation and correctness for {date}</b>
        <span style={{ fontSize: 11, color: th.sub }}>every pipeline: promised (trailer) · loaded (RAW) · staged · held · passed · merged (stage 2) · landed (target); then the verdict's three answers, the failing checks and the held rows</span>
        {!recon && <span style={{ fontSize: 11, color: th.sub }}>· reading the registry, stage 2 and the target…</span>}
        {recon && recon.error && <span style={{ fontSize: 11, color: RED }}>· {recon.error}</span>}
        {rows.length > 0 && <span style={{ marginLeft: "auto", fontSize: 11.5, fontWeight: 700, color: gaps ? RED : TEAL }}>{rows.length} interfaces · {gaps ? `${gaps} with a gap` : "all reconciled"}</span>}
      </div>
      {rows.length > 0 ? (
        <table data-reconcile-counts style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
          {head(["Pipeline", "Interface", "Status", "Promised", "Loaded", "Staged", "Held", "Passed", "Merged", "Landed", "Target total", "Gap"])}
          <tbody>{rows.map((r, i) => { const p = byDag[r.dag_id]; return (
            <tr key={i} data-recon-interface={r.interface} style={{ background: r.ok === false ? "#fff6f6" : "transparent" }}>
              <td style={cell}>{p ? <span role="link" tabIndex={0} onClick={() => onOpen && onOpen(p.id, date)} style={{ color: BLUE, cursor: "pointer" }}>{p.name}</span> : <span style={{ fontFamily: MONO, color: th.sub }}>{r.dag_id}</span>}</td>
              <td style={{ ...cell, fontFamily: MONO, color: th.text }}>{r.interface}</td>
              <td style={{ ...cell, fontWeight: 700, color: tone(r.status) }}>{r.status || ""}</td>
              {["promised", "loaded", "staged", "held", "passed", "merged", "landed", "target_total"].map((k) => <td key={k} style={{ ...cell, fontFamily: MONO, color: k === "held" && r.held ? RED : th.text }}>{n(r[k])}</td>)}
              <td style={{ ...cell, fontFamily: MONO, fontWeight: 700, color: r.load_gap ? RED : th.sub }}>{n(r.load_gap)}</td>
            </tr>); })}</tbody>
        </table>) : (recon && !recon.error ? <div style={{ fontSize: 11.5, color: th.sub }}>no registry row for any pipeline on this date: the files have not arrived, or the control connection is not configured</div> : null)}
      <div style={{ fontSize: 10.5, fontWeight: 800, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4, marginTop: 12 }}>Correctness, per pipeline</div>
      {judged.length ? (
        <table data-reconcile-correctness style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, marginTop: 4 }}>
          {head(["Pipeline", "Verdict", "Complete", "On time", "Correct", "Failing checks", "Held rows", "Bad records", "Failed task", "Date closed"])}
          <tbody>{judged.map(({ p, r }) => { const st = STATUS[r.status] || STATUS.none; const c = word(r.completeness, ["complete"]), tm = word(r.timeliness, ["on_time", "on time"]), co = word(r.correctness, ["passing", "clean"]); return (
            <tr key={p.id} data-correctness={p.dag_id}>
              <td style={cell}><span role="link" tabIndex={0} onClick={() => onOpen && onOpen(p.id, date)} style={{ color: BLUE, cursor: "pointer" }}>{p.name}</span></td>
              <td style={cell}><span style={{ fontWeight: 700, color: st[1] }}>{st[0]}</span></td>
              <td style={{ ...cell, fontWeight: 700, color: c[1] }}>{c[0]}</td><td style={{ ...cell, fontWeight: 700, color: tm[1] }}>{tm[0]}</td><td style={{ ...cell, fontWeight: 700, color: co[1] }}>{co[0]}</td>
              <td style={{ ...cell, fontFamily: MONO, color: r.failing_checks ? RED : th.sub }}>{(r.check_names || []).join(", ") || (r.failing_checks ? n(r.failing_checks) : "none")}</td>
              <td style={{ ...cell, fontFamily: MONO, color: r.held_rows ? RED : th.sub }}>{n(r.held_rows || 0)}</td>
              <td style={{ ...cell, fontFamily: MONO, color: r.bad_rows ? RED : th.sub }}>{n(r.bad_rows || 0)}</td>
              <td style={{ ...cell, fontFamily: MONO, color: RED }}>{r.failed_task || ""}{r.error_code ? ` · ${r.error_code}` : ""}</td>
              <td style={{ ...cell, color: r.closed === "open" ? "#b8800f" : th.sub }}>{r.closed || ""}</td>
            </tr>); })}</tbody>
        </table>) : <div style={{ fontSize: 11.5, color: th.sub, marginTop: 4 }}>no pipeline has a verdict for this date yet; collect the date to judge it</div>}
    </div>);
}

export default function Integration360Reconcile({ t = {}, corrections, hist, days, onDays, onOpen, date, recon }) {
  const th = { text: t.text || NAVY, sub: t.sub || "#5c7c94", panel: t.panel || "#fff", border: t.border || "#d9dee3" };
  if (!corrections) return <div data-reconcile="loading" style={{ marginTop: 12, color: th.sub, fontSize: 12 }}>Reading the corrections for the window…</div>;
  if (corrections.error) return <div data-reconcile="error" style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${RED}`, borderRadius: 10, padding: "10px 14px", fontSize: 12.5 }}><b style={{ color: RED }}>The corrections could not be read.</b> <span style={{ color: th.sub }}>{corrections.error}</span></div>;
  const { rows, summary } = reconcileRows(corrections, hist);
  const data = rows.filter((r) => r.family === "data"), trans = rows.filter((r) => r.family === "transformation");
  const restatedRows = rows.filter((r) => r.kind === "restated").reduce((a, r) => a + Number(r.after_rows || 0), 0);
  const datesRewritten = new Set(rows.filter((r) => r.kind === "restated_by").map((r) => `${r.dag_id}:${r.business_date}`)).size;
  const unreconciled = new Set(rows.filter((r) => r.status === "red" || r.status === "amber").map((r) => `${r.dag_id}:${r.business_date}`)).size;
  const tile = (l, v, s, tone) => <div style={{ background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px", minWidth: 0 }}><div style={{ fontSize: 10.5, fontWeight: 800, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4 }}>{l}</div><div style={{ fontSize: 20, fontWeight: 800, color: tone || th.text, fontFamily: MONO }}>{v}</div><div style={{ fontSize: 10.5, color: th.sub }}>{s}</div></div>;
  const cell = { padding: "5px 8px", verticalAlign: "top" };
  const head = (cols) => <thead><tr style={{ color: th.sub, textAlign: "left" }}>{cols.map((h) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}`, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>;
  const sec = (attr, title, sub, count, tone, body) => (
    <div {...{ [attr]: "" }} style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${count ? tone : th.border}`, borderRadius: 10, padding: "10px 14px 12px" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}><b style={{ fontSize: 12.5, color: th.text }}>{title}</b><span style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: count ? tone : th.sub }}>{count}</span><span style={{ fontSize: 11, color: th.sub }}>{sub}</span></div>
      {body}
    </div>);
  const dateLink = (r) => <span role="link" tabIndex={0} onClick={() => onOpen && r.pipeline && onOpen(r.pipeline.id, r.business_date)} style={{ fontFamily: MONO, color: BLUE, cursor: onOpen && r.pipeline ? "pointer" : "default" }}>{r.business_date}</span>;
  const rowsTable = (list, empty) => (list.length ? (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
      {head(["Pipeline", "Business date", "Kind", "Where", "Before", "After", "Rows", "Seen", "What changed", "Reconciles now"])}
      <tbody>{list.map((r) => { const k = kindOf(r.kind); const st = STATUS[r.status] || STATUS.none; return (
        <tr key={r.correction_key} data-reconcile-row={r.kind}>
          <td style={cell}>{r.pipeline ? r.pipeline.name : <span style={{ fontFamily: MONO, color: th.sub }}>{r.dag_id}</span>}</td>
          <td style={cell}>{dateLink(r)}</td>
          <td style={cell}><span style={{ fontSize: 10.5, fontWeight: 700, padding: "1px 7px", borderRadius: 6, background: k.bg, color: k.fg, whiteSpace: "nowrap" }}>{k.label}</span></td>
          <td style={{ ...cell, fontFamily: MONO, color: th.text }}>{r.file_name || (r.run_key ? String(r.run_key).split(":").slice(1).join(":") : "")}</td>
          <td style={{ ...cell, fontFamily: MONO, color: /QUARANTINED|FAILED|failed/.test(String(r.before_status)) ? RED : th.text }}>{r.before_status || ""}{r.before_error_code ? ` (${r.before_error_code})` : ""}</td>
          <td style={{ ...cell, fontFamily: MONO, color: /ARCHIVED|success/.test(String(r.after_status)) ? TEAL : (r.after_status ? RED : th.text) }}>{r.after_status || ""}{r.after_error_code ? ` (${r.after_error_code})` : ""}</td>
          <td style={{ ...cell, fontFamily: MONO }}>{r.before_rows != null || r.after_rows != null ? `${r.before_rows == null ? "" : n(r.before_rows)}${r.before_rows != null ? " → " : ""}${n(r.after_rows)}` : ""}</td>
          <td style={{ ...cell, fontFamily: MONO, color: th.sub, whiteSpace: "nowrap" }}>{String(r.detected_at || "").replace("T", " ").slice(0, 16)}</td>
          <td style={{ ...cell, color: th.text }}>{r.detail || ""}</td>
          <td style={cell}><span data-reconciles={r.status} style={{ fontWeight: 700, color: st[1] }}>{st[0]}</span></td>
        </tr>); })}</tbody>
    </table>) : <div style={{ fontSize: 11.5, color: th.sub }}>{empty}</div>);
  return (
    <div data-reconcile="ok" style={{ marginTop: 12 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
        <b style={{ fontSize: 13, color: th.text }}>Reconcile</b>
        <span>the whole reconciliation: the counts through every stage and the correctness check for the chosen date, then every correction of the last {days} days · a corrected date's "reconciles now" is its current verdict</span>
        {onDays && <span style={{ marginLeft: "auto", display: "flex", border: `1px solid ${th.border}`, borderRadius: 8, overflow: "hidden" }}>{[14, 31, 62, 93].map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => onDays(d)} style={{ font: "inherit", fontSize: 11.5, fontWeight: days === d ? 700 : 500, padding: "4px 10px", border: 0, background: days === d ? NAVY : th.panel, color: days === d ? "#fff" : th.text, cursor: "pointer" }}>{d} days</button>)}</span>}
      </div>
      {date && <ReconciliationForDate th={th} date={date} recon={recon} hist={hist} onOpen={onOpen} />}
      <div data-reconcile-tiles style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0,1fr))", gap: 10, marginTop: 10 }}>
        {tile("Corrections", n(rows.length), `${summary.length} pipeline${summary.length === 1 ? "" : "s"}`)}
        {tile("Data corrections", n(data.length), "files re-delivered, reloaded, restated", data.length ? PURPLE : th.text)}
        {tile("Transformation corrections", n(trans.length), "reruns and backfill runs", trans.length ? "#b8800f" : th.text)}
        {tile("Rows restated", n(restatedRows), "rewritten by a later load", restatedRows ? BLUE : th.text)}
        {tile("Dates rewritten", n(datesRewritten), "earlier dates touched by a later load", datesRewritten ? BLUE : th.text)}
        {tile("Still not reconciled", n(unreconciled), "corrected dates whose verdict is not green", unreconciled ? RED : TEAL)}
      </div>

      {sec("data-reconcile-summary", "By pipeline", "what was corrected where, and whether every corrected date reconciles now", summary.length, NAVY, summary.length ? (
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
          {head(["Pipeline", "Dates corrected", "Data", "Transformation", "Rows restated", "Dates rewritten", "Files", "Not reconciled"])}
          <tbody>{summary.map((s) => <tr key={s.dag_id} data-reconcile-pipe={s.dag_id}>
            <td style={cell}>{s.pipeline ? s.pipeline.name : <span style={{ fontFamily: MONO }}>{s.dag_id}</span>}</td>
            <td style={{ ...cell, fontFamily: MONO }}>{n(s.dates)}</td><td style={{ ...cell, fontFamily: MONO, color: s.data ? PURPLE : th.sub }}>{n(s.data)}</td><td style={{ ...cell, fontFamily: MONO, color: s.transformation ? "#b8800f" : th.sub }}>{n(s.transformation)}</td>
            <td style={{ ...cell, fontFamily: MONO, color: s.restated_rows ? BLUE : th.sub }}>{n(s.restated_rows)}</td><td style={{ ...cell, fontFamily: MONO }}>{n(s.dates_rewritten)}</td>
            <td style={{ ...cell, fontFamily: MONO, fontSize: 11 }}>{s.files.join(", ")}</td>
            <td style={{ ...cell, fontFamily: MONO, color: s.unreconciled.length ? RED : TEAL }}>{s.unreconciled.length ? s.unreconciled.join(", ") : "all reconciled"}</td>
          </tr>)}</tbody>
        </table>) : <div style={{ fontSize: 11.5, color: th.sub }}>no correction seen in the window</div>)}

      {sec("data-reconcile-data", "Backfill and data corrections", "a file re-delivered after a quarantine, a file reloaded, a later load rewriting earlier dates' rows", data.length, PURPLE,
        rowsTable(data, "none in the window"))}
      {sec("data-reconcile-transformation", "Transformation corrections", "a DAG rerun on the day, or a backfill run for an old date; the dbt rebuild rides on it", trans.length, "#b8800f",
        rowsTable(trans, "none in the window"))}
    </div>);
}
