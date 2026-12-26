// The three ways a business date runs on the file channel: the nightly schedule, a triggered run with a reason,
// and a backfill over a range. Airflow starts it, the same gate and the same dbt stages run it, Integration 360
// tags it so a changed number is tied to its cause. No host, path, schema owner or credential belongs here.
import React from "react";

const NAVY = "#10193b", TEAL = "#0e8f7e", BLUE = "#1168bd", AMBER = "#b8800f", MUTE = "#5c7c94", PURPLE = "#6d3ac0", RED = "#c0392b";

export const RUN_KINDS = [
  ["Scheduled", "every night", "The intake window opens at 9 PM ET and closes at 7 AM. Every new file on the share is taken once. The gate waits for all expected files for the date, then dbt runs the date.", "scheduled · the date's first verdict"],
  ["Triggered", "on demand, with a reason", "An operator starts a run for one date with the reason in the request: a corrected file released from quarantine, a retry after a failed load, one stage rerun after a model fix.", "triggered · reason · who · the run it replaces"],
  ["Backfill", "a range of dates, in order", "A range runs one date at a time, oldest first, the gate on each. The merge restates earlier rows; a new code version is a new manifest hash, so a changed number is tied to the deploy, not the data.", "backfill · range · what changed per date"],
];

export const BACKFILL_CASES = [
  ["Late file", "arrives after the cutoff, same name and date", "loads to its own date; the earlier verdict changes", "arrived late"],
  ["Corrected file", "replayed from quarantine after the vendor fixes it", "registry row goes quarantined to archived", "was quarantined for X, now loaded"],
  ["Config fix", "a wrong flag, a missing pattern, then a replay", "the file loads as it always should have", "config corrected"],
  ["Model change", "a fix to a dbt model, rerun for a range", "the same rows, a new manifest hash", "restated under code change"],
  ["Business correction", "an UPD file changes a position booked days ago", "the row for the earlier date changes in Stage 2", "restated: from, to, which file"],
];

const T = (props) => <text fontFamily="inherit" {...props} />;
const Box = ({ x, y, w, h = 36, t, s, c = TEAL, fill = "#fff", dash }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx="7" fill={fill} stroke={c} strokeWidth="1.5" strokeDasharray={dash ? "5 4" : undefined} />
    <T x={x + w / 2} y={y + (s ? 15 : h / 2 + 4)} fontSize="10.5" fontWeight="700" fill={fill === NAVY ? "#fff" : NAVY} textAnchor="middle">{t}</T>
    {s && <T x={x + w / 2} y={y + 27} fontSize="8" fill={fill === NAVY ? "#a9c1de" : c} textAnchor="middle">{s}</T>}
  </g>);
const A = ({ d, c = TEAL, dash }) => <path d={d} stroke={c} strokeWidth="1.5" fill="none" markerEnd={`url(#rn-${c === TEAL ? "t" : c === BLUE ? "b" : c === PURPLE ? "p" : c === RED ? "r" : "a"})`} strokeDasharray={dash ? "5 4" : undefined} />;

/** Three lanes, one per run kind. The same stations, drawn once per lane so the differences sit under each other. */
export function RunsPicture() {
  const lanes = [
    { y: 10, c: BLUE, label: "SCHEDULED · EVERY NIGHT", start: ["Window", "9 PM–7 AM ET"], startSub: "takes each new file once", gate: ["Gate", "all 44 files in?"], tag: "scheduled", tagSub: "the date's first verdict", merge: ["Merge", "this date only"] },
    { y: 112, c: AMBER, label: "TRIGGERED · ON DEMAND, WITH A REASON", start: ["Operator", "one date + reason"], startSub: "replaces a named run", gate: ["Gate", "or one stage only"], tag: "triggered", tagSub: "reason · who · replaces run", merge: ["Merge", "rows restated"] },
    { y: 214, c: PURPLE, label: "BACKFILL · A RANGE, IN ORDER", start: ["Range", "oldest date first"], startSub: "one date at a time", gate: ["Gate", "per date"], tag: "backfill", tagSub: "range · per date: what changed", merge: ["Merge", "earlier rows restated"] },
  ];
  return (
    <svg viewBox="0 0 1000 318" width="100%" style={{ display: "block" }} role="img" aria-label="Three lanes: a scheduled nightly run, a triggered run with a reason, and a backfill over a range; each goes through the same gate, loader, dbt stages and merge, and Integration 360 tags each one">
      <defs>{[["t", TEAL], ["b", BLUE], ["p", PURPLE], ["a", AMBER], ["r", RED]].map(([k, c]) => <marker key={k} id={`rn-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill={c} /></marker>)}</defs>
      {lanes.map((L) => (
        <g key={L.label}>
          <rect x={6} y={L.y} width={988} height={94} rx="10" fill={L.c} opacity="0.07" /><rect x={6} y={L.y} width={4} height={94} rx="2" fill={L.c} />
          <T x={18} y={L.y + 15} fontSize="8.5" fontWeight="800" fill={L.c} letterSpacing="1">{L.label}</T>
          <Box x={18} y={L.y + 26} w={96} t={L.start[0]} s={L.start[1]} c={L.c} fill="#fff" />
          <T x={66} y={L.y + 76} fontSize="7.5" fill={MUTE} textAnchor="middle">{L.startSub}</T>
          <A d={`M114 ${L.y + 44} H 134`} c={L.c} />
          <Box x={136} y={L.y + 26} w={96} t="Airflow" s="the ingestion DAG" c={TEAL} fill="#e6f4f2" />
          <A d={`M232 ${L.y + 44} H 252`} />
          <Box x={254} y={L.y + 26} w={96} t="Loader" s="validate · load" c={TEAL} fill="#e6f4f2" />
          <A d={`M350 ${L.y + 44} H 370`} />
          <Box x={372} y={L.y + 26} w={86} t={L.gate[0]} s={L.gate[1]} c={L.c} fill="#fff" />
          <A d={`M458 ${L.y + 44} H 478`} c={PURPLE} />
          <Box x={480} y={L.y + 26} w={66} t="build_stg" s="views · DQ" c={PURPLE} fill="#f2eefa" />
          <A d={`M546 ${L.y + 44} H 560`} c={PURPLE} />
          <Box x={562} y={L.y + 26} w={66} t="build_int" s="merge" c={PURPLE} fill="#f2eefa" />
          <A d={`M628 ${L.y + 44} H 642`} c={PURPLE} />
          <Box x={644} y={L.y + 26} w={70} t="build_imds" s="marts" c={PURPLE} fill="#f2eefa" />
          <T x={597} y={L.y + 76} fontSize="7.5" fill={MUTE} textAnchor="middle">dbt, one business date</T>
          <A d={`M714 ${L.y + 44} H 734`} c={PURPLE} />
          <Box x={736} y={L.y + 26} w={84} t={L.merge[0]} s={L.merge[1]} c={PURPLE} fill={NAVY} />
          <A d={`M820 ${L.y + 44} H 846`} c={NAVY} dash />
          <rect x={848} y={L.y + 22} width={140} height={46} rx="8" fill={NAVY} />
          <T x={918} y={L.y + 40} fontSize="10.5" fontWeight="800" fill="#8fd3c6" textAnchor="middle">{L.tag}</T>
          <T x={918} y={L.y + 56} fontSize="8" fill="#fff" textAnchor="middle">{L.tagSub}</T>
        </g>))}
      <T x={918} y={312} fontSize="8.5" fontWeight="800" fill={NAVY} textAnchor="middle">INTEGRATION 360 TAGS THE RUN</T>
      <T x={18} y={312} fontSize="8.5" fill={MUTE}>Same DAG, same gate, same dbt stages, same merge keys. The tag is the only difference a reader sees, and it says why the numbers changed.</T>
    </svg>);
}

export const RUNS_SLIDE = { key: "runs", chapter: "appendix", kicker: "Scheduled, triggered, backfill", title: "Three ways a business date runs, one pipeline",
  line: "On the file channel, Airflow starts a date three ways and dbt runs it the same way each time. What differs is the tag Integration 360 puts on the run, so a number that changed after the first verdict is tied to its cause." };

export function RunsDeck({ t }) {
  const border = t.border || "#d9dee3", sub = t.sub || "#4a5560", text = t.text || "#1a1a1a", panel = t.panel || "#fff";
  const colour = [BLUE, AMBER, PURPLE];
  return (
    <div data-runs-slide="">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 10 }}>
        {RUN_KINDS.map(([name, when, what, tag], k) => (
          <div key={name} data-run-kind={name.toLowerCase()} style={{ border: `1px solid ${border}`, borderTop: `4px solid ${colour[k]}`, borderRadius: 10, padding: "10px 12px", background: panel }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}><b style={{ fontSize: 13.5, color: text }}>{name}</b><span style={{ fontSize: 10.5, color: colour[k], fontWeight: 700 }}>{when}</span></div>
            <div style={{ fontSize: 11, color: sub, lineHeight: 1.45, marginTop: 4 }}>{what}</div>
            <div style={{ fontSize: 10, color: TEAL, fontWeight: 700, marginTop: 6 }}>tag: {tag}</div>
          </div>))}
      </div>
      <div style={{ marginTop: 10, border: `1px solid ${border}`, borderRadius: 12, padding: 8, background: "#fff" }}><RunsPicture /></div>
      <div style={{ marginTop: 10, fontSize: 10.5, fontWeight: 800, letterSpacing: 1, color: PURPLE }}>BACKFILL CASES THE PIPELINE ALREADY HANDLES, AND HOW EACH IS TAGGED</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0,1fr))", gap: 8, marginTop: 6 }}>
        {BACKFILL_CASES.map(([name, cause, effect, tag]) => (
          <div key={name} data-backfill-case={name} style={{ border: `1px solid ${border}`, borderRadius: 8, padding: "8px 10px", background: panel }}>
            <b style={{ fontSize: 12, color: text }}>{name}</b>
            <div style={{ fontSize: 10.5, color: sub, lineHeight: 1.4, marginTop: 3 }}>{cause}</div>
            <div style={{ fontSize: 10.5, color: sub, lineHeight: 1.4, marginTop: 3 }}><b style={{ color: PURPLE }}>Then:</b> {effect}</div>
            <div style={{ fontSize: 10, color: TEAL, fontWeight: 700, marginTop: 5 }}>tag: {tag}</div>
          </div>))}
      </div>
    </div>);
}
