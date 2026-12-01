// Documentation slides for the Business view: how the file loader and the dbt
// project actually work, drawn from generic_file_loader.py and its README.
// Three pictures: the loader's steps and exits for one file, the registry's
// states and recovery paths, and dbt's layers for one business date. Nothing
// here names a host, a schema owner, a link or a credential.
import React from "react";

const NAVY = "#10193b", TEAL = "#0e8f7e", RED = "#cc3344", AMBER = "#e0a13d", BLUE = "#1168bd", MUTE = "#5c7c94", VIOLET = "#6d3ac0";
const TEAL_SOFT = "#e6f4f2", RED_SOFT = "#fae0e2", AMBER_SOFT = "#fdf1d8", VIOLET_SOFT = "#f2eefa", BLUE_SOFT = "#e7f0fa", LINE = "#d6dde6", MONO = "ui-monospace, Menlo, monospace";

/* ---- the loader: eight steps, three exits (process_single_file) ---- */
export const LOADER_STEPS = [
  ["Discover", "scan *.out once", "one active regex must match"],
  ["Date", "from the filename", "POSITION_20261127"],
  ["Claim", "registry row locked", "(file, date) → RECEIVED"],
  ["Validate", "header · trailer · rows", "→ VALIDATED"],
  ["Load RAW", "15,000 rows a batch", "→ LOADING"],
  ["Reconcile", "rows loaded =", "rows the file promised"],
  ["Commit", "rows + counts, one", "Oracle transaction"],
  ["Archive", "move the file", "→ ARCHIVED"],
];
export const LOADER_EXITS = [
  ["Left in landing, untouched", "no regex matched · two matched · date unreadable · a run already in progress (INVESTIGATE)", "amber"],
  ["QUARANTINED", "moved to quarantine with one error code, e.g. HEADER_COUNT_MISMATCH, TRAILER_COUNT_MISMATCH", "red"],
  ["FAILED", "stays in landing, nothing committed: RAW_LOAD_FAILED or RAW_COUNT_MISMATCH", "red"],
  ["ARCHIVE_FAILED", "rows safe in RAW; only the move failed; the next run moves the file and loads nothing", "amber"],
];
export const LOADER_GUARANTEES = [
  ["Archived only after commit", "The file moves to the archive folder only once its rows and its counts are committed in one transaction."],
  ["A committed load is never repeated", "A second file for the same name and date finds ARCHIVED and is skipped; an archive-only retry moves the file and touches no rows."],
  ["Invalid is not the same as broken", "A file that fails its checks is quarantined; a file that failed technically stays where it is, so a valid file is never thrown away by mistake."],
  ["Every row can be found again", "Each RAW row carries the business date, the registry id and its row number in the file."],
];

export function LoaderFlow() {
  const W = 118, G = 22, X0 = 12, y = 40;
  const x = (i) => X0 + i * (W + G);
  const cx = (i) => x(i) + W / 2;
  const T = (props) => <text fontFamily="inherit" {...props} />;
  return (
    <svg viewBox="0 0 1140 300" width="100%" style={{ display: "block" }} role="img" aria-label="The loader's eight steps for one file and its three exits: quarantine after validation, FAILED during the load, ARCHIVE_FAILED after the commit">
      <defs>
        <marker id="lf-g" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5 0 10z" fill={MUTE} /></marker>
        <marker id="lf-r" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5 0 10z" fill={RED} /></marker>
        <marker id="lf-a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5 0 10z" fill={AMBER} /></marker>
      </defs>
      <T x={12} y={22} fontSize="11" fontWeight="700" letterSpacing="1.2" fill={MUTE}>HAPPY PATH · process_single_file()</T>
      {LOADER_STEPS.map(([h, a, b], i) => (
        <g key={h}>
          <rect x={x(i)} y={y} width={i === 7 ? W + 18 : W} height="64" rx="8" fill={i === 6 ? TEAL_SOFT : "#fff"} stroke={i === 6 ? TEAL : LINE} strokeWidth={i === 6 ? 1.6 : 1.2} />
          <T x={cx(i) + (i === 7 ? 9 : 0)} y={y + 22} fontSize="12" fontWeight="700" fill={NAVY} textAnchor="middle">{i + 1} · {h}</T>
          <T x={cx(i) + (i === 7 ? 9 : 0)} y={y + 39} fontSize="10" fill={MUTE} textAnchor="middle">{a}</T>
          <T x={cx(i) + (i === 7 ? 9 : 0)} y={y + 53} fontSize="10" fill={MUTE} textAnchor="middle" fontFamily={/→|_/.test(b) ? MONO : "inherit"}>{b}</T>
          {i < 7 && <path d={`M${x(i) + W} ${y + 32}H${x(i + 1) - 2}`} stroke={MUTE} strokeWidth="1.4" fill="none" markerEnd="url(#lf-g)" />}
        </g>))}
      <T x={cx(4)} y={124} fontSize="10" fill={MUTE} textAnchor="middle" fontFamily={MONO}>+ BUSINESS_DATE · FILE_REGISTRY_ID · FILE_ROW_NUMBER</T>
      {/* the boundary */}
      <line x1={x(7) - 11} y1={36} x2={x(7) - 11} y2={150} stroke={TEAL} strokeWidth="2.5" />
      <T x={x(7) - 11} y={166} fontSize="10" fontWeight="700" fill={TEAL} textAnchor="middle">before: nothing kept · after: never reloaded</T>
      {/* exits */}
      <T x={12} y={170} fontSize="11" fontWeight="700" letterSpacing="1.2" fill={RED}>EXITS</T>
      {[0, 1, 2].map((i) => <path key={i} d={`M${cx(i)} ${y + 64}V190`} stroke={AMBER} strokeWidth="1.4" strokeDasharray="4 4" fill="none" markerEnd={i === 0 ? "url(#lf-a)" : undefined} />)}
      <path d={`M${cx(3)} ${y + 64}V190`} stroke={RED} strokeWidth="1.6" fill="none" markerEnd="url(#lf-r)" />
      <path d={`M${cx(4)} ${y + 64}V190`} stroke={RED} strokeWidth="1.6" fill="none" markerEnd="url(#lf-r)" />
      <path d={`M${cx(5)} ${y + 64}V190`} stroke={RED} strokeWidth="1.6" fill="none" markerEnd="url(#lf-r)" />
      <path d={`M${cx(7) + 9} ${y + 64}V190`} stroke={AMBER} strokeWidth="1.6" fill="none" markerEnd="url(#lf-a)" />
      {[[12, 258, 0], [372, 238, 1], [622, 218, 2], [900, 228, 3]].map(([bx, bw, k]) => { const [h, b, c] = LOADER_EXITS[k]; const col = c === "red" ? RED : AMBER, soft = c === "red" ? RED_SOFT : AMBER_SOFT; const words = b.split(" "); const lines = []; let cur = ""; words.forEach((w) => { if ((cur + " " + w).length > bw / 6.2) { lines.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; }); if (cur) lines.push(cur); return (
        <g key={h}>
          <rect x={bx} y={192} width={bw} height={30 + lines.length * 13} rx="8" fill={soft} stroke={col} />
          <T x={bx + 12} y={211} fontSize="11.5" fontWeight="700" fill={NAVY}>{h}</T>
          {lines.slice(0, 4).map((l, j) => <T key={j} x={bx + 12} y={226 + j * 13} fontSize="10" fill={MUTE}>{l}</T>)}
        </g>); })}
      <T x={12} y={290} fontSize="11" fill={MUTE}>A FAILED file is retried automatically only when RAW_ROW_COUNT is null or 0. If rows may exist, the loader stops with INVESTIGATE rather than risk duplicates.</T>
    </svg>);
}

/* ---- the registry: states and recovery (claim_file_registry) ---- */
export const REGISTRY_RULES = [
  ["ARCHIVED", "A second file for the same name and date is a duplicate: skipped, nothing touched.", "SKIPPED"],
  ["ARCHIVE_FAILED", "Only the file move is retried. RAW is never loaded again.", "archive-only"],
  ["QUARANTINED", "A corrected file put back in landing resets the row to RECEIVED, clears the old evidence and adds one to RETRY_COUNT.", "reprocess"],
  ["FAILED", "Retried only when RAW_ROW_COUNT is null or 0. If rows may already exist, INVESTIGATE: a person checks RAW first.", "guarded retry"],
  ["RECEIVED · VALIDATED · LOADING", "Another run is in flight, or a stale one was left behind. INVESTIGATE; nothing is processed twice.", "stop"],
];
export function RegistryStates() {
  const T = (props) => <text fontFamily="inherit" {...props} />;
  const S = ({ x, y, w, label, kind }) => { const col = kind === "ok" ? TEAL : kind === "bad" ? RED : kind === "warn" ? AMBER : NAVY, soft = kind === "ok" ? TEAL_SOFT : kind === "bad" ? RED_SOFT : kind === "warn" ? AMBER_SOFT : "#fff"; return (
    <g><rect x={x} y={y} width={w} height="40" rx="20" fill={soft} stroke={col} strokeWidth={kind === "ok" ? 1.8 : 1.3} /><T x={x + w / 2} y={y + 25} fontSize="11.5" fontWeight="700" fill={NAVY} textAnchor="middle" fontFamily={MONO}>{label}</T></g>); };
  return (
    <svg viewBox="0 0 800 300" width="100%" style={{ display: "block" }} role="img" aria-label="Registry state machine: RECEIVED to VALIDATED to LOADING to ARCHIVED, with QUARANTINED, FAILED and ARCHIVE_FAILED as exception states and their recovery transitions">
      <defs>
        <marker id="rs-g" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5 0 10z" fill={MUTE} /></marker>
        <marker id="rs-t" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5 0 10z" fill={TEAL} /></marker>
      </defs>
      <S x={100} y={60} w={120} label="RECEIVED" /><S x={256} y={60} w={120} label="VALIDATED" /><S x={412} y={60} w={120} label="LOADING" /><S x={600} y={60} w={120} label="ARCHIVED" kind="ok" />
      <S x={90} y={200} w={140} label="QUARANTINED" kind="bad" /><S x={412} y={200} w={120} label="FAILED" kind="bad" /><S x={580} y={200} w={150} label="ARCHIVE_FAILED" kind="warn" />
      <g stroke={MUTE} strokeWidth="1.4" fill="none" markerEnd="url(#rs-g)">
        <path d="M220 80H254" /><path d="M376 80H410" /><path d="M532 80H598" />
        <path d="M160 100V198" /><path d="M472 100V198" /><path d="M660 100V198" />
      </g>
      <g fontSize="9.5" fill={MUTE}>
        <T x={237} y={52} textAnchor="middle">checks pass</T><T x={393} y={52} textAnchor="middle">start load</T><T x={565} y={52} textAnchor="middle">commit + move</T>
        <T x={166} y={150}>checks fail</T><T x={478} y={150}>load error</T><T x={666} y={150}>move fails</T>
      </g>
      <g stroke={TEAL} strokeWidth="1.4" fill="none" strokeDasharray="5 4" markerEnd="url(#rs-t)">
        <path d="M110 200C72 180 72 120 110 102" /><path d="M522 200C560 180 560 120 524 102" /><path d="M720 200C758 180 758 120 720 102" />
      </g>
      <g fontSize="9.5" fill={TEAL}>
        <T x={4} y={140}>corrected file</T><T x={4} y={152}>put back:</T><T x={4} y={164}>RECEIVED again,</T><T x={4} y={176}>RETRY_COUNT + 1</T>
        <T x={552} y={128}>retry only</T><T x={552} y={140}>if RAW_ROW_</T><T x={552} y={152}>COUNT is</T><T x={552} y={164}>null or 0</T>
        <T x={796} y={140} textAnchor="end">archive</T><T x={796} y={152} textAnchor="end">only:</T><T x={796} y={164} textAnchor="end">move the</T><T x={796} y={176} textAnchor="end">file</T>
      </g>
      <T x={14} y={268} fontSize="10.5" fill={MUTE}>The claim is a SELECT … FOR UPDATE on (FILE_NAME, BUSINESS_DATE). Each row keeps the file, trailer and RAW counts,</T>
      <T x={14} y={284} fontSize="10.5" fill={MUTE}>the timestamp of each step, the error code and its detail.</T>
    </svg>);
}

/* ---- dbt: five layers for one business date ---- */
export const DBT_LAYERS = [
  ["Sources · 9", "RAW_ACCOUNTS RAW_EOD_POSITIONS RAW_TRANSACTION_HEADER RAW_TAXLOT RAW_ASSETS …", "text columns, as the file sent them", "src"],
  ["Staging · 10 views", "One date only: WHERE business_date = the variable. Cast and normalise: text to DATE and NUMBER, trim, upper.", "required fields flagged: dq_status_cd PASS | FAIL", "stg"],
  ["Intermediate · 10", "PASS rows only. Incremental merge on business keys: account, portfolio, position, transaction, tax lot, asset.", "a rerun of the date updates, never duplicates", "int"],
  ["Target shaping · 6", "Reshape the entities into holding, rule and trade structures.", "lookups in the enrichment database over a link; new keys from Oracle sequences", "int"],
  ["Published marts · 8", "Holding and trade schemas, merged on keys. Consumers read a stable shape.", "built last, optionally in a second target", "mart"],
];
export const ONE_ROW = [
  ["file", "TRANSACTIONHEADER_20261127.out", "Pipe delimited, header, trailer with the row count. Zero rows are allowed for this file type."],
  ["RAW_TRANSACTION_HEADER", "Row 4,118 of the file", "Every field is text. The loader adds BUSINESS_DATE, the registry id and FILE_ROW_NUMBER 4118."],
  ["stg_transaction_header", "Typed and checked", "trade_date becomes a DATE, amount a NUMBER. Five required fields present, so dq_status_cd = PASS."],
  ["int_transaction", "Merged on transaction_id", "Joined to the account and the instrument the other feeds described. A later correction updates this row."],
  ["published marts", "Written by merge", "Reshaped into the trade structure, enriched over the link, written to the trade schema."],
  ["the other path", "Had settlement_date been empty", "The row stays in RAW and in staging marked FAIL with MISSING_SETTLEMENT_DATE, and goes no further. Nothing dropped, nothing invented."],
];
export function DbtLayers() {
  const T = (props) => <text fontFamily="inherit" {...props} />;
  const col = (i) => 12 + i * 228;
  return (
    <svg viewBox="0 0 1140 250" width="100%" style={{ display: "block" }} role="img" aria-label="dbt layers for one business date: RAW sources, staging views with a DQ flag, intermediate tables taking PASS rows, target shaping, published marts; FAIL rows stay visible in staging">
      <defs>
        <marker id="db-g" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5 0 10z" fill={MUTE} /></marker>
        <marker id="db-r" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5 0 10z" fill={RED} /></marker>
      </defs>
      {DBT_LAYERS.map(([h, a, b, kind], i) => {
        const stroke = kind === "mart" ? TEAL : kind === "src" ? LINE : VIOLET, fill = kind === "mart" ? TEAL_SOFT : "#fff";
        const wrap = (s, n) => { const out = []; let cur = ""; s.split(" ").forEach((w) => { if ((cur + " " + w).length > n) { out.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; }); if (cur) out.push(cur); return out; };
        const la = wrap(a, kind === "src" ? 24 : 32).slice(0, 4), lb = wrap(b, 34).slice(0, 2);
        return (
          <g key={h}>
            <T x={col(i)} y={22} fontSize="10.5" fontWeight="700" letterSpacing="1" fill={MUTE}>{h.toUpperCase()}</T>
            <rect x={col(i)} y={36} width={200} height={122} rx="10" fill={fill} stroke={stroke} strokeWidth={kind === "src" ? 1.2 : 1.5} />
            {la.map((l, j) => <T key={j} x={col(i) + 12} y={58 + j * 15} fontSize="11" fontWeight={j === 0 ? 600 : 400} fill={NAVY} fontFamily={kind === "src" ? MONO : "inherit"}>{l}</T>)}
            {lb.map((l, j) => <T key={j} x={col(i) + 12} y={126 + j * 14} fontSize="10" fill={MUTE} fontFamily={/dq_|PASS|_/.test(l) ? MONO : "inherit"}>{l}</T>)}
            {i < 4 && <path d={`M${col(i) + 200} 97H${col(i + 1) - 2}`} stroke={MUTE} strokeWidth="1.4" fill="none" markerEnd="url(#db-g)" />}
          </g>);
      })}
      <path d={`M${col(1) + 100} 158V196`} stroke={RED} strokeWidth="1.6" fill="none" markerEnd="url(#db-r)" />
      <rect x={col(1)} y={198} width={428} height={44} rx="10" fill={RED_SOFT} stroke={RED} />
      <T x={col(1) + 12} y={217} fontSize="11.5" fontWeight="700" fill={NAVY}>FAIL rows stop here, visible with their reasons</T>
      <T x={col(1) + 12} y={233} fontSize="10" fill={MUTE} fontFamily={MONO}>dq_fail_reason_cds = MISSING_ACCOUNT_ID, MISSING_TRADE_DATE</T>
      <T x={col(3)} y={217} fontSize="11" fontWeight="600" fill={NAVY}>Run order is the dependency graph</T>
      <T x={col(3)} y={233} fontSize="10" fill={MUTE}>staging → intermediate → shaping → marts; every model needs business_date</T>
    </svg>);
}

/* ---- what is not in the code yet ---- */
export const CODE_GAPS = [
  ["No orchestration", "There is no Airflow DAG. The loader's main() runs the files it finds, one after another, on one connection. \"All files are in, run dbt\" is a person's decision."],
  ["No completeness or lateness check", "DELIVERY_FREQUENCY is read from configuration and not enforced. Nothing says a file is late or a date is incomplete."],
  ["No stale-state detection", "A row left in RECEIVED, VALIDATED or LOADING blocks its file with INVESTIGATE until someone clears it."],
  ["Reconciliation is the loader's own count", "Rows loaded is the Python counter, not a count of the RAW table. A true reconciliation reads RAW back by registry id."],
  ["Malformed rows pass silently", "A short row becomes NULLs, a non-UTF-8 byte or a blank line fails the whole file as RAW_LOAD_FAILED instead of a validation code."],
  ["No dbt tests", "Uniqueness, not-null keys, relationships and accepted values are not asserted; the DQ flag covers required fields only."],
];

export const DOCS_SLIDES = [
  { key: "loader", chapter: "docs", kicker: "The file loader", title: "One file, eight steps, three exits", line: "What generic_file_loader.py does with each .out file it finds: discover, date, claim, validate, load, reconcile, commit, archive. The green line is the point of no return." },
  { key: "registry", chapter: "docs", kicker: "The file registry", title: "One row per file and business date", line: "FILE_REGISTRY is the only place that knows whether a delivery happened, how far it got and why it stopped. The claim on it is what makes a rerun safe." },
  { key: "dbt", chapter: "docs", kicker: "The dbt project", title: "Five layers, one business date", line: "Once the loader has committed, dbt turns the day's RAW tables into typed, checked, merged and published tables. A bad row stops in staging with its reason." },
  { key: "gaps", chapter: "docs", kicker: "Read from the code", title: "What is not in the code yet", line: "Observations from the loader source and the README, and where the hub design picks each one up." },
];
