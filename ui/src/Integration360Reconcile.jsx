import React from "react";
import { PIPELINES } from "./hubPipelines.js";
import { lastFileDate } from "./integration360History.js";
import WhyList, { whyOf } from "./WhyList.jsx";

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
/** Which pipeline a row belongs to: its pipeline id when it carries one, else the pipeline whose interfaces name its file, else the
 * DAG's only pipeline. On a shared DAG a run-level row (a rerun with no file) stays with the DAG, which is the truth of it. */
export function resolvePipe(c, pipelines = PIPELINES) {
  if (!c) return null;
  if (c.pipeline_id) { const p = pipelines.find((x) => x.id === c.pipeline_id); if (p) return p; }
  const fn = String(c.file_name || c.interface || "").toUpperCase();
  if (fn) {
    // the deployed pipeline's interfaces, or the designed one's file name and RAW table (a restated row names the table)
    const names = (x) => [...(x.interfaces || []), String(x.file || "").split("_<")[0], x.raw, x.table].filter(Boolean).map((i) => String(i).toUpperCase().replace(/^[A-Z0-9_$]+\./, ""));
    const p = pipelines.find((x) => names(x).includes(fn)); if (p) return p;
  }
  const onDag = pipelines.filter((x) => x.dag_id && x.dag_id === c.dag_id);
  return onDag.length === 1 ? onDag[0] : null;
}
export function reconcileRows(corrections, hist, pipelines = PIPELINES) {
  const statusOf = (p, bd) => { const rows = (p && hist && hist[p.id]) || []; const r = rows.find((x) => x.business_date === bd); return r ? r.status : "none"; };
  const per = {};
  const rows = (corrections || []).map((c) => {
    const p = resolvePipe(c, pipelines);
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

/** The rows of a date per pipeline. Promised and loaded are counted per file; staged to landed are counted once for the whole
 * pipeline, and the service repeats them on each of its files. So they are drawn once, in `whole`, never beside a file's own
 * count. An outbound row is a submission with its own counts, and keeps them (whole is null). */
export const FILE_STAGES = ["promised", "loaded"];
export const PIPE_STAGES = ["staged", "held", "passed", "merged", "landed"];
export function pipelineGroups(rows, pipelines = PIPELINES) {
  const by = new Map();
  (rows || []).forEach((r) => {
    const p = resolvePipe(r, pipelines); const key = r.pipeline_id || (p && p.id) || r.dag_id || "";
    if (!by.has(key)) by.set(key, { key, pipeline: p, rows: [] });
    by.get(key).rows.push(r);
  });
  return [...by.values()].map((g) => {
    const outbound = !!g.pipeline && g.pipeline.channel === "outbound";
    const first = (k) => { const r = g.rows.find((x) => x[k] != null); return r ? r[k] : null; };
    const whole = outbound ? null : Object.fromEntries([...PIPE_STAGES, "target_total", "downstream"].map((k) => [k, first(k)]));
    return { ...g, outbound, whole: whole && PIPE_STAGES.some((k) => whole[k] != null) ? whole : null };
  });
}
/** What the service found between staging and the target, for one stage or all: rows not merged, nothing landed. The service
 * compares table by table; the merged count on the page is a sum over tables, so it is never judged here. */
export const reachNote = (w, stage) => (((w && w.downstream) || {}).issues || []).filter((i) => !stage || i.stage === stage).map((i) => i.text).join("; ");
const unread = (w) => (((w && w.downstream) || {}).unchecked || []);
/** The verdict with that finding applied: a date judged before the rows were found missing does not stay "reconciled". */
const withReach = (v, w) => (v && v.status === "green" && reachNote(w) ? { ...v, status: "amber", correctness: "warning" } : v);
/** Why the page shows what it shows: the verdict's reasons, or the finding that turned a green one amber. */
const reasons = (seen, w) => (seen && seen.status === "green" && reachNote(w) ? w.downstream.issues.map((i) => ({ level: "amber", text: i.text, todo: "Compare the two tables for this date; the model's merge key and filters decide which rows are kept." })) : whyOf(seen));
/** In words, next to the reasons: what the verdict leaves out because a table could not be read. */
function NotChecked({ th, w }) {
  const list = unread(w); if (!list.length) return null;
  const what = [...new Set(list.map((x) => x.stage))].join(" and ");
  return <div data-not-checked style={{ fontSize: 11.5, color: th.sub, margin: "3px 0 5px", borderLeft: `3px dashed ${th.border}`, paddingLeft: 8 }}><b>Not checked:</b> {list.map((x) => x.table).join(", ")} could not be read, so the verdict does not cover the {what} rows.</div>;
}
/** "landed not checked", when a table could not be read: the verdict stands on the rest. */
function Unchecked({ th, w }) {
  const list = unread(w); if (!list.length) return null;
  return <span data-unchecked={list.length} title={`could not be read: ${list.map((x) => x.table).join(", ")}`} style={{ padding: "0 6px", borderRadius: 5, border: `1px dashed ${th.border}`, color: "#b8800f", fontWeight: 700 }}>{[...new Set(list.map((x) => x.stage))].join(" and ")} not checked</span>;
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
  const groups = pipelineGroups(rows, pipelines);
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
          <tbody>{groups.map((g) => { const p = g.pipeline; const name = p ? <span role="link" tabIndex={0} onClick={() => onOpen && onOpen(p.id, date)} style={{ color: BLUE, cursor: "pointer" }}>{p.name}</span> : <span style={{ fontFamily: MONO, color: th.sub }}>{g.rows[0].dag_id}</span>; const note = reachNote(g.whole);
            const num = (k, v) => <td key={k} title={reachNote(g.whole, k) || undefined} style={{ ...cell, fontFamily: MONO, color: k === "held" && v ? RED : v != null && reachNote(g.whole, k) ? "#b8800f" : th.text }}>{n(v)}</td>; return (
            <React.Fragment key={g.key}>
              {g.rows.map((r, i) => (
                <tr key={i} data-recon-interface={r.interface} style={{ background: r.ok === false ? "#fff6f6" : "transparent" }}>
                  <td style={cell}>{name}</td>
                  <td style={{ ...cell, fontFamily: MONO, color: th.text }}>{r.interface}</td>
                  <td style={{ ...cell, fontWeight: 700, color: tone(r.status) }}>{r.status || ""}</td>
                  {[...FILE_STAGES, ...PIPE_STAGES, "target_total"].map((k) => num(k, g.outbound || FILE_STAGES.includes(k) ? r[k] : null))}
                  <td style={{ ...cell, fontFamily: MONO, fontWeight: 700, color: r.load_gap ? RED : th.sub }}>{n(r.load_gap)}</td>
                </tr>))}
              {g.whole && <tr data-recon-whole={g.key} style={{ borderBottom: `1px solid ${th.border}`, fontWeight: 700 }}>
                <td style={cell}>{name}</td><td style={{ ...cell, color: th.sub }} colSpan={4}>whole pipeline{note ? ` · ${note}` : ""}</td>
                {[...PIPE_STAGES, "target_total"].map((k) => num(k, g.whole[k]))}<td />
              </tr>}
            </React.Fragment>); })}</tbody>
        </table>) : (recon && !recon.error ? <div style={{ fontSize: 11.5, color: th.sub }}>no registry row for any pipeline on this date: the files have not arrived, or the control connection is not configured</div> : null)}
      <div style={{ fontSize: 10.5, fontWeight: 800, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4, marginTop: 12 }}>Correctness, per pipeline</div>
      {judged.length ? (
        <table data-reconcile-correctness style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, marginTop: 4 }}>
          {head(["Pipeline", "Verdict", "Complete", "On time", "Correct", "Failing checks", "Held rows", "Bad records", "Failed task", "Date closed"])}
          <tbody>{judged.map(({ p, r: seen }) => { const w = (groups.find((g) => g.pipeline && g.pipeline.id === p.id) || {}).whole; const r = withReach(seen, w); const st = STATUS[r.status] || STATUS.none; const c = word(r.completeness, ["complete"]), tm = word(r.timeliness, ["on_time", "on time"]), co = word(r.correctness, ["passing", "clean"]); const why = reasons(seen, w); return (
            <React.Fragment key={p.id}><tr data-correctness={p.dag_id}>
              <td style={cell}><span role="link" tabIndex={0} onClick={() => onOpen && onOpen(p.id, date)} style={{ color: BLUE, cursor: "pointer" }}>{p.name}</span></td>
              <td style={cell}><span data-verdict={r.status} style={{ fontWeight: 700, color: st[1] }}>{st[0]}</span> <Unchecked th={th} w={w} /></td>
              <td style={{ ...cell, fontWeight: 700, color: c[1] }}>{c[0]}</td><td style={{ ...cell, fontWeight: 700, color: tm[1] }}>{tm[0]}</td><td style={{ ...cell, fontWeight: 700, color: co[1] }}>{co[0]}</td>
              <td style={{ ...cell, fontFamily: MONO, color: r.failing_checks ? RED : th.sub }}>{(r.check_names || []).join(", ") || (r.failing_checks ? n(r.failing_checks) : "none")}</td>
              <td style={{ ...cell, fontFamily: MONO, color: r.held_rows ? RED : th.sub }}>{n(r.held_rows || 0)}</td>
              <td style={{ ...cell, fontFamily: MONO, color: r.bad_rows ? RED : th.sub }}>{n(r.bad_rows || 0)}</td>
              <td style={{ ...cell, fontFamily: MONO, color: RED }}>{r.failed_task || ""}{r.error_code ? ` · ${r.error_code}` : ""}</td>
              <td style={{ ...cell, color: r.closed === "open" ? "#b8800f" : th.sub }}>{r.closed || ""}</td>
            </tr>
            {why.length || unread(w).length ? <tr data-correctness-why={p.id}><td /><td colSpan={9} style={{ padding: "0 8px 6px" }}><WhyList th={th} why={why} /><NotChecked th={th} w={w} /></td></tr> : null}</React.Fragment>); })}</tbody>
        </table>) : <div style={{ fontSize: 11.5, color: th.sub, marginTop: 4 }}>no pipeline has a verdict for this date yet; collect the date to judge it</div>}
    </div>);
}

const VERDICT = { held: ["held", RED, "#fae0e2"], failing: ["failing", RED, "#fae0e2"], warned: ["warned", "#b8800f", "#fdf1d8"], required: ["required, no test", "#b8800f", "#fdf1d8"], unguarded: ["unguarded", "#5c7c94", "#eef2f6"], proven: ["proven", TEAL, "#e6f4f2"] };

/** The transformation rules reconciled for the date: per pipeline and model, each derived column's rule, what guards it, what it did to the rows. */
export function TransformationRules({ th, date, rules, onOpen }) {
  const cell = { padding: "5px 8px", verticalAlign: "top" };
  const head = (cols) => <thead><tr style={{ color: th.sub, textAlign: "left" }}>{cols.map((h) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}`, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>;
  const pipes = rules && !rules.error ? (rules.pipelines || []) : [];
  const tot = pipes.reduce((a, p) => { Object.entries(p.summary || {}).forEach(([k, v]) => { a[k] = (a[k] || 0) + v; }); return a; }, {});
  const worst = (tot.held || 0) + (tot.failing || 0);
  const chip = (v) => { const x = VERDICT[v] || [v, th.sub, "#eef2f6"]; return <span data-rule-verdict={v} style={{ fontSize: 10.5, fontWeight: 700, padding: "1px 7px", borderRadius: 6, background: x[2], color: x[1], whiteSpace: "nowrap" }}>{x[0]}</span>; };
  return (
    <div data-reconcile-rules={pipes.length} style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${worst ? RED : (tot.rules ? TEAL : th.border)}`, borderRadius: 10, padding: "10px 14px 12px" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}>
        <b style={{ fontSize: 12.5, color: th.text }}>Transformation rules for {date}</b>
        <span style={{ fontSize: 11, color: th.sub }}>every column a model derives, the rule it applies (the column's own expression from the compiled model), the test that guards it and its result, the rows held on it</span>
        {!rules && <span style={{ fontSize: 11, color: th.sub }}>· reading the manifests and the day's results…</span>}
        {rules && rules.error && <span style={{ fontSize: 11, color: RED }}>· {rules.error}</span>}
        {tot.rules > 0 && <span style={{ marginLeft: "auto", fontSize: 11.5, display: "flex", gap: 8 }}>
          <b style={{ color: th.text }}>{n(tot.rules)} rules</b>{["held", "failing", "warned", "required", "unguarded", "proven"].map((k) => (tot[k] ? <span key={k}>{chip(k)} <b style={{ fontFamily: MONO, color: th.text }}>{n(tot[k])}</b></span> : null))}
        </span>}
      </div>
      {pipes.length === 0 && rules && !rules.error && <div style={{ fontSize: 11.5, color: th.sub }}>no file pipeline with models to reconcile</div>}
      {pipes.map((p) => (
        <div key={p.dag_id} data-rules-pipe={p.dag_id} style={{ marginTop: 8, border: `1px solid ${th.border}`, borderRadius: 8, overflow: "hidden" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", padding: "7px 10px", background: "#f6f8fb", fontSize: 11.5 }}>
            <b role="link" tabIndex={0} onClick={() => onOpen && onOpen(p.pipeline_id, date)} style={{ color: BLUE, cursor: "pointer" }}>{p.name}</b>
            <span style={{ fontFamily: MONO, color: th.sub }}>{(p.interfaces || []).join(", ")}</span>
            <span style={{ marginLeft: "auto", fontFamily: MONO, color: th.text }}>{["promised", "loaded", "staged", "held", "passed", "merged", "landed"].map((k, i) => <span key={k}>{i ? " → " : ""}<span style={{ color: th.sub }}>{k} </span>{n(p.flow ? p.flow[k] : null)}</span>)}</span>
          </div>
          {!p.available ? <div style={{ padding: "6px 10px", fontSize: 11.5, color: th.sub }}>no dbt manifest read for this pipeline yet{p.reason ? `: ${p.reason}` : ""}</div> : (
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
              {head(["Model", "Column", "Rule", "From", "Guarded by", "Result", "Held", "Verdict"])}
              <tbody>{p.models.flatMap((m) => m.rules.map((r, i) => (
                <tr key={`${m.model}:${r.column}`} data-rule={`${m.model}.${r.column}`} style={{ background: r.verdict === "held" || r.verdict === "failing" ? "#fff6f6" : "transparent" }}>
                  <td style={{ ...cell, fontFamily: MONO, color: i ? th.sub : th.text, fontWeight: i ? 400 : 700 }}>{i ? "" : m.model}{i ? "" : <div style={{ fontSize: 10, fontWeight: 400, color: th.sub }}>{m.stage_word}</div>}</td>
                  <td style={{ ...cell, fontFamily: MONO, color: th.text }}>{r.column}{r.required ? <span style={{ color: "#b8800f" }}> *</span> : null}</td>
                  <td style={{ ...cell, fontFamily: MONO, color: th.text, wordBreak: "break-word", maxWidth: 420 }}>{r.rule}</td>
                  <td style={{ ...cell, fontFamily: MONO, fontSize: 10.5, color: th.sub }}>{(r.from || []).join(", ")}</td>
                  <td style={{ ...cell, fontFamily: MONO, color: r.test ? th.text : th.sub }}>{r.test ? r.test.name : "nothing"}</td>
                  <td style={{ ...cell, fontFamily: MONO, color: r.test ? (r.test.status === "pass" ? TEAL : RED) : th.sub }}>{r.test ? `${r.test.status}${r.test.failures != null ? ` (${n(r.test.failures)})` : ""}` : ""}</td>
                  <td style={{ ...cell, fontFamily: MONO, color: r.held ? RED : th.sub }}>{r.held ? `${n(r.held)}${r.reason ? ` ${r.reason}` : ""}` : ""}</td>
                  <td style={cell}>{chip(r.verdict)}</td>
                </tr>)))}</tbody>
            </table>)}
        </div>))}
      {tot.rules > 0 && <div style={{ fontSize: 10.5, color: th.sub, marginTop: 8 }}>* a required column: the staging DQ rule holds the row when it is empty. Proven means a dbt test on the column passed for the date; unguarded means nothing checks the rule's output, which is where to add a test.</div>}
    </div>);
}

const STAGES = ["promised", "loaded", "staged", "held", "passed", "merged", "landed"];
const STAGE_C = { promised: "#c9a227", loaded: "#b5651d", staged: "#7f8c9a", held: RED, passed: "#7f8c9a", merged: "#5b6b7a", landed: "#d4a017" };
const VERDICT_ORDER = ["held", "failing", "warned", "required", "unguarded", "proven"];
const VERDICT_C = { held: RED, failing: "#e4576b", warned: "#e0a13d", required: "#f0c674", unguarded: "#8fa3b5", proven: TEAL };
const dayList = (end, days) => { const out = []; const d = new Date(`${end}T00:00:00Z`); for (let i = days - 1; i >= 0; i--) { const x = new Date(d.getTime() - i * 86400000); out.push(x.toISOString().slice(0, 10)); } return out; };

/** Counts through some of the stages, as bars. Loaded below promised is a drop, drawn red; held is red whenever it is above
 * zero; rows not merged, or nothing landed, is amber. Staged is not held against loaded: one model reads some of the pipeline's files. */
function FlowStrip({ th, r, stages = STAGES, label }) {
  const max = Math.max(1, ...stages.map((k) => Number(r[k]) || 0));
  const cw = 100, W = cw * stages.length, H = 46, bh = 26;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={`${(stages.length / STAGES.length) * 100}%`} height={H} preserveAspectRatio="xMinYMid meet" style={{ display: "block" }} role="img" aria-label={`${label || r.interface}: the rows through the stages`}>
      {stages.map((k, i) => {
        const v = r[k] == null ? null : Number(r[k]);
        const h = v == null ? 0 : Math.max(v > 0 ? 2 : 0, (v / max) * bh);
        const drop = k === "held" ? v > 0 : k === "loaded" && v != null && r.promised != null && v < Number(r.promised);
        const below = k === "merged" || k === "landed" ? reachNote(r, k) : "";
        const c = drop ? RED : below ? "#b8800f" : STAGE_C[k];
        return (
          <g key={k} data-flow-stage={k} data-flow-drop={drop ? "1" : undefined} data-flow-below={below ? "1" : undefined}>
            <rect x={i * cw + 6} y={2} width={cw - 12} height={bh} rx="3" fill={th.border} opacity="0.35" />
            {v != null && <rect x={i * cw + 6} y={2 + bh - h} width={cw - 12} height={h} rx="3" fill={c} opacity={k === "held" && !v ? 0.3 : 0.9} />}
            <text x={i * cw + cw / 2} y={2 + bh / 2 + 4} fontSize="10" fontWeight="700" textAnchor="middle" fill={v != null && h > 14 ? "#fff" : (drop ? RED : th.text)} style={{ fontFamily: MONO }}>{v == null ? "·" : n(v)}</text>
            <text x={i * cw + cw / 2} y={H - 3} fontSize="8.5" textAnchor="middle" fill={th.sub} letterSpacing="0.4">{k.toUpperCase()}</text>
            <title>{`${k}: ${v == null ? "not read" : n(v)}${drop && k === "loaded" ? " · below promised" : ""}${below ? ` · ${below}` : ""}`}</title>
          </g>);
      })}
    </svg>);
}

/** The visual reconciliation: the flow per interface for the date with the verdict beside it, the transformation rules per
 * pipeline as a bar of verdicts with a chip per model, and the window's corrections on a calendar grid. Filters narrow all three. */
// the service names an expected file with no registry row "NOT ARRIVED": that status is not an arrival
const arrived = (r) => !!(r && !/^(NOT ARRIVED|ABSENT)$/i.test(String(r.status || "")) && (r.status || ["promised", "loaded", "staged", "held", "passed", "merged", "landed"].some((k) => r[k] != null)));
export function ReconcileVisual({ correctionsOnly, th, date, days, recon, rules, corrections, hist, onOpen, onDate, pipelines = PIPELINES, only, pipe, openModelInit }) {
  const [openModel, setOpenModel] = React.useState(openModelInit || null);
  const keepDag = (d) => !pipe || d === pipe;
  const pipeOf = (r) => resolvePipe(r, pipelines);
  const allRows = (recon && !recon.error ? recon.rows || [] : []).filter((r) => keepDag(r.dag_id) && (!only || r.ok === false));
  const rows = allRows.filter(arrived);
  const waiting = allRows.filter((r) => !arrived(r));
  const verdictOf = (r) => { const p = pipeOf(r); const v = p && hist && hist[p.id] ? hist[p.id].find((x) => x.business_date === date) : null; return v && v.status !== "none" ? v : null; };
  // the last date anything arrived on, from the history: offered when the chosen date is still empty
  const lastWithFiles = (() => { const d = lastFileDate(hist, date, pipelines); return d && d < date ? d : null; })();
  const word = (v, good) => (!v || v === "unknown" ? ["unknown", th.sub] : good.includes(v) ? [v.replace("_", " "), TEAL] : v === "pending" || v === "warning" || v === "held" ? [v, "#b8800f"] : [v, RED]);
  const pipes = (rules && !rules.error ? rules.pipelines || [] : []).filter((p) => keepDag(p.dag_id));
  const { rows: corr } = reconcileRows(corrections || [], hist, pipelines);
  const corrRows = corr.filter((r) => keepDag(r.dag_id) && (!only || r.status === "red" || r.status === "amber"));
  const dates = dayList(date, days);
  const rowKey = (r) => (r.pipeline ? r.pipeline.id : r.dag_id);
  const corrPipes = [...new Set(corrRows.map(rowKey))];
  const cell = {};
  corrRows.forEach((r) => { (cell[`${rowKey(r)}|${r.business_date}`] = cell[`${rowKey(r)}|${r.business_date}`] || []).push(r); });
  const sec = (attr, title, sub, tone, body) => (
    <div {...{ [attr]: "" }} style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${tone}`, borderRadius: 10, padding: "10px 14px 12px" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}><b style={{ fontSize: 12.5, color: th.text }}>{title}</b><span style={{ fontSize: 11, color: th.sub }}>{sub}</span></div>
      {body}
    </div>);
  const gaps = rows.filter((r) => r.ok === false).length;
  const flowSub = allRows.length === 0 ? "" : rows.length === 0 ? `none of the ${allRows.length} interfaces has arrived yet` : `${rows.length} arrived${gaps ? ` · ${gaps} with a gap` : " · every file loaded in full"}${waiting.length ? ` · ${waiting.length} not yet` : ""}`;
  const chip = (v, k) => <span key={k} data-rule-verdict={v} style={{ fontSize: 10.5, fontWeight: 700, padding: "1px 7px", borderRadius: 6, background: `${VERDICT_C[v] || th.border}33`, color: v === "proven" ? TEAL : v === "unguarded" ? "#5c7c94" : v === "held" || v === "failing" ? RED : "#b8800f", whiteSpace: "nowrap" }}>{VERDICT[v] ? VERDICT[v][0] : v}</span>;
  return (
    <div data-reconcile-visual>
      {!correctionsOnly && sec("data-recon-flow", `The flow for ${date}`, `one business date, not the ${days}-day window; promised and loaded per file, then staged to landed once for the whole pipeline; red is a file loaded short, or rows held; amber is rows not merged, or nothing landed${flowSub ? ` · ${flowSub}` : ""}`, gaps ? RED : rows.length ? TEAL : "#b8800f",
        allRows.length ? (
          <div style={{ display: "grid", gap: 6 }}>
            {!rows.length && (
              <div data-flow-empty style={{ fontSize: 12, color: th.text, padding: "4px 0 6px" }}>
                <b>Nothing has arrived for {date} yet.</b> <span style={{ color: th.sub }}>The files land overnight; the flow fills in as the loader picks them up.</span>
                {lastWithFiles && onDate && <> <button type="button" data-flow-last={lastWithFiles} onClick={() => onDate(lastWithFiles)} style={{ font: "inherit", fontSize: 11.5, fontWeight: 700, marginLeft: 6, padding: "2px 9px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: BLUE, cursor: "pointer" }}>show the last date with files · {lastWithFiles} ▸</button></>}
              </div>)}
            {pipelineGroups(rows, pipelines).map((g, gi) => { const p = g.pipeline; const v = withReach(verdictOf(g.rows[0]), g.whole); const st = v ? (STATUS[v.status] || STATUS.none) : null; const c = v ? word(v.completeness, ["complete"]) : null, tm = v ? word(v.timeliness, ["on_time", "on time"]) : null, co = v ? word(v.correctness, ["passing", "clean"]) : null; const note = reachNote(g.whole);
              const line = { display: "grid", gridTemplateColumns: "210px 1fr", gap: 12, alignItems: "center", padding: "3px 0" }; return (
              <div key={g.key} data-flow-pipe={g.key} style={{ borderTop: gi ? `1px solid ${th.border}` : "none", padding: "6px 0" }}>
                <div style={{ fontSize: 10.5, display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginBottom: 2 }}>
                  <span role="link" tabIndex={0} onClick={() => onOpen && p && onOpen(p.id, date)} style={{ fontSize: 12, fontWeight: 700, marginRight: 6, color: p ? BLUE : th.text, cursor: p ? "pointer" : "default" }}>{p ? p.name : g.key}</span>
                  {st ? <span data-flow-verdict={v.status} style={{ fontWeight: 800, color: st[1] }}>{st[0]}</span> : <span style={{ color: th.sub }}>no verdict yet</span>}
                  {v && [["complete", c], ["on time", tm], ["correct", co]].map(([l, w]) => <span key={l} style={{ padding: "0 6px", borderRadius: 5, background: `${w[1]}1f`, color: w[1], fontWeight: 700 }}>{l}: {w[0]}</span>)}
                  {v && v.failing_checks ? <span style={{ color: RED, fontWeight: 700 }}>{v.failing_checks} failing check{v.failing_checks === 1 ? "" : "s"}</span> : null}
                  <Unchecked th={th} w={g.whole} />
                </div>
                <WhyList th={th} why={reasons(verdictOf(g.rows[0]), g.whole)} />
                <NotChecked th={th} w={g.whole} />
                {g.rows.map((r, i) => (
                  <div key={i} data-flow-row={r.interface} style={{ ...line, background: r.ok === false ? "#fff6f6" : "transparent" }}>
                    <div style={{ fontFamily: MONO, fontSize: 10.5, color: th.sub, overflowWrap: "anywhere" }}>{r.interface} · <span style={{ fontWeight: 700, color: /QUARANTINED|FAILED/.test(String(r.status || "")) ? RED : /ARCHIVED|ACCEPTED/.test(String(r.status || "")) ? TEAL : th.sub }}>{r.status || "not arrived"}</span>{r.load_gap ? <span style={{ fontWeight: 700, color: RED }}> gap {n(r.load_gap)}</span> : null}</div>
                    <FlowStrip th={th} r={r} stages={g.outbound ? STAGES : FILE_STAGES} />
                  </div>))}
                {g.whole ? (
                  <div data-flow-whole={g.key} style={line}>
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: th.text }}>whole pipeline{note ? <div style={{ color: "#b8800f" }}>{note}</div> : null}</div>
                    <FlowStrip th={th} r={g.whole} stages={PIPE_STAGES} label={p ? p.name : g.key} />
                  </div>) : g.outbound ? null : <div style={{ fontSize: 10.5, color: th.sub }}>no staging, stage 2 or target count for this pipeline</div>}
              </div>); })}
            {waiting.length > 0 && (
              <div data-flow-waiting={waiting.length} style={{ display: "flex", flexWrap: "wrap", gap: 4, alignItems: "center", fontSize: 10.5, color: th.sub, paddingTop: 6, borderTop: rows.length ? `1px solid ${th.border}` : "none" }}>
                <b style={{ color: th.text, marginRight: 4 }}>{waiting.length} not arrived yet</b>
                {waiting.map((r) => { const p = pipeOf(r); return <span key={r.interface} data-flow-wait={r.interface} title={p ? p.name : r.dag_id} style={{ fontFamily: MONO, fontSize: 10, padding: "1px 7px", borderRadius: 5, border: `1px solid ${th.border}`, color: th.sub }}>{r.interface}</span>; })}
              </div>)}
            <div style={{ fontSize: 10.5, color: th.sub, marginTop: 4 }}>Promised is the trailer count. Staged to landed count the pipeline's tables, not one file, so they need not match a file's rows. Held rows stay in Stage 2 with their DQ flag and never land. Merged and landed come from Stage 2 and the target for the date.</div>
          </div>) : <div style={{ fontSize: 11.5, color: th.sub }}>{recon && recon.error ? recon.error : !recon ? "reading the registry, stage 2 and the target…" : only ? "no interface with a gap" : "no registry row for any pipeline on this date: the files have not arrived, or the control connection is not configured"}</div>)}

      {!correctionsOnly && sec("data-recon-rulesbar", `The transformation rules for ${date}`, "per pipeline, every derived column's rule as a verdict: held or failing in red, warned or required in amber, proven in teal, unguarded grey · click a model to read its rules", pipes.some((p) => (p.summary || {}).held || (p.summary || {}).failing) ? RED : TEAL,
        pipes.length ? (
          <div style={{ display: "grid", gap: 10 }}>
            {pipes.map((p) => {
              const sm = p.summary || {}; const total = VERDICT_ORDER.reduce((a, k) => a + (sm[k] || 0), 0);
              const models = (p.models || []).filter((m) => !only || m.rules.some((r) => r.verdict === "held" || r.verdict === "failing"));
              return (
                <div key={p.dag_id} data-rules-pipe-bar={p.dag_id}>
                  <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", fontSize: 11.5 }}>
                    <b role="link" tabIndex={0} onClick={() => onOpen && onOpen(p.pipeline_id, date)} style={{ color: BLUE, cursor: "pointer" }}>{p.name}</b>
                    <span style={{ fontFamily: MONO, color: th.sub, fontSize: 10.5 }}>{(p.interfaces || []).join(", ")}</span>
                    {p.available ? <span style={{ color: th.sub }}>{n(total)} rules</span> : <span style={{ color: th.sub }}>no dbt manifest read for this pipeline yet{p.reason ? `: ${p.reason}` : ""}</span>}
                    {p.available && VERDICT_ORDER.filter((k) => sm[k]).map((k) => <span key={k}>{chip(k, k)} <b style={{ fontFamily: MONO, color: th.text, fontSize: 11 }}>{n(sm[k])}</b></span>)}
                  </div>
                  {p.available && total > 0 && (
                    <div data-verdict-bar style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", marginTop: 5, background: th.border }}>
                      {VERDICT_ORDER.filter((k) => sm[k]).map((k) => <span key={k} title={`${VERDICT[k] ? VERDICT[k][0] : k}: ${n(sm[k])}`} style={{ width: `${(sm[k] / total) * 100}%`, background: VERDICT_C[k] }} />)}
                    </div>)}
                  {p.available && models.length > 0 && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 6 }}>
                      {models.map((m) => {
                        const worst = VERDICT_ORDER.find((k) => m.rules.some((r) => r.verdict === k)) || "proven";
                        const on = openModel === `${p.dag_id}:${m.model}`;
                        return (
                          <span key={m.model} role="button" tabIndex={0} data-rules-model={m.model} data-rules-worst={worst} aria-pressed={on} onClick={() => setOpenModel(on ? null : `${p.dag_id}:${m.model}`)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setOpenModel(on ? null : `${p.dag_id}:${m.model}`); }}
                            style={{ fontFamily: MONO, fontSize: 10.5, padding: "2px 8px", borderRadius: 6, cursor: "pointer", border: `1px solid ${on ? th.text : VERDICT_C[worst]}`, background: on ? th.text : `${VERDICT_C[worst]}22`, color: on ? "#fff" : th.text, fontWeight: on ? 700 : 500 }}>
                            {m.model} <span style={{ color: on ? "#fff" : th.sub }}>· {m.rules.length}</span>
                          </span>);
                      })}
                    </div>)}
                  {p.available && models.filter((m) => openModel === `${p.dag_id}:${m.model}`).map((m) => (
                    <table key={m.model} data-rules-open={m.model} style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, marginTop: 6 }}>
                      <thead><tr style={{ color: th.sub, textAlign: "left" }}>{["Column", "Rule", "From", "Guarded by", "Result", "Held", "Verdict"].map((h) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}`, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
                      <tbody>{m.rules.filter((r) => !only || r.verdict === "held" || r.verdict === "failing").map((r) => (
                        <tr key={r.column} data-rule={`${m.model}.${r.column}`} style={{ background: r.verdict === "held" || r.verdict === "failing" ? "#fff6f6" : "transparent" }}>
                          <td style={{ padding: "4px 8px", fontFamily: MONO, color: th.text }}>{r.column}{r.required ? <span style={{ color: "#b8800f" }}> *</span> : null}</td>
                          <td style={{ padding: "4px 8px", fontFamily: MONO, color: th.text, wordBreak: "break-word", maxWidth: 420 }}>{r.rule}</td>
                          <td style={{ padding: "4px 8px", fontFamily: MONO, fontSize: 10.5, color: th.sub }}>{(r.from || []).join(", ")}</td>
                          <td style={{ padding: "4px 8px", fontFamily: MONO, color: r.test ? th.text : th.sub }}>{r.test ? r.test.name : "nothing"}</td>
                          <td style={{ padding: "4px 8px", fontFamily: MONO, color: r.test ? (r.test.status === "pass" ? TEAL : RED) : th.sub }}>{r.test ? `${r.test.status}${r.test.failures != null ? ` (${n(r.test.failures)})` : ""}` : ""}</td>
                          <td style={{ padding: "4px 8px", fontFamily: MONO, color: r.held ? RED : th.sub }}>{r.held ? `${n(r.held)}${r.reason ? ` ${r.reason}` : ""}` : ""}</td>
                          <td style={{ padding: "4px 8px" }}>{chip(r.verdict, r.column)}</td>
                        </tr>))}</tbody>
                    </table>))}
                </div>);
            })}
          </div>) : <div style={{ fontSize: 11.5, color: th.sub }}>{rules && rules.error ? rules.error : !rules ? "reading the manifests and the day's results…" : "no file pipeline with models to reconcile"}</div>)}

      {sec("data-recon-grid", `Corrections over the last ${days} days`, "a dot is a correction on that pipeline and date: purple for a file re-delivered or reloaded, blue for rows restated by a later load, amber for a rerun or backfill run; a red ring means the date still does not reconcile · click one to open the date", corrRows.some((r) => r.status === "red" || r.status === "amber") ? RED : TEAL,
        corrPipes.length ? (() => {
          const cw = Math.max(9, Math.min(18, Math.floor(1000 / dates.length))), rh = 22, lw = 170, W = lw + dates.length * cw + 8, H = 18 + corrPipes.length * rh + 4;
          const dotC = (list) => (list.some((r) => r.kind === "restated" || r.kind === "restated_by") ? BLUE : list.some((r) => r.family === "data") ? PURPLE : "#b8800f");
          const every = dates.length <= 21 ? 1 : dates.length <= 45 ? 2 : 7;     // how often a day is labelled, so the labels never touch
          const nameOfKey = (k) => { const p = pipelines.find((x) => x.id === k); return p ? p.name : "shared DAG runs"; };
          const kinds = (list) => { const c = {}; list.forEach((r) => { c[r.label] = (c[r.label] || 0) + 1; }); return Object.entries(c).map(([l, k]) => `${k} ${l}`).join(", "); };
          return (
            <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", maxWidth: W }} role="img" aria-label="corrections by pipeline and date">
              {dates.map((d, i) => { const wk = [0, 6].includes(new Date(`${d}T00:00:00Z`).getUTCDay()); const day = d.slice(8); const first = day === "01" || i === 0; return (
                <g key={d}>
                  {wk && <rect x={lw + i * cw} y={14} width={cw} height={H - 18} fill={th.border} opacity="0.35" />}
                  {first && i > 0 && <line x1={lw + i * cw} x2={lw + i * cw} y1={4} y2={H - 4} stroke={th.border} />}
                  {(first || (i % every === 0 && !["02", "03", "04", "05"].includes(day) && !(dates[i + 1] || "").endsWith("-01") && !(dates[i + 2] || "").endsWith("-01"))) && <text x={lw + i * cw + cw / 2} y={10} fontSize={dates.length > 40 ? 8 : 8.5} textAnchor={first ? "start" : "middle"} fill={first ? th.text : th.sub} fontWeight={first ? 700 : 400} style={{ fontFamily: MONO }}>{first ? d.slice(5, 7) + "/" + day : day}</text>}
                </g>); })}
              {corrPipes.map((k, ri) => { const p = pipelines.find((x) => x.id === k) || null; const y = 14 + ri * rh; return (
                <g key={k} data-grid-row={k}>
                  <text x={lw - 8} y={y + rh / 2 + 4} fontSize="10.5" textAnchor="end" fill={p ? th.text : th.sub} fontWeight="700">{nameOfKey(k)}<title>{p ? p.name : `${k}: runs of the shared DAG that name no file, so no one pipeline`}</title></text>
                  <line x1={lw} x2={W - 8} y1={y + rh} y2={y + rh} stroke={th.border} />
                  {dates.map((d, i) => { const list = cell[`${k}|${d}`]; if (!list) return null; const bad = list.some((r) => r.status === "red" || r.status === "amber"); const n0 = list.length; const r0 = Math.min(cw / 2 - 1, n0 > 9 ? 7 : n0 > 1 ? 6 : 5); return (
                    <g key={d} data-corr-cell={`${k}:${d}`} data-corr-n={n0} data-corr-bad={bad ? "1" : undefined} onClick={() => onOpen && p && onOpen(p.id, d)} style={{ cursor: p ? "pointer" : "default" }}>
                      <circle cx={lw + i * cw + cw / 2} cy={y + rh / 2} r={r0} fill={dotC(list)} stroke={bad ? RED : "none"} strokeWidth={bad ? 2 : 0} />
                      {n0 > 1 && cw >= 13 && <text x={lw + i * cw + cw / 2} y={y + rh / 2 + 3} fontSize={n0 > 9 ? 6.5 : 7.5} textAnchor="middle" fill="#fff" fontWeight="800">{n0 > 99 ? "99+" : n0}</text>}
                      <title>{`${nameOfKey(k)} · ${d} · ${n0} correction${n0 === 1 ? "" : "s"}: ${kinds(list)}\n${list.slice(0, 8).map((r) => `${r.label}${r.file_name ? ` ${r.file_name}` : ""}: ${r.detail || ""}`).join("\n")}${n0 > 8 ? `\n… and ${n0 - 8} more` : ""}${bad ? "\nstill not reconciled" : ""}`}</title>
                    </g>); })}
                </g>); })}
            </svg>);
        })() : <div style={{ fontSize: 11.5, color: th.sub }}>{only ? "no correction left unreconciled in the window" : "no correction seen in the window"}</div>)}
    </div>);
}

const DATE_STATE = { WAITING: ["waiting", "#5c7c94"], BLOCKED: ["blocked", RED], READY: ["ready, not started", "#b8800f"], TRIGGERED: ["started", BLUE], TRANSFORMED: ["transformed", TEAL], TRANSFORM_FAILED: ["transform failed", RED] };
/** A timestamp the DAG stored in UTC, as New York reads it. */
const nyTime = (v) => { const d = v ? new Date(/Z$|[+-]\d\d:?\d\d$/.test(String(v)) ? v : `${v}Z`) : null; return d && !isNaN(d) ? `${new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d)} New York` : ""; };
/** What the ingestion DAG's date control says of a date: {label, tone, text}. dc: its BBH_BUSINESS_DATE_CONTROL row, or null. */
export function dateControl(dc) {
  if (!dc || !dc.status) return { label: "no record", tone: "#5c7c94", text: "the ingestion DAG has no row for this date: no file arrived, or the date is before its handoff start" };
  const [label, tone] = DATE_STATE[dc.status] || [dc.status.toLowerCase(), "#5c7c94"], at = (v) => (nyTime(v) ? ` · ${nyTime(v)}` : "");
  const loaded = dc.expected_feeds != null ? `${dc.loaded_feeds ?? 0} of ${dc.expected_feeds} required feeds loaded` : "";
  const say = { WAITING: dc.missing_feeds ? `waiting for ${dc.missing_feeds}` : "", BLOCKED: [dc.blocked_feeds && `held by ${dc.blocked_feeds}`, dc.missing_feeds && `still waiting for ${dc.missing_feeds}`].filter(Boolean).join("; "),
    READY: `the transformation has not been started${nyTime(dc.ready_at) ? `; ready since ${nyTime(dc.ready_at)}` : ""}`, TRIGGERED: `the transformation was started${at(dc.triggered_at)}`, TRANSFORMED: `the transformation finished${at(dc.completed_at)}`,
    TRANSFORM_FAILED: `the transformation failed${at(dc.failed_at)}` }[dc.status] || "";
  return { label, tone, text: [loaded, say].filter(Boolean).join("; ") };
}
/** The day's line. A service that does not send the field draws nothing. */
export function DateControlLine({ th, recon }) {
  if (!recon || recon.date_control_read === undefined) return null;
  const box = { marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "8px 14px", fontSize: 11.5, color: th.text };
  if (!recon.date_control_read) return <div data-date-control="unread" style={{ ...box, color: th.sub }}><b>Date control</b> could not be read: check that the control user can select from BBH_BUSINESS_DATE_CONTROL.</div>;
  const c = dateControl(recon.date_control);
  return <div data-date-control={(recon.date_control && recon.date_control.status) || "none"} style={{ ...box, borderLeft: `4px solid ${c.tone}` }}><b>Date control</b> <b style={{ color: c.tone, margin: "0 6px" }}>{c.label}</b><span style={{ color: th.sub }}>{c.text}</span></div>;
}

const PERIOD_STATE = { ok: ["reconciled", TEAL], held: ["rows held", "#b8800f"], short: ["rows did not arrive", "#b8800f"], waiting: ["waiting for files", "#5c7c94"], gap: ["needs a look", RED] };
const STATE_RANK = ["ok", "held", "short", "waiting", "gap"];
const total = (list, k) => { const v = list.map((r) => r[k]).filter((x) => x != null); return v.length ? v.reduce((a, x) => a + Number(x), 0) : null; };
const gapText = (g) => (g.kind === "missing" ? `${g.interface} not arrived` : g.kind === "rows" ? `${g.interface} ${n(Math.abs(g.rows))} rows ${g.rows > 0 ? "short" : "over"}` : `${g.interface} ${String(g.status || g.kind).toLowerCase()}${g.error_code ? ` (${g.error_code})` : ""}`);

/** The week or the month: one row per business date, newest first, with the files and rows of every pipeline kept by the filter
 * and what to look at. A date opens its own flow. data: the service's /recon/summary. */
export function PeriodSummary({ th, period, data, keepDag = () => true, only, onDay, canOpen = () => true }) {
  const box = (tone, title, body) => <div data-recon-period={period} style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${tone}`, borderRadius: 10, padding: "10px 14px 12px", fontSize: 11.5, color: th.sub }}><div style={{ marginBottom: 6 }}><b style={{ fontSize: 12.5, color: th.text }}>{title}</b></div>{body}</div>;
  const name = `The ${period} by business date`;
  if (!data) return box(th.border, name, "reading the registry, staging and the target for the period…");
  if (data.error) return box(RED, name, <span data-recon-period-error>{data.error}</span>);
  const all = (data.dates || []).map((d) => {
    const ps = d.pipelines.filter((p) => keepDag(p.dag_id));
    const state = ps.reduce((a, p) => (STATE_RANK.indexOf(p.state) > STATE_RANK.indexOf(a) ? p.state : a), "ok");
    return { ...d, ps, state, gaps: ps.flatMap((p) => p.gaps), short: ps.flatMap((p) => p.short || []), waiting: ps.flatMap((p) => p.waiting), ...Object.fromEntries(["expected", "arrived", "promised", "loaded", "held", "landed"].map((k) => [k, total(ps, k)])) };
  }).filter((d) => d.ps.length);
  const rows = only ? all.filter((d) => d.state !== "ok" && d.state !== "waiting") : all;
  const count = (s) => all.filter((d) => d.state === s).length;
  const current = data.landed_mode === "on_or_after";      // the target keeps current state only: its counts cannot be added up across dates
  const num = { padding: "5px 8px", textAlign: "right", fontFamily: MONO, whiteSpace: "nowrap" }, cell = { padding: "5px 8px" };
  const val = (v) => (v == null ? "·" : n(v));
  const says = STATE_RANK.filter(count).reverse().map((s) => `${count(s)} ${PERIOD_STATE[s][0]}`).join(" · ");
  return box(count("gap") ? RED : count("held") || count("short") ? "#b8800f" : TEAL, `${name} · ${data.from} to ${data.to}`, (
    <>
      <div data-recon-period-says style={{ marginBottom: 6 }}>{all.length ? `${all.length} business date${all.length === 1 ? "" : "s"}: ${says}. Click a date to open its flow.` : "no business date in the period for this pipeline"}</div>
      {rows.length > 0 && <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, color: th.text }}>
        <thead><tr style={{ color: th.sub }}>{["Business date", "Files arrived", "Promised", "Loaded", "Held", "Landed", ...(data.date_control_read ? ["Date control"] : []), "Status", "What to look at"].map((h, i) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", textAlign: i > 0 && i < 6 ? "right" : "left", borderBottom: `1px solid ${th.border}`, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((d) => { const st = PERIOD_STATE[d.state]; const what = [...d.gaps.map(gapText), ...d.short]; const open = onDay && canOpen(d.business_date); return (
          <tr key={d.business_date} data-period-date={d.business_date} data-period-state={d.state} style={{ borderBottom: `1px solid ${th.border}` }}>
            <td style={{ ...cell, whiteSpace: "nowrap" }}>{open ? <button type="button" onClick={() => onDay(d.business_date)} style={{ font: "inherit", fontFamily: MONO, fontWeight: 700, color: BLUE, background: "none", border: 0, padding: 0, cursor: "pointer" }}>{d.business_date}</button> : <span style={{ fontFamily: MONO }}>{d.business_date}</span>}{d.day !== "business" ? <span style={{ color: th.sub }}> {d.day}</span> : null}</td>
            <td style={num}>{d.arrived} of {d.expected}</td>
            <td style={num}>{val(d.promised)}</td>
            <td style={{ ...num, color: d.gaps.some((g) => g.kind === "rows") ? RED : th.text }}>{val(d.loaded)}</td>
            <td style={{ ...num, color: d.held ? RED : th.text }}>{val(d.held)}</td>
            <td style={num}>{val(d.landed)}</td>
            {data.date_control_read ? (() => { const c = dateControl(d.date_control); return <td data-period-control={(d.date_control && d.date_control.status) || "none"} title={c.text} style={{ ...cell, color: c.tone, whiteSpace: "nowrap" }}>{c.label}</td>; })() : null}
            <td style={{ ...cell, fontWeight: 700, color: st[1], whiteSpace: "nowrap" }}>{st[0]}</td>
            <td style={cell} title={what.join("\n") || undefined}>{what.length ? `${what.slice(0, 3).join(", ")}${what.length > 3 ? ` and ${what.length - 3} more` : ""}` : d.held ? `${n(d.held)} rows held in staging` : d.waiting.length ? `${d.waiting.length} file${d.waiting.length === 1 ? "" : "s"} still to come` : ""}</td>
          </tr>); })}</tbody>
        <tfoot><tr data-period-total style={{ fontWeight: 700 }}><td style={cell}>Total</td><td style={num}>{total(rows, "arrived")} of {total(rows, "expected")}</td><td style={num}>{val(total(rows, "promised"))}</td><td style={num}>{val(total(rows, "loaded"))}</td><td style={num}>{val(total(rows, "held"))}</td><td style={num}>{current ? "" : val(total(rows, "landed"))}</td>{data.date_control_read ? <td /> : null}<td /><td /></tr></tfoot>
      </table></div>}
      {rows.length === 0 && all.length > 0 && <div>no date with a gap or a held row</div>}
      <div style={{ fontSize: 10.5, marginTop: 6 }}>A dot is a count that was not read.{current ? " Landed is the target rows updated on or after the date, so it is not added up." : ""}{(data.unreadable || []).length ? <span data-period-unreadable style={{ color: RED }}> Could not be read: {data.unreadable.join(", ")}.</span> : null}{data.date_control_read === false ? <span data-period-control-unread style={{ color: RED }}> Date control could not be read.</span> : null}</div>
    </>));
}

export default function Integration360Reconcile({ period = "day", periodData, onDay, canOpen, t = {}, corrections, hist, days, onDays, onOpen, onDate, date, recon, rules, view = "visual", onView, pipelines = PIPELINES }) {
  const th = { text: t.text || NAVY, sub: t.sub || "#5c7c94", panel: t.panel || "#fff", border: t.border || "#d9dee3" };
  const [only, setOnly] = React.useState(false);
  const [pipe, setPipe] = React.useState("");
  if (!corrections) return <div data-reconcile="loading" style={{ marginTop: 12, color: th.sub, fontSize: 12 }}>Reading the corrections for the window…</div>;
  if (corrections.error) return <div data-reconcile="error" style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${RED}`, borderRadius: 10, padding: "10px 14px", fontSize: 12.5 }}><b style={{ color: RED }}>The corrections could not be read.</b> <span style={{ color: th.sub }}>{corrections.error}</span></div>;
  const { rows, summary } = reconcileRows(corrections, hist, pipelines);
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
  const ghost = (on) => ({ font: "inherit", fontSize: 11, padding: "3px 9px", cursor: "pointer", border: `1px solid ${on ? th.text : th.border}`, borderRadius: 6, background: on ? th.text : th.panel, color: on ? "#fff" : th.text, fontWeight: on ? 700 : 500 });
  const dagsSeen = [...new Set([...((periodData && periodData.dates) || []).flatMap((d) => d.pipelines.map((p) => p.dag_id)), ...(recon && recon.rows ? recon.rows : []).map((r) => r.dag_id), ...(rules && rules.pipelines ? rules.pipelines : []).map((p) => p.dag_id), ...rows.map((r) => r.dag_id)].filter(Boolean))];
  const nameOf = (d) => { const ps = pipelines.filter((x) => x.dag_id === d); return ps.length === 1 ? ps[0].name : ps.length > 1 ? `${d} · ${ps.length} pipelines` : d; };
  const filters = (
    <div data-reconcile-filters style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginTop: 8, fontSize: 11 }}>
      <span data-reconcile-view={view} style={{ display: "inline-flex", gap: 2, marginRight: 6 }}>{[["visual", "Visual"], ["table", "Table"]].map(([v, l]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => onView && onView(v)} style={ghost(view === v)}>{l}</button>)}</span>
      <span style={{ color: th.sub }}>pipeline</span>
      <button type="button" aria-pressed={!pipe} onClick={() => setPipe("")} style={ghost(!pipe)}>all</button>
      {dagsSeen.map((d) => <button key={d} type="button" data-filter-pipe={d} aria-pressed={pipe === d} onClick={() => setPipe((v) => (v === d ? "" : d))} style={ghost(pipe === d)}>{nameOf(d)}</button>)}
      <span style={{ color: th.sub, marginLeft: 8 }}>show</span>
      <button type="button" data-filter-only aria-pressed={only} onClick={() => setOnly((v) => !v)} style={ghost(only)}>only gaps, held and unreconciled</button>
    </div>);
  const keepDag = (d) => !pipe || d === pipe;
  const whole = period !== "day";      // a week or a month: the dates; a day: that date's flow and rules
  const periodTable = whole && <PeriodSummary th={th} period={period} data={periodData} keepDag={keepDag} only={only} onDay={onDay} canOpen={canOpen} />;
  if (view !== "table") return (
    <div data-reconcile="ok" style={{ marginTop: 12 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
        <b style={{ fontSize: 13, color: th.text }}>Reconcile</b>
        <span>{whole ? `every business date of the ${period}, then every correction of the last ${days} days` : <>the whole reconciliation as a picture: the flow through the stages and the verdict for the chosen date, the rules reconciled, then every correction of the last {days} days · the table view has every number</>}</span>
        {onDays && <span style={{ marginLeft: "auto", display: "flex", border: `1px solid ${th.border}`, borderRadius: 8, overflow: "hidden" }}>{[14, 31, 62, 93].map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => onDays(d)} style={{ font: "inherit", fontSize: 11.5, fontWeight: days === d ? 700 : 500, padding: "3px 10px", border: 0, cursor: "pointer", background: days === d ? th.text : th.panel, color: days === d ? "#fff" : th.text }}>{d} days</button>)}</span>}
      </div>
      {filters}
      {periodTable}
      {!whole && <DateControlLine th={th} recon={recon} />}
      <ReconcileVisual correctionsOnly={whole} th={th} date={date} days={days} recon={recon} rules={rules} corrections={corrections} hist={hist} onOpen={onOpen} onDate={onDate} only={only} pipe={pipe} pipelines={pipelines} />
      <div data-reconcile-tiles style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0,1fr))", gap: 10, marginTop: 12 }}>
        {tile("Corrections", n(rows.filter((r) => keepDag(r.dag_id)).length), `${summary.filter((s2) => keepDag(s2.dag_id)).length} pipeline${summary.length === 1 ? "" : "s"}`)}
        {tile("Data corrections", n(data.filter((r) => keepDag(r.dag_id)).length), "files re-delivered, reloaded, restated", data.length ? PURPLE : th.text)}
        {tile("Transformation corrections", n(trans.filter((r) => keepDag(r.dag_id)).length), "reruns and backfill runs", trans.length ? "#b8800f" : th.text)}
        {tile("Rows restated", n(restatedRows), "rewritten by a later load", restatedRows ? BLUE : th.text)}
        {tile("Dates rewritten", n(datesRewritten), "earlier dates touched by a later load", datesRewritten ? BLUE : th.text)}
        {tile("Still not reconciled", n(unreconciled), "corrected dates whose verdict is not green", unreconciled ? RED : TEAL)}
      </div>
    </div>);
  return (
    <div data-reconcile="ok" style={{ marginTop: 12 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
        <b style={{ fontSize: 13, color: th.text }}>Reconcile</b>
        <span>{whole ? `every business date of the ${period}, then every correction of the last ${days} days` : <>the whole reconciliation: the counts through every stage and the correctness check for the chosen date, then every correction of the last {days} days · a corrected date's "reconciles now" is its current verdict</>}</span>
        {onDays && <span style={{ marginLeft: "auto", display: "flex", border: `1px solid ${th.border}`, borderRadius: 8, overflow: "hidden" }}>{[14, 31, 62, 93].map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => onDays(d)} style={{ font: "inherit", fontSize: 11.5, fontWeight: days === d ? 700 : 500, padding: "4px 10px", border: 0, background: days === d ? NAVY : th.panel, color: days === d ? "#fff" : th.text, cursor: "pointer" }}>{d} days</button>)}</span>}
      </div>
      {filters}
      {periodTable}
      {!whole && <DateControlLine th={th} recon={recon} />}
      {!whole && date && <ReconciliationForDate th={th} date={date} recon={recon && recon.rows ? { ...recon, rows: recon.rows.filter((r) => keepDag(r.dag_id) && (!only || r.ok === false)) } : recon} hist={hist} onOpen={onOpen} />}
      {!whole && date && <TransformationRules th={th} date={date} rules={rules && rules.pipelines ? { ...rules, pipelines: rules.pipelines.filter((p) => keepDag(p.dag_id)) } : rules} onOpen={onOpen} />}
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
