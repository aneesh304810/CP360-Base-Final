// Backfill, in our context: what it means on the file channel, the three ways it is done, the order it runs in,
// how hard each case is, and the framework the hub gives so nobody writes a one-off script.
// The source is our own pipeline: the intake wrapper, the loader and its registry, dbt's incremental merge on Oracle.
// No host, path, schema owner, credential or other product belongs here.
import React from "react";

const NAVY = "#10193b", TEAL = "#0e8f7e", BLUE = "#1168bd", AMBER = "#b8800f", MUTE = "#5c7c94", PURPLE = "#6d3ac0", RED = "#c0392b";

export const BACKFILL = {
  meaning: "Processing a business date again, or for the first time after its day has passed: the vendor's files for a date that was missed, corrected, or never loaded, carried through RAW, the stages and the marts as if it had run on the night.",
  ways: [
    ["By date range", "Airflow", "The backfill DAG runs a range of dates, oldest first, one date at a time. Each date passes the same completeness gate and the same dbt stages as a nightly run.", "a missed week; history before go-live"],
    ["By file", "the loader", "A file replayed from quarantine or the share loads to the date in its name. The registry refuses a file already archived for that name and date, so a re-send cannot double-load.", "a corrected file; a late delivery"],
    ["By rows", "dbt merge", "The intermediate models merge on business keys for the date. Running a date twice updates the same rows; it never appends a second copy.", "a model fix; a business correction in an UPD file"],
  ],
  order: [
    ["RAW", "the files for the date, loaded first", "the registry row, counts, the archive"],
    ["Stage 2", "views and merges catch up, this date only", "DQ flags, held rows, rows restated"],
    ["IMDS · PBDW", "the marts refresh for the date", "counts promised vs published, the close"],
  ],
  scenarios: [
    ["Late file", "arrives after the cutoff with its own date in the name", "loads to that date; the gate releases; the date's verdict changes", "arrived late"],
    ["Missing file", "never arrives for a date", "the date stays open; a waiver or a chase is recorded", "waived · chased"],
    ["Corrected file", "the vendor fixes a quarantined file and re-sends it", "replayed; registry goes quarantined to archived, retry count up", "was quarantined for X, now loaded"],
    ["Re-sent file", "same name and date after it was archived", "the registry refuses it; an operator releases it if it is a restatement", "duplicate skipped · released"],
    ["Config fix", "a wrong zero-row flag, a missing pattern, a new feed", "the file replays and loads as it always should have", "config corrected"],
    ["Model change", "a dbt fix, rerun for a range of dates", "the same rows restated under a new manifest hash", "restated under code change"],
    ["Business correction", "an UPD file changes a position booked days ago", "the earlier date's row changes in Stage 2: from, to, which file", "restated: from → to"],
    ["History before go-live", "a range of dates the vendor re-delivers", "the backfill DAG runs them oldest first, the gate on each", "backfill · range"],
  ],
  framework: [
    ["By date range", "the backfill DAG: a range, oldest first, one date at a time, the gate on each"],
    ["By file or feed", "one file replayed, or every file of a feed for a range"],
    ["By stage", "RAW only, or Stage 2 and the marts only, after a model change"],
    ["No duplicates", "the registry's one load per name and date; the merge on keys"],
    ["Downstream aware", "the marts refresh for the date; who read the old number is known"],
    ["Reconciled per date", "file, trailer and RAW counts, then promised against published, for every date in the range"],
    ["Tagged", "scheduled, triggered or backfill, with the reason, the range and what changed"],
    ["Retry and rollback", "a failed date retries after cleanup; a date can be re-run from RAW because RAW is kept"],
  ],
};

const T = (props) => <text fontFamily="inherit" {...props} />;

/** Backfill RAW first, then the stages and the marts catch up, with the registry and merge keys as the two locks. */
export function BackfillPicture() {
  return (
    <svg viewBox="0 0 1000 230" width="100%" style={{ display: "block" }} role="img" aria-label="A range of dates runs oldest first: each date loads to RAW through the registry, then Stage 2 merges on keys, then the marts refresh; Integration 360 reads each step and tags the run as backfill">
      <defs>{[["t", TEAL], ["b", BLUE], ["p", PURPLE], ["a", AMBER]].map(([k, c]) => <marker key={k} id={`bf-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill={c} /></marker>)}</defs>
      {["Dec 8", "Dec 9", "Dec 10", "Dec 11"].map((d, i) => (
        <g key={d}>
          <rect x={18} y={16 + i * 44} width={86} height={34} rx="7" fill={i === 3 ? "#fff" : "#eaf2fb"} stroke={BLUE} strokeDasharray={i === 3 ? "5 4" : undefined} />
          <T x={61} y={32 + i * 44} fontSize="10.5" fontWeight="700" fill={NAVY} textAnchor="middle">{d}</T>
          <T x={61} y={44 + i * 44} fontSize="8" fill={BLUE} textAnchor="middle">{i === 3 ? "already run" : "missed"}</T>
          {i < 2 && <path d={`M61 ${50 + i * 44} V ${58 + i * 44}`} stroke={BLUE} strokeWidth="1.5" fill="none" markerEnd="url(#bf-b)" />}
        </g>))}
      <T x={61} y={212} fontSize="8" fill={MUTE} textAnchor="middle">oldest first, one at a time</T>
      <path d="M104 72 H 134" stroke={BLUE} strokeWidth="1.5" fill="none" markerEnd="url(#bf-b)" />
      <rect x={136} y={14} width={246} height={116} rx="10" fill={TEAL} opacity="0.08" /><rect x={136} y={14} width={246} height={4} rx="2" fill={TEAL} />
      <T x={146} y={32} fontSize="8.5" fontWeight="800" fill={TEAL} letterSpacing="1">1 · RAW FIRST</T>
      <rect x={146} y={42} width={104} height={40} rx="7" fill="#fff" stroke={TEAL} strokeWidth="1.5" /><T x={198} y={58} fontSize="10.5" fontWeight="700" fill={NAVY} textAnchor="middle">Gate</T><T x={198} y={72} fontSize="8" fill={TEAL} textAnchor="middle">all files for the date?</T>
      <path d="M250 62 H 266" stroke={TEAL} strokeWidth="1.5" fill="none" markerEnd="url(#bf-t)" />
      <rect x={268} y={42} width={104} height={40} rx="7" fill="#e6f4f2" stroke={TEAL} strokeWidth="1.5" /><T x={320} y={58} fontSize="10.5" fontWeight="700" fill={NAVY} textAnchor="middle">Loader → RAW</T><T x={320} y={72} fontSize="8" fill={TEAL} textAnchor="middle">validate · load · reconcile</T>
      <rect x={146} y={92} width={226} height={28} rx="6" fill="#fff" stroke={RED} strokeDasharray="3 3" /><T x={259} y={110} fontSize="8.5" fontWeight="700" fill={RED} textAnchor="middle">lock 1 · registry: one load per name and date, ever</T>
      <path d="M382 62 H 404" stroke={PURPLE} strokeWidth="1.5" fill="none" markerEnd="url(#bf-p)" />
      <rect x={406} y={14} width={246} height={116} rx="10" fill={PURPLE} opacity="0.08" /><rect x={406} y={14} width={246} height={4} rx="2" fill={PURPLE} />
      <T x={416} y={32} fontSize="8.5" fontWeight="800" fill={PURPLE} letterSpacing="1">2 · STAGE 2 CATCHES UP</T>
      <rect x={416} y={42} width={104} height={40} rx="7" fill="#f2eefa" stroke={PURPLE} strokeWidth="1.5" /><T x={468} y={58} fontSize="10.5" fontWeight="700" fill={NAVY} textAnchor="middle">build_stg</T><T x={468} y={72} fontSize="8" fill={PURPLE} textAnchor="middle">views · DQ flags</T>
      <path d="M520 62 H 536" stroke={PURPLE} strokeWidth="1.5" fill="none" markerEnd="url(#bf-p)" />
      <rect x={538} y={42} width={104} height={40} rx="7" fill="#f2eefa" stroke={PURPLE} strokeWidth="1.5" /><T x={590} y={58} fontSize="10.5" fontWeight="700" fill={NAVY} textAnchor="middle">build_int</T><T x={590} y={72} fontSize="8" fill={PURPLE} textAnchor="middle">merge, this date only</T>
      <rect x={416} y={92} width={226} height={28} rx="6" fill="#fff" stroke={RED} strokeDasharray="3 3" /><T x={529} y={110} fontSize="8.5" fontWeight="700" fill={RED} textAnchor="middle">lock 2 · merge on keys: update, never a second copy</T>
      <path d="M652 62 H 674" stroke={PURPLE} strokeWidth="1.5" fill="none" markerEnd="url(#bf-p)" />
      <rect x={676} y={14} width={150} height={116} rx="10" fill={NAVY} opacity="0.08" /><rect x={676} y={14} width={150} height={4} rx="2" fill={NAVY} />
      <T x={686} y={32} fontSize="8.5" fontWeight="800" fill={NAVY} letterSpacing="1">3 · MARTS REFRESH</T>
      <rect x={686} y={42} width={130} height={40} rx="7" fill={NAVY} /><T x={751} y={58} fontSize="10.5" fontWeight="700" fill="#fff" textAnchor="middle">IMDS · PBDW</T><T x={751} y={72} fontSize="8" fill="#a9c1de" textAnchor="middle">the date, republished</T>
      <T x={751} y={110} fontSize="8" fill={MUTE} textAnchor="middle">who read the old number?</T>
      <path d="M826 62 H 848" stroke={AMBER} strokeWidth="1.5" fill="none" markerEnd="url(#bf-a)" strokeDasharray="5 4" />
      <rect x={850} y={14} width={140} height={116} rx="10" fill={NAVY} />
      <T x={920} y={34} fontSize="8.5" fontWeight="800" fill="#8fd3c6" textAnchor="middle" letterSpacing="1">INTEGRATION 360</T>
      <T x={920} y={54} fontSize="10.5" fontWeight="800" fill="#fff" textAnchor="middle">tag: backfill</T>
      {["range · which dates", "per date: files, rows", "from → to, which file", "manifest hash if code"].map((l, i) => <T key={l} x={920} y={72 + i * 13} fontSize="8" fill="#a9c1de" textAnchor="middle">{l}</T>)}
      <rect x={136} y={146} width={854} height={62} rx="10" fill="#fff" stroke="#d9dee3" />
      <T x={150} y={164} fontSize="8.5" fontWeight="800" fill={NAVY} letterSpacing="1">THE PRINCIPLE</T>
      <T x={150} y={182} fontSize="10" fill={NAVY}>Backfill RAW first, then let Stage 2 and the marts catch up, one date at a time. The same gate, the same models, the same keys as the night run.</T>
      <T x={150} y={198} fontSize="10" fill={MUTE}>A backfill that needs its own script is a backfill the hub cannot explain. Every path above is the ordinary pipeline with a different start.</T>
    </svg>);
}

export const BACKFILL_SLIDE = { key: "backfill", chapter: "appendix", kicker: "Backfill, in our context", title: "Backfill on the file channel: the framework and the scenarios",
  line: BACKFILL.meaning };

export function BackfillDeck({ t }) {
  const border = t.border || "#d9dee3", sub = t.sub || "#4a5560", text = t.text || "#1a1a1a", panel = t.panel || "#fff";
  return (
    <div data-backfill-slide="">
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 10 }}>
        {BACKFILL.ways.map(([name, by, what, ex], k) => (
          <div key={name} data-backfill-way={name} style={{ border: `1px solid ${border}`, borderTop: `4px solid ${[BLUE, TEAL, PURPLE][k]}`, borderRadius: 10, padding: "9px 12px", background: panel }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}><b style={{ fontSize: 13, color: text }}>{name}</b><span style={{ fontSize: 10.5, color: [BLUE, TEAL, PURPLE][k], fontWeight: 700 }}>{by}</span></div>
            <div style={{ fontSize: 10.5, color: sub, lineHeight: 1.45, marginTop: 3 }}>{what}</div>
            <div style={{ fontSize: 10, color: MUTE, marginTop: 4 }}><b style={{ color: text }}>Used for:</b> {ex}</div>
          </div>))}
      </div>
      <div style={{ marginTop: 10, border: `1px solid ${border}`, borderRadius: 12, padding: 8, background: "#fff" }}><BackfillPicture /></div>
      <div style={{ marginTop: 10, fontSize: 10.5, fontWeight: 800, letterSpacing: 1, color: PURPLE }}>THE SCENARIOS, AND HOW EACH IS TAGGED</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 8, marginTop: 6 }}>
        {BACKFILL.scenarios.map(([name, cause, effect, tag]) => (
          <div key={name} data-backfill-scenario={name} style={{ border: `1px solid ${border}`, borderRadius: 8, padding: "8px 10px", background: panel }}>
            <b style={{ fontSize: 12, color: text }}>{name}</b>
            <div style={{ fontSize: 10.5, color: sub, lineHeight: 1.4, marginTop: 3 }}>{cause}</div>
            <div style={{ fontSize: 10.5, color: sub, lineHeight: 1.4, marginTop: 3 }}><b style={{ color: PURPLE }}>The hub:</b> {effect}</div>
            <div style={{ fontSize: 10, color: TEAL, fontWeight: 700, marginTop: 5 }}>tag: {tag}</div>
          </div>))}
      </div>
      <div style={{ marginTop: 10, borderRadius: 10, background: NAVY, color: "#fff", padding: "9px 12px" }}>
        <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 1, color: "#8fd3c6" }}>ONE BACKFILL FRAMEWORK, NOT SCRIPTS · what the hub supports and Integration 360 shows</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: "6px 14px", marginTop: 7 }}>
          {BACKFILL.framework.map(([name, line]) => (
            <div key={name} data-backfill-framework={name} style={{ fontSize: 10.5, lineHeight: 1.4 }}><b style={{ color: "#fff" }}>{name}.</b> <span style={{ color: "#a9c1de" }}>{line}</span></div>))}
        </div>
      </div>
    </div>);
}
