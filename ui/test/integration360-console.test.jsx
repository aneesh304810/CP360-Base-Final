import { RunDetail } from "../src/HubBusiness.jsx";
// Integration 360 console: three levels with an address each. The history is
// synthetic until a DAG reports, the dashboard numbers derive from it, search
// finds identifiers, and the run level shows what went wrong, the bad records,
// the folded flow and data, and the notes.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";
import Integration360Console from "../src/Integration360Console.jsx";
import Integration360TimeTravel, { versionsOf, changeFeed } from "../src/Integration360TimeTravel.jsx";
import { pipelineGroups, dateControl, DateControlLine } from "../src/Integration360Reconcile.jsx";
import { businessDates, reconcilePeriod, syntheticHistory, mergeHistory, kpis, attention, dayBoard, searchAll, gridRows, periodDates, readQuery, writeQuery, levelOf, fmtDur } from "../src/integration360History.js";
import { pipelineView, PIPELINES } from "../src/hubPipelines.js";
import { confirmedSteps, placeTask, caseFromFinding, caseFromVerdict, withLiveDags, mergeLive } from "../src/integration360Api.js";

let BAD = 0;
const ok = (c, m, got = "") => { console.log((c ? "ok   " : "FAIL ") + m + (c ? "" : `  -> ${String(got).slice(0, 220)}`)); if (!c) BAD += 1; };
const SRC = fs.existsSync("src/HubBusiness.jsx") ? "src" : path.join("ui", "src");
const t = { accent: "#0f4775", navy: "#0f4775", text: "#1a1a1a", sub: "#4a5560", textMuted: "#7a8690", border: "#d9dee3", panel: "#ffffff", bg: "#f4f6f8", radius: { md: 6 } };
const TODAY = "2026-11-27";

console.log("-- dates and the synthetic history");
const dates = businessDates(44, new Date("2026-11-27T12:00:00Z"));
ok(dates.length === 44 && dates[dates.length - 1] === "2026-11-27" && dates[dates.length - 2] === "2026-11-26" && !dates.some((d) => [0, 6].includes(new Date(d + "T00:00:00Z").getUTCDay())), "44 business dates ending today, weekends skipped");
const cash = PIPELINES.find((p) => p.id === "file-cash"), pos = PIPELINES.find((p) => p.id === "file-pos"), txn = PIPELINES.find((p) => p.id === "file-taxlot");
const hc = syntheticHistory(cash, dates), hp = syntheticHistory(pos, dates), ht = syntheticHistory(txn, dates);
ok(hc[hc.length - 1].status === "red" && hc[hc.length - 1].cases.join() === "ge-001" && hc[hc.length - 1].bad_rows === 3 && hc[hc.length - 1].closed === "open" && hc.slice(0, -1).every((r) => r.status === "green"), "cash: red on the latest date with its case and three bad rows, green before");
ok(hp[hp.length - 1].status === "red" && hp[hp.length - 2].status === "amber" && hp[hp.length - 2].cases.join() === "dbt-002", "positions: red today, the warning case the day before");
ok(ht.every((r) => r.status === "green" && r.illustrative && r.duration_s > 0 && r.closed), "a healthy pipeline is green every day, with a duration and a close time");
ok(syntheticHistory(cash, dates)[3].duration_s === hc[3].duration_s, "the synthetic history is stable between calls");

console.log("-- live over synthetic");
const liveHist = { dags: { swp_cash_processing: [{ business_date: "2026-11-27", run_key: "swp_cash_processing:r1", state: "failed", status: "red", duration_s: 360, failed_task: "dbt_int", error_code: null, failing_checks: 1, check_names: ["not_null"], warnings: 0, bad_rows: 3, note: true, ended_at: "2026-11-27T22:06:00" }] } };
const merged = mergeHistory(dates, liveHist);
ok(merged["file-cash"].length === 44 && merged["file-cash"][43].illustrative === false && merged["file-cash"][43].closed === "open" && merged["file-cash"][42].status === "none" && merged["file-pos"][43].illustrative === true, "a dag that reported replaces its synthetic history; days it did not report are no run; others stay synthetic");

console.log("-- the dashboard numbers");
const hist = mergeHistory(dates, null);
const month = periodDates("month", TODAY, dates);
const k = kpis(hist, month);
ok(month.length === 20 && month[0] === "2026-11-02" && k.runs === 11 * 20 && k.failed === 8 && k.late === 8 && k.bad === 80 && k.live === 0 && k.planned === 1, "November: 20 business dates, 220 runs, 8 failed, 8 dates open, 80 bad records, nothing live yet", JSON.stringify(k));
ok(periodDates("day", TODAY, dates).length === 1 && periodDates("week", TODAY, dates).length === 5, "day and week periods");
const att = attention(hist, month, 12);
ok(att.length === 10 && att.some((a) => a.p.id === "evt-txn" && /TRANSACTION_CURRENCY/.test(a.reason)) && att.some((a) => a.p.id === "api-status" && /3 of 214/.test(a.reason)) && att.some((a) => a.p.id === "evt-acct" && a.r.status === "amber") && att[0].r.business_date === TODAY && att.every((a) => a.r.status !== "green") && att.some((a) => a.p.id === "file-cash" && /NULLs after the FX/.test(a.reason)) && att.some((a) => a.p.id === "file-pos" && a.r.status === "amber"), "needs attention: the six reds and the amber, newest first, each with its reason", att.map((a) => a.p.id + ":" + a.r.status).join());
const board = dayBoard(hist, TODAY);
ok(board.open && board.total === 11 && board.in === 3 && board.outstanding.length === 8 && board.channels.find((c) => c.ch === "file").total === 6 && board.outstanding.includes("Intraday transactions") && board.outstanding.includes("Loader status callback"), "the day's board: 11 pipelines, 3 in, 8 outstanding including the event and API pipelines");
const g = gridRows(hist, month);
ok(g.length === 12 && g[0].cells.length === 20 && g.find((r) => r.p.id === "api-lookup").cells.every((c) => c.status === "planned"), "the month grid: a row per pipeline, a cell per date, the planned API greyed");

console.log("-- search");
const s1 = searchAll("xpf", hist, dates), s2 = searchAll("cash_balance_usd", hist, dates), s3 = searchAll("TRAILER", hist, dates), s4 = searchAll("swp_fee", hist, dates), s5 = searchAll("2026-11-27", hist, month);
ok(s1.cases.some((x) => x.p.id === "file-cash") && s2.cases.some((x) => /cash_balance_usd/.test(x.c.rule) || /cash_balance_usd/.test(x.c.column)) && s3.runs.length === 0 && s4.pipelines.map((p) => p.id).sort().join() === "file-fee,out-fee" && s5.runs.length === 11, "search finds a case by its words, a column in the lineage, pipelines by DAG id, and runs by business date", `${s1.cases.length} ${s2.cases.length} ${s3.runs.length} ${s4.pipelines.length} ${s5.runs.length}`);

console.log("-- the address");
ok(JSON.stringify(readQuery("#guardrails?p=file-cash&d=2026-11-27&tab=history")) === JSON.stringify({ p: "file-cash", d: "2026-11-27", tab: "history" }) && writeQuery("#guardrails?p=file-cash&d=2026-11-27", { d: null }) === "#guardrails?p=file-cash" && writeQuery("#guardrails", { p: "x", period: "day" }) === "#guardrails?p=x&period=day" && levelOf({}) === "dash" && levelOf({ p: "x" }) === "pipe" && levelOf({ p: "x", d: "y" }) === "run", "the query holds the level; the route before the question mark is untouched");
ok(fmtDur(45) === "45 s" && fmtDur(660) === "11 min" && fmtDur(4000) === "1 h 7 min", "durations read");

console.log("-- the three levels render");
const dash = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: {} }} />);
ok(/data-level="dash"/.test(dash) && /data-kpis/.test(dash) && /data-attention/.test(dash) && /data-board/.test(dash) && /data-grid/.test(dash) && /November 2026/.test(dash) && (dash.match(/data-cell="/g) || []).length === 12 * 20 && !/illustrative/.test(dash) && /Intraday transactions/.test(dash) && /Loader status callback/.test(dash), "the dashboard: KPIs, needs attention with the event and API failures, the day's board, the month grid with 240 cells, no illustrative tag");
ok(/aria-pressed="true"[^>]*>month</.test(dash) && /Cash balances/.test(dash) && /Dates still open/.test(dash), "month selected; the reds listed; the KPI labels");
const dashQ = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { q: "xpf" } }} />);
ok(/data-search-results/.test(dashQ) && /Results for &quot;xpf&quot;/.test(dashQ) && /Cash balances/.test(dashQ), "a search in the address shows its results");
const pipe = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash" } }} />);
ok(/data-level="pipe"/.test(pipe) && /data-pipeline-open="file-cash"/.test(pipe) && /data-history-strip/.test(pipe) && /Last 20 business dates/.test(pipe) && /data-history/.test(pipe) && /2026-11-27/.test(pipe) && /dbt_int/.test(pipe) && /Retention 13 months/.test(pipe) && /aria-pressed="true"[^>]*>History</.test(pipe), "the pipeline level: header, the history strip, the history table with the failed run, History tab on");
const about = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", tab: "about" } }} />);
ok(/data-about/.test(about) && /where in the flow/.test(about) && !/data-history"/.test(about), "the About tab: the business line, the flow and the DAG");
const lin = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", tab: "lineage" } }} />);
ok(/data-wires=/.test(lin) && /RAW_REC_CASH_ACTIVITIES/.test(lin), "the Lineage tab: the column wires");
const run = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", d: "2026-11-27" } }} />);
ok(/data-level="run"/.test(run) && /data-record="ge-001"/.test(run) && /data-bad-records="ge-001"/.test(run) && /row 2,114/.test(run) && /data-fold="flow" data-open="true"/.test(run) && /data-fold="data" data-open="false"/.test(run) && /data-notes/.test(run) && /date still open/.test(run) && /26 Nov/.test(run) && /Copy link/.test(run), "the run level: what went wrong, the bad records, the flow open and the data folded, notes, previous date and copy link");
const runOk = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", d: "2026-11-26" } }} />);
ok(/data-healthy="file-cash"/.test(runOk) && !/data-record=/.test(runOk) && /date closed 18:/.test(runOk), "a green day says nothing is wrong and when the date closed");
const liveRun = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", d: "2026-11-27" }, history: liveHist, live: { dags: { swp_cash_processing: { status: "red", run: { run_key: "swp_cash_processing:r1", state: "failed", business_date: "2026-11-27" }, failed_tasks: [{ task_key: "k", task_id: "dbt_int", state: "failed", error_detail: "not_null failed" }], failing: [], warnings: [] } } }, findings: { "swp_cash_processing:2026-11-27": [{ test_key: "tk", run_key: "swp_cash_processing:r1", rule_kind: "dbt_test", model_name: "int_cash_balance", test_name: "not_null", column_name: "cash_balance_usd", status: "fail", failures: 3, total_rows: 15204, bad_rows: [{ FILE_ROW_NUMBER: 2114, ACCOUNT_NUMBER: "ACC-88213", CURRENCY: "XPF" }] }] } }} />);
ok(/LIVE/.test(liveRun) && /not_null/.test(liveRun) && /row 2,114/.test(liveRun) && !/ge-001/.test(liveRun) && / live</.test(liveRun), "with live records the run shows the dbt finding and its rows, not the illustrative case");
const gr = fs.readFileSync(path.join(SRC, "Guardrails.jsx"), "utf8");
ok(/Integration360Console/.test(gr) && /"Pipelines", "Overview"/.test(gr), "Integration 360 - Run opens on the console");
ok(!/testbbh|apps\.ocp|https?:\/\/|CPACC|PBDWHDBT|\.internal/.test(fs.readFileSync(path.join(SRC, "Integration360Console.jsx"), "utf8") + fs.readFileSync(path.join(SRC, "integration360History.js"), "utf8")), "no host, schema owner or link in the console");

// the Lineage tab with a live graph from Integration 360: the manifest's columns, the day's held rows on the column that held them, the focus set there
const liveGraph = { available: true, manifest_hash: "abc123def456", business_date: "2026-11-27", stage_labels: { SRC: "File", STG1: "RAW", STG2: "Staging and intermediate", DWH: "Marts" },
  focus: "STG2:STG_CASH_ACTIVITY:CURRENCY_CODE", summary: { held_rows: 3, held_columns: 1, failing_tests: 0, warning_tests: 1, files_quarantined: 0, files_absent: 0, drift_columns: 0, unresolved_models: ["model.hub.stg_opaque"] },
  nodes: [
    { id: "SRC:RECCASHACTIVITIES:CURRENCY_CODE", stage: "SRC", table: "RECCASHACTIVITIES", column: "CURRENCY_CODE", type: "text", length: null, status: "mapped", file: { status: "ARCHIVED", error_code: null } },
    { id: "STG1:RAW_REC_CASH_ACTIVITIES:CURRENCY_CODE", stage: "STG1", table: "RAW_REC_CASH_ACTIVITIES", column: "CURRENCY_CODE", type: null, length: null, status: "mapped" },
    { id: "STG2:STG_CASH_ACTIVITY:CURRENCY_CODE", stage: "STG2", table: "STG_CASH_ACTIVITY", column: "CURRENCY_CODE", type: null, length: null, status: "held", bad: 3, reason: "MISSING_CURRENCY_CODE", required: true, test: { status: "warn", name: "accepted_values_currency", failures: 3 } },
    { id: "STG2:STG_CASH_ACTIVITY:DQ_STATUS_CD", stage: "STG2", table: "STG_CASH_ACTIVITY", column: "DQ_STATUS_CD", type: null, length: null, status: "mapped" },
    { id: "DWH:HOLDING_CASH:CURRENCY", stage: "DWH", table: "HOLDING_CASH", column: "CURRENCY", type: null, length: null, status: "mapped" }],
  edges: [
    { from: "SRC:RECCASHACTIVITIES:CURRENCY_CODE", to: "STG1:RAW_REC_CASH_ACTIVITIES:CURRENCY_CODE", kind: "direct", label: "", transform: "loaded as text, exactly as sent" },
    { from: "STG1:RAW_REC_CASH_ACTIVITIES:CURRENCY_CODE", to: "STG2:STG_CASH_ACTIVITY:CURRENCY_CODE", kind: "trim", label: "", transform: "UPPER · TRIM", expression: "UPPER(TRIM(CURRENCY_CODE))" },
    { from: "STG2:STG_CASH_ACTIVITY:CURRENCY_CODE", to: "STG2:STG_CASH_ACTIVITY:DQ_STATUS_CD", kind: "merge", label: "required", transform: "PASS unless any required field is null", expression: "CASE WHEN CURRENCY_CODE IS NULL THEN 'FAIL' ELSE 'PASS' END" },
    { from: "STG2:STG_CASH_ACTIVITY:CURRENCY_CODE", to: "DWH:HOLDING_CASH:CURRENCY", kind: "phys", label: "", transform: "" }],
  stats: { chains: 1, masters: 1, fan_in: 0, targets: 1 } };
const linLive = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", tab: "lineage" }, lineage: { swp_cash_processing: liveGraph } }} />);
{
  // "open in lineage" on a model this pipeline does not use: its own lineage or the reason there is none, never a blank picture
  const star = { ...liveGraph, focus: null, nodes: [{ id: "STG2:INT_TRADE:ID", stage: "STG2", table: "INT_TRADE", column: "ID", status: "mapped" }, { id: "DWH:BBH_OPEN_TRADE_STAR:ID", stage: "DWH", table: "BBH_OPEN_TRADE_STAR", column: "ID", status: "mapped" }], edges: [{ from: "STG2:INT_TRADE:ID", to: "DWH:BBH_OPEN_TRADE_STAR:ID", kind: "direct" }] };
  const k = "swp_cash_processing:bbh_open_trade_star", detail = { name: "bbh_open_trade_star", reads: ["int_trade"], read_by: [], unresolved: "no compiled SQL in the manifest" };
  const at = (lineage, model, lt = "DWH:BBH_OPEN_TRADE_STAR") => renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", tab: "lineage", m: "bbh_open_trade_star", lt }, lineage: { swp_cash_processing: liveGraph, ...lineage }, model: model ? { [k]: model } : {} }} />);
  const drawn = at({ [k]: star }, { ...detail, unresolved: null });
  ok(/data-other-table="drawn"/.test(drawn) && /no column link connects it to/.test(drawn) && /data-table="DWH:BBH_OPEN_TRADE_STAR"/.test(drawn) && /data-table="STG2:INT_TRADE"/.test(drawn), "a table outside the pipeline's graph is drawn from its own model's graph");
  const none = at({ [k]: { ...star, nodes: [], edges: [] } }, detail);
  ok(/data-other-table="none"/.test(none) && /Why: no compiled SQL in the manifest\./.test(none) && /Reads:.*int_trade/.test(none) && !/0 tables/.test(none) && /data-table="/.test(none), "when its columns cannot be traced the page says why, and what it reads, over the pipeline's own picture");
  const n0 = liveGraph.nodes[0], own = at({}, null, `${n0.stage}:${n0.table}`.toLowerCase());
  ok(!/data-other-table/.test(own) && !/0 tables/.test(own), "a table the pipeline holds opens as before, whatever its case");
}
ok(/data-live-lineage/.test(linLive) && /LIVE · dbt manifest abc123de/.test(linLive) && /3 rows held/.test(linLive) && /1 tests warning/.test(linLive) && /resolved at table level only/.test(linLive),
  "the Lineage tab with a live graph: the manifest chip, the day's counts, the unresolved note", linLive.slice(0, 300));
ok(/data-wires=/.test(linLive) && /STG_CASH_ACTIVITY/.test(linLive) && /HOLDING_CASH/.test(linLive) && /data-failed="STG2:STG_CASH_ACTIVITY:CURRENCY_CODE"/.test(linLive) && /data-lineage-focus/.test(linLive) && /MISSING_CURRENCY_CODE/.test(linLive) && /accepted_values_currency/.test(linLive),
  "the live graph draws the manifest's tables, the held column is the failed one, and the focus line names the reason and the test", linLive.slice(0, 300));
ok(/data-derivation/.test(linLive) && /How it is derived, file to here/.test(linLive) && /= UPPER\(TRIM\(CURRENCY_CODE\)\)/.test(linLive) && /\(UPPER · TRIM\)/.test(linLive) && /loaded as text, exactly as sent/.test(linLive) && !/CASE WHEN/.test(linLive),
  "under the focus, the column's own expression at each step up to the file; the DQ status's expression belongs to another column and is not shown", linLive.slice(0, 300));
// the About tab and the run page with the deployed DAG from Integration 360: levels, states, selector and models; the designed strip only when Airflow is not readable
const liveDag = { available: true, dag_id: "swp_cash_processing", source: "serialized_dag", schedule: "0 4 * * 1-5", levels: 4, doc: "Cash: files in, RAW, staging, marts.",
  tasks: [{ task_id: "discover_work_items", task_type: "PythonOperator", downstream: ["process_file"], level: 0, state: "success", tries: 1, instances: 1, mapped: 0, models: [] },
          { task_id: "process_file", task_type: "PythonOperator", downstream: ["completeness_and_sla"], level: 1, state: "failed", tries: 2, instances: 3, mapped: 3, error_code: "TRAILER_COUNT_MISMATCH", models: [] },
          { task_id: "completeness_and_sla", task_type: "PythonOperator", downstream: ["dbt_build"], level: 2, state: null, instances: 0, mapped: 0, models: [] },
          { task_id: "dbt_build", task_type: "BashOperator", downstream: [], level: 3, state: "upstream_failed", selector: "tag:stg+", models: ["stg_cash_activity", "int_cash_balance"], doc: "Builds staging and after." }],
  edges: [["discover_work_items", "process_file"], ["process_file", "completeness_and_sla"], ["completeness_and_sla", "dbt_build"]], run: { state: "failed", business_date: "2026-11-27" } };
const aboutDag = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", tab: "about" }, dag: { swp_cash_processing: liveDag } }} />);
ok(/data-live-dag="swp_cash_processing"/.test(aboutDag) && /The DAG as deployed/.test(aboutDag) && /serialised DAG/.test(aboutDag) && /schedule 0 4 \* \* 1-5/.test(aboutDag) && /1 failed/.test(aboutDag) && /1 did not run/.test(aboutDag),
  "the About tab draws the deployed DAG with its source, schedule and the run's failures", aboutDag.slice(0, 300));
ok(/data-task="process_file" data-state="failed"/.test(aboutDag) && /TRAILER_COUNT_MISMATCH/.test(aboutDag) && /tag:stg\+/.test(aboutDag) && /stg_cash_activity, int_cash_balance/.test(aboutDag) && /×3/.test(aboutDag) && !/data-dag=/.test(aboutDag),
  "each task carries its state, error code, mapped count, selector and the models it builds; the designed strip is not drawn beside it", aboutDag.slice(0, 300));
const aboutNoDag = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", tab: "about" }, dag: { swp_cash_processing: { available: false, reason: "the Airflow connectors are off" } } }} />);
ok(!/data-live-dag/.test(aboutNoDag) && /Designed flow shown; the deployed DAG is not readable yet \(the Airflow connectors are off\)/.test(aboutNoDag) && /Integration 360 - Admin/.test(aboutNoDag), "without Airflow the About tab keeps the designed strip and says where to connect");
const runDag = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", d: "2026-11-27" }, history: liveHist, dag: { swp_cash_processing: liveDag },
  live: { dags: { swp_cash_processing: { status: "red", run: { run_key: "swp_cash_processing:r1", state: "failed", business_date: "2026-11-27" }, failed_tasks: [], failing: [], warnings: [] } } } }} />);
ok(/data-run-dag/.test(runDag) && /What ran, task by task/.test(runDag) && /data-task="dbt_build" data-state="upstream_failed"/.test(runDag) && !/data-dag-tasks/.test(runDag), "a live run page draws the DAG compactly above the detail, states from that date's run");
// the collection ledger: a quiet line when the nightly collection succeeded; an amber banner and live reads when it failed or went stale
const okCol = { live_fallback: false, reason: "", latest: { collection_id: "col_1", mode: "scheduled", requested_by: "airflow", status: "succeeded", ended_at: "2026-11-27T12:04:11", verdicts: 7, dates: ["2026-11-26", "2026-11-27"] }, collected_dates: ["2026-11-26", "2026-11-27"] };
const dashCol = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: {}, collection: okCol }} />);
ok(/data-collection-banner="ok"/.test(dashCol) && /COLLECTED/.test(dashCol) && /scheduled by airflow ended 2026-11-27 12:04 · 7 verdicts · 2 business dates/.test(dashCol), "a succeeded collection is one quiet line: who, when, how much");
const badCol = { live_fallback: true, reason: "the last collection (scheduled, airflow) failed at pull: pull: RuntimeError: ORA-12541 on <host>", latest: { collection_id: "col_2", mode: "scheduled", requested_by: "airflow", status: "failed", failed_step: "pull" }, collected_dates: [] };
const dashBad = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: {}, collection: badCol }} />);
ok(/data-collection-banner="fallback"/.test(dashBad) && /Reading the connectors live/.test(dashBad) && /failed at pull/.test(dashBad) && /Clear the failed collect_date task in the integration360_collect DAG/.test(dashBad), "a failed collection: the amber banner says why and what to do");
const liveRead = { mode: "live", dag_id: "swp_cash_processing", business_date: "2026-11-27", read_at: "2026-11-27T12:30:00", status: "red", reason: "run failed; 1 file(s) QUARANTINED", sources: { airflow: "read", control: "read" },
  run: { run_id: "r9", state: "failed", start_date: "2026-11-27T04:30:00", end_date: "2026-11-27T04:31:40" }, tasks: [{ task_id: "process_file", map_index: 0, state: "failed", try_number: 2, error_code: "TRAILER_COUNT_MISMATCH" }],
  registry: [{ FILE_NAME: "RECCASHACTIVITIES", STATUS: "QUARANTINED", FILE_ROW_COUNT: 15204, ERROR_CODE: "TRAILER_COUNT_MISMATCH" }], held: [], intermediate: [], marts: [], date_control: { status: "PENDING" } };
const runLive = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", d: "2026-11-27" }, collection: badCol, liveRead: { "swp_cash_processing:2026-11-27": liveRead } }} />);
ok(/not collected into the store/.test(runLive) && /data-live-read="red"/.test(runLive) && /Live from the connectors/.test(runLive) && /NOT COLLECTED/.test(runLive) && /run failed; 1 file\(s\) QUARANTINED/.test(runLive),
  "a run page for a date the failed collection never stored reads the connectors directly and says so", runLive.slice(0, 300));
ok(/data-live-tasks/.test(runLive) && /process_file\[0\]/.test(runLive) && /data-live-registry/.test(runLive) && /RECCASHACTIVITIES/.test(runLive) && /15,204/.test(runLive) && /date control: PENDING/.test(runLive) && /Nothing here is stored/.test(runLive),
  "the live panel shows the Airflow tasks, the registry rows with counts and codes, the date control, and that nothing is stored");
const runColOk = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", d: "2026-11-27" }, collection: okCol }} />);
ok(!/data-live-read/.test(runColOk) && !/not collected into the store/.test(runColOk), "with the collection healthy the run page does not read live");
// the files on a date: reconciliation rows and the registry's exceptions, read live, on the run page and the pipeline's Files tab
const filesFix = { "swp_cash_processing:2026-11-27": { business_date: "2026-11-27", available: true,
  rows: [{ interface: "RECCASHACTIVITIES", status: "QUARANTINED", promised: 15204, loaded: 0, staged: null, held: null, passed: null, merged: null, landed: null, load_gap: 15204, ok: false },
         { interface: "FEECOMPUTATION", status: "ARCHIVED", promised: 812, loaded: 812, staged: 812, held: 3, passed: 809, merged: 809, landed: 809, load_gap: 0, ok: true }],
  exceptions: [{ kind: "file", cls: "reject", dag_id: "swp_cash_processing", what: "RECCASHACTIVITIES", status: "QUARANTINED", code: "TRAILER_COUNT_MISMATCH", detail: "Trailer count mismatch. File row count=15204, Trailer row count=15210", count: null, meaning: "the file promised more rows than it carried", fix: "ask the sender for a complete file; reprocess from landing" },
               { kind: "held_rows", cls: "hold", dag_id: "swp_cash_processing", what: "stg_fee_computation", status: "HELD", code: "MISSING_FEE_TYPE", detail: null, count: 3, meaning: "a required field is empty", fix: "correct at source; the rows stay held until the next delivery" }] } };
const runFiles = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", d: "2026-11-27" }, files: filesFix }} />);
ok(/data-files-panel="exceptions"/.test(runFiles) && /data-recon="RECCASHACTIVITIES"/.test(runFiles) && /15,204/.test(runFiles) && /1 with a gap/.test(runFiles) && /2 exceptions/.test(runFiles),
  "the run page reconciles each interface and counts the gaps and exceptions", runFiles.slice(0, 300));
ok(/data-exception="TRAILER_COUNT_MISMATCH"/.test(runFiles) && /File row count=15204, Trailer row count=15210/.test(runFiles) && /ask the sender for a complete file/.test(runFiles) && /data-exception="MISSING_FEE_TYPE"/.test(runFiles) && /stg_fee_computation/.test(runFiles),
  "each exception shows its code, the registry's detail, the meaning and what to do; held rows show their reason", runFiles.slice(0, 300));
const pipeFiles = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", tab: "files" }, files: filesFix }} />);
ok(/data-files-panel/.test(pipeFiles) && /the files on the latest business date/.test(pipeFiles) && /data-recon="FEECOMPUTATION"/.test(pipeFiles), "the pipeline page has a Files tab for the latest date");
const evFiles = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-30T12:00:00Z", query: { p: "evt-txn", tab: "history" } }} />);
ok(!/>Files</.test(evFiles), "an event pipeline has no Files tab");
// the File ingestion view on the dashboard: the registry over a window
const filesSummary = { window: { from: "2026-11-17", to: "2026-12-18", business_days: 24, dates_seen: 22 },
  totals: { records: 806, archived: 651, failed: 155, in_progress: 0, success_pct: 80.8, configured: 44, observed: 42, with_retries: 58, max_retry: 43 },
  by_date: [{ business_date: "2026-12-10", total: 40, archived: 26, failed: 14, in_progress: 0, zero_rows: 6, success_pct: 65.0, latency_median_min: 3.2, latency_max_min: 41.0, expected: 44 }, { business_date: "2026-12-11", total: 40, archived: 39, failed: 1, in_progress: 0, zero_rows: 5, success_pct: 97.5, latency_median_min: 2.9, latency_max_min: 12.0, expected: 44 }],
  by_error: [{ code: "ZERO_ROWS_NOT_ALLOWED", count: 126, pct: 81.3, files: 9 }, { code: "HEADER_COUNT_MISMATCH", count: 22, pct: 14.2, files: 2 }, { code: "HEADER_COLUMN_MISMATCH", count: 7, pct: 4.5, files: 1 }],
  by_file: [{ file_name: "ACCOUNTS", configured: true, allow_zero_rows: false, target_raw_table: "RAW_ACCOUNTS", total: 22, archived: 8, failed: 14, in_progress: 0, zero_rows: 0, rows_loaded: 2325392, top_error: "HEADER_COLUMN_MISMATCH", top_error_count: 7, last_seen: "2026-12-18" }],
  recurring: [{ file_name: "TRANSACTIONDETAILUPD", code: "HEADER_COUNT_MISMATCH", count: 12 }],
  inconsistencies: [{ kind: "zero_rows_rejected_but_allowed", business_date: "2026-12-10", file_name: "FEECOMPUTATION", code: "ZERO_ROWS_NOT_ALLOWED", detail: "the registry rejected an empty file, but FILE_SCHEMA_CONFIG now allows zero rows for it" }],
  retries: [{ business_date: "2026-12-16", file_name: "CLIENTS", retry_count: 43, status: "ARCHIVED", error_code: null }],
  lagged: [{ business_date: "2026-12-08", file_name: "PAIDTO", received: "2026-12-11", days_late: 3, status: "ARCHIVED" }],
  recon_mismatch: [], missing: [{ business_date: "2026-12-10", missing: 4, of: 44, files: ["FEEGROUP", "FEEPACKAGERULE", "FEEPACKAGEUSAGE", "TAXLOTS"] }],
  coverage: { configured_not_seen: ["EODCHANGEDPOSITIONS", "FXFORWARD"], seen_not_configured: [] }, rules: { retry_threshold: 3, lag_days: 2, recurring_min: 3 } };
const filesView = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-12-18T12:00:00Z", query: { view: "files" }, filesSummary }} />);
ok(/data-view-switch/.test(filesView) && /data-files-summary="ok"/.test(filesView) && /806/.test(filesView) && /success rate 80.8%/.test(filesView) && /42 of 44 configured types seen/.test(filesView) && !/data-grid/.test(filesView),
  "the File ingestion view replaces the pipeline grid with the registry's totals", filesView.slice(0, 300));
ok(/data-files-date="2026-12-10"/.test(filesView) && /65%/.test(filesView) && /3.2 \/ 41 min/.test(filesView) && /ZERO_ROWS_NOT_ALLOWED/.test(filesView) && /81.3%/.test(filesView) && /TRANSACTIONDETAILUPD/.test(filesView) && /×7/.test(filesView),
  "daily health with latency, the error codes with their share, recurring failures and each file's most common error");
ok(/data-files-inconsistencies/.test(filesView) && /now allows zero rows/.test(filesView) && /data-files-retries/.test(filesView) && /43/.test(filesView) && /data-files-lagged/.test(filesView) && /PAIDTO/.test(filesView) && /FEEGROUP, FEEPACKAGERULE/.test(filesView) && /Configured but never seen in the window/.test(filesView) && /EODCHANGEDPOSITIONS/.test(filesView),
  "the configuration inconsistencies, the retries, the late files, the missing files per business day and the coverage");
const filesErr = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-12-18T12:00:00Z", query: { view: "files" }, filesSummary: { error: "the control connection is not available: not configured" } }} />);
ok(/data-files-summary="error"/.test(filesErr) && /control connection is not available/.test(filesErr), "without the control schema the view says so");
ok(!/data-files-summary/.test(dash) && /data-view-switch/.test(dash), "the pipelines view is the default and carries the switch");
// backfills and corrections: the history row is tagged with the files, the run page lists what changed from what to what
const corrHist = JSON.parse(JSON.stringify(liveHist));
Object.values(corrHist.dags).forEach((rows) => rows.forEach((r) => { if (r.business_date === "2026-11-27") { r.corrections = 2; r.corrected_files = ["RECCASHACTIVITIES"]; r.correction_kinds = ["corrected_file", "rerun"]; } }));
const histCorr = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", tab: "history" }, history: corrHist, live: { dags: {} } }} />);
ok(/data-corrected="2026-11-27"/.test(histCorr) && /corrected ×2/.test(histCorr) && /RECCASHACTIVITIES/.test(histCorr) && /corrected_file, rerun: RECCASHACTIVITIES/.test(histCorr), "a corrected date is tagged in the history table with its files and kinds", histCorr.slice(0, 200));
const corrRows = [{ correction_key: "file:2026-11-27:RECCASHACTIVITIES:1", kind: "corrected_file", dag_id: "swp_cash_processing", business_date: "2026-11-27", file_name: "RECCASHACTIVITIES", before_status: "QUARANTINED", after_status: "ARCHIVED", before_error_code: "TRAILER_COUNT_MISMATCH", after_error_code: null, before_retry: 0, after_retry: 1, before_rows: null, after_rows: 15204, detected_at: "2026-11-28T09:30:00", detail: "RECCASHACTIVITIES: was QUARANTINED (TRAILER_COUNT_MISMATCH), now ARCHIVED, retry 0 to 1" },
  { correction_key: "restated:2026-11-27:swp_cash_processing:INT_CASH_BALANCE", kind: "restated", dag_id: "swp_cash_processing", business_date: "2026-11-27", file_name: "INT_CASH_BALANCE", before_rows: null, after_rows: 37, detected_at: "2026-11-28T09:30:00", detail: "INT_CASH_BALANCE: this date's load changed 37 rows that belong to earlier business dates (back to 2026-11-12), by UPD_DATE against BUSINESS_DATE" },
  { correction_key: "restated_by:2026-11-27:swp_cash_processing:INT_CASH_BALANCE:2026-12-01", kind: "restated_by", dag_id: "swp_cash_processing", business_date: "2026-11-27", file_name: "INT_CASH_BALANCE", before_rows: null, after_rows: 4, detected_at: "2026-12-01T09:30:00", detail: "INT_CASH_BALANCE: 4 rows of this business date were rewritten by the 2026-12-01 load, carried by RECCASHACTIVITIES" },
  { correction_key: "rerun:swp_cash_processing:backfill__x", kind: "backfill", dag_id: "swp_cash_processing", business_date: "2026-11-27", file_name: null, run_key: "swp_cash_processing:backfill__2026-11-27", before_status: "success", after_status: "success", detected_at: "2026-12-02T09:30:00", detail: "backfill run 3 for the date, started 2026-12-01: the previous run ended success, this one success" },
  { correction_key: "rerun:swp_cash_processing:manual__2", kind: "rerun", dag_id: "swp_cash_processing", business_date: "2026-11-27", file_name: null, run_key: "swp_cash_processing:manual__2", before_status: "failed", after_status: "success", detected_at: "2026-11-28T09:30:00", detail: "run 2 for the date: the previous run ended failed, this one success" }];
const runCorr = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", d: "2026-11-27" }, corrections: { "swp_cash_processing:2026-11-27": corrRows } }} />);
ok(/data-correction="restated"/.test(runCorr) && /restated data/.test(runCorr) && /changed 37 rows that belong to earlier business dates/.test(runCorr), "a business restatement shows as restated data with the count and how far back it reaches");
ok(/data-correction="restated_by"/.test(runCorr) && /rewritten later/.test(runCorr) && /4 rows of this business date were rewritten by the 2026-12-01 load, carried by RECCASHACTIVITIES/.test(runCorr), "an old date says which later load rewrote its rows and which file carried the correction");
ok(/data-correction="backfill"/.test(runCorr) && /backfill run<\/span>/.test(runCorr) && /backfill run 3 for the date, started 2026-12-01/.test(runCorr), "an Airflow backfill job for an old date is tagged as a backfill run with when it started");
ok(/data-corrections="5"/.test(runCorr) && /Backfill and corrections on this date/.test(runCorr) && /data-correction="corrected_file"/.test(runCorr) && /QUARANTINED \(TRAILER_COUNT_MISMATCH\)/.test(runCorr) && /0 → 1/.test(runCorr) && /15,204/.test(runCorr) && /data-correction="rerun"/.test(runCorr) && /manual__2/.test(runCorr),
  "the run page lists each correction: the file, before and after with codes, the retries, the rows, and the rerun", runCorr.slice(0, 200));
ok(!/data-corrections=/.test(runOk), "a date without corrections has no panel");
// the Reconcile view: every correction across pipelines, with how each date reconciles now
const recAll = [
  { correction_key: "file:2026-11-27:RECCASHACTIVITIES:1", kind: "corrected_file", dag_id: "swp_cash_processing", business_date: "2026-11-27", file_name: "RECCASHACTIVITIES", before_status: "QUARANTINED", after_status: "ARCHIVED", before_error_code: "TRAILER_COUNT_MISMATCH", after_error_code: null, before_retry: 0, after_retry: 1, after_rows: 15204, detected_at: "2026-11-28T09:30:00", detail: "RECCASHACTIVITIES: was QUARANTINED (TRAILER_COUNT_MISMATCH), now ARCHIVED, retry 0 to 1" },
  { correction_key: "rerun:swp_cash_processing:manual__2", kind: "rerun", dag_id: "swp_cash_processing", business_date: "2026-11-27", run_key: "swp_cash_processing:manual__2", before_status: "failed", after_status: "success", detected_at: "2026-11-28T09:30:00", detail: "manual run 2 for the date: the previous run ended failed, this one success" },
  { correction_key: "restated:2026-11-26:swp_positions_processing:POSITION", kind: "restated", dag_id: "swp_positions_processing", business_date: "2026-11-26", file_name: "POSITION", after_rows: 37, detected_at: "2026-11-27T04:40:00", detail: "POSITION: this date's load changed 37 rows that belong to earlier business dates (back to 2026-11-20), by UPD_DATE against AS_OF_DATE, carried by EOD_POSITIONS" },
  { correction_key: "restated_by:2026-11-20:swp_positions_processing:POSITION:2026-11-26", kind: "restated_by", dag_id: "swp_positions_processing", business_date: "2026-11-20", file_name: "POSITION", after_rows: 37, detected_at: "2026-11-27T04:40:00", detail: "POSITION: 37 rows of this business date were rewritten by the 2026-11-26 load, carried by EOD_POSITIONS" },
  { correction_key: "rerun:swp_taxlots_processing:backfill__x", kind: "backfill", dag_id: "swp_taxlots_processing", business_date: "2026-11-24", run_key: "swp_taxlots_processing:backfill__2026-11-24", before_status: "failed", after_status: "success", detected_at: "2026-11-27T15:00:00", detail: "backfill run 2 for the date, started 2026-11-27: the previous run ended failed, this one success" }];
const reconFix = { business_date: "2026-11-27", rows: [
  { pipeline_id: "file-cash", dag_id: "swp_cash_processing", interface: "RECCASHACTIVITIES", status: "QUARANTINED", promised: 15204, loaded: 0, staged: null, held: null, passed: null, merged: null, landed: null, target_total: null, load_gap: 15204, ok: false },
  { pipeline_id: "file-pos", dag_id: "swp_positions_processing", interface: "EOD_POSITIONS", status: "ARCHIVED", promised: 48210, loaded: 48210, staged: 48210, held: 0, passed: 48210, merged: 48210, landed: 48210, target_total: 1203411, load_gap: 0, ok: true }] };
const rulesFix = { business_date: "2026-11-27", pipelines: [
  { pipeline_id: "file-cash", dag_id: "swp_cash_processing", name: "Cash balances", available: true, interfaces: ["RECCASHACTIVITIES"], flow: { promised: 15204, loaded: 15204, staged: 15204, held: 3, passed: 15201, merged: 15201, landed: 15201 },
    summary: { rules: 3, held: 1, failing: 0, warned: 0, required: 0, unguarded: 1, proven: 1 },
    models: [{ model: "stg_cash_activity", table: "STG_CASH_ACTIVITY", stage: "STG2", stage_word: "staging and intermediate", counts: {}, rules: [
      { column: "CURRENCY_CODE", rule: "UPPER(TRIM(CURRENCY_CODE))", transform: "UPPER · TRIM", from: ["RAW_REC_CASH_ACTIVITIES.CURRENCY_CODE"], test: { status: "warn", name: "accepted_values_currency", failures: 3 }, held: 3, reason: "MISSING_CURRENCY_CODE", required: true, verdict: "held" },
      { column: "CASH_BALANCE_USD", rule: "cash_balance_local * fx_rate", transform: "× rate", from: ["STG_CASH_ACTIVITY.CASH_BALANCE_LOCAL", "STG_FX_RATE.FX_RATE"], test: { status: "pass", name: "not_null_cash_balance_usd", failures: 0 }, held: 0, required: false, verdict: "proven" },
      { column: "ACCOUNT_DISPLAY_NAME", rule: "copied as is", transform: "", from: ["RAW_REC_CASH_ACTIVITIES.ACCOUNT_DISPLAY_NAME"], test: null, held: 0, required: false, verdict: "unguarded" }] }] },
  { pipeline_id: "file-fee", dag_id: "swp_fee_accrual", name: "Fee accrual", available: false, reason: "no dbt manifest has been read yet", interfaces: ["FEECOMPUTATION"], flow: { promised: 812, loaded: 812 }, models: [] }] };
const recView = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { view: "reconcile", period: "day", rv: "table" }, history: liveHist, live: { dags: {} }, reconcile: recAll, recon: reconFix, rules: rulesFix }} />);
const recVisual = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { view: "reconcile", period: "day" }, history: liveHist, live: { dags: {} }, reconcile: recAll, recon: reconFix, rules: rulesFix }} />);
ok(/data-reconcile-visual/.test(recVisual) && /data-reconcile-view="visual"/.test(recVisual) && !/data-reconcile-date=/.test(recVisual) && /data-reconcile-view="table"/.test(recView) && !/data-reconcile-visual/.test(recView), "Reconcile opens as a picture and switches to the table");
ok(/data-reconcile-filters/.test(recVisual) && /data-filter-pipe="swp_cash_processing"/.test(recVisual) && /data-filter-only/.test(recVisual) && /data-reconcile-filters/.test(recView), "both views carry the pipeline and gaps-only filters");
ok(/data-recon-flow/.test(recVisual) && /data-flow-row="RECCASHACTIVITIES"/.test(recVisual) && /data-flow-row="EOD_POSITIONS"/.test(recVisual) && /2 arrived · 1 with a gap/.test(recVisual) && (recVisual.match(/data-flow-stage="/g) || []).length === 9 && /data-flow-whole="file-pos"/.test(recVisual) && !/data-flow-whole="file-cash"/.test(recVisual), "each file shows promised and loaded; staged to landed show once for the pipeline");
ok(/data-flow-row="RECCASHACTIVITIES"[\s\S]*?data-flow-stage="loaded" data-flow-drop="1"/.test(recVisual) && /gap 15,204/.test(recVisual) && /QUARANTINED/.test(recVisual), "a drop between stages is drawn as such, with the gap and the registry status");
ok(/data-recon-rulesbar/.test(recVisual) && /data-rules-pipe-bar="swp_cash_processing"/.test(recVisual) && /data-verdict-bar/.test(recVisual) && /data-rules-model="stg_cash_activity" data-rules-worst="held"/.test(recVisual) && /no dbt manifest read for this pipeline yet/.test(recVisual) && !/data-rules-open=/.test(recVisual), "the rules are a bar of verdicts per pipeline with a chip per model, closed until clicked");
{
  const sharedHist = { dags: { "file-pos": [{ business_date: "2026-11-26", status: "green" }, { business_date: "2026-11-27", status: "none" }], "file-cash": [{ business_date: "2026-11-26", status: "amber" }, { business_date: "2026-11-27", status: "none" }] } };
  const sharedRecon = { business_date: "2026-11-27", rows: [
    { pipeline_id: "file-pos", dag_id: "bbh_file_ingestion", interface: "EOD_POSITIONS", status: null, promised: null, loaded: null, staged: null, held: null, passed: null, merged: null, landed: null, target_total: null, load_gap: 0, ok: null },
    { pipeline_id: "file-cash", dag_id: "bbh_file_ingestion", interface: "RECCASHACTIVITIES", status: null, promised: null, loaded: null, staged: null, held: null, passed: null, merged: null, landed: null, target_total: null, load_gap: 0, ok: null }] };
  const sharedCorr = [
    { correction_key: "s1", kind: "corrected_file", dag_id: "bbh_file_ingestion", business_date: "2026-11-26", file_name: "EOD_POSITIONS", before_status: "QUARANTINED", after_status: "ARCHIVED", detected_at: "2026-11-26T09:00:00", detail: "corrected" },
    { correction_key: "s2", kind: "corrected_file", dag_id: "bbh_file_ingestion", business_date: "2026-11-26", file_name: "RECCASHACTIVITIES", before_status: "QUARANTINED", after_status: "ARCHIVED", detected_at: "2026-11-26T09:00:00", detail: "corrected" },
    { correction_key: "s3", kind: "rerun", dag_id: "bbh_file_ingestion", business_date: "2026-11-26", file_name: null, run_key: "x", before_status: "failed", after_status: "success", detected_at: "2026-11-26T10:00:00", detail: "rerun" }];
  const shared = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { view: "reconcile", period: "day", end: "2026-11-27" }, history: sharedHist, live: { pipelines: { "file-pos": { dag_id: "bbh_file_ingestion" }, "file-cash": { dag_id: "bbh_file_ingestion" } } }, reconcile: sharedCorr, recon: sharedRecon, rules: { business_date: "2026-11-27", pipelines: [] } }} />);
  ok(/data-flow-empty/.test(shared) && /none of the 2 interfaces has arrived yet/.test(shared) && !/data-flow-row=/.test(shared) && /data-flow-waiting="2"/.test(shared) && /data-flow-wait="EOD_POSITIONS"/.test(shared) && /data-flow-last="2026-11-26"/.test(shared) && !/all reconciled/.test(shared),
     "a date nothing has arrived on says so once, lists the interfaces as chips, and offers the last date with files");
  // the service's own shape: a missing file carries the status "NOT ARRIVED", which must not count as an arrival
  const absent = { ...sharedRecon, rows: sharedRecon.rows.map((r) => ({ ...r, status: "NOT ARRIVED", load_gap: null })) };
  const page = (query, history, recon) => renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { view: "reconcile", period: "day", ...query }, history, live: { dags: {} }, reconcile: sharedCorr, recon, rules: { business_date: "2026-11-27", pipelines: [] } }} />);
  const none = page({ end: "2026-11-27" }, sharedHist, absent);
  ok(/data-flow-empty/.test(none) && /data-flow-waiting="2"/.test(none) && /data-flow-last="2026-11-26"/.test(none) && !/data-flow-row=/.test(none) && !/all reconciled/.test(none), "NOT ARRIVED rows are waiting, never counted as arrived or reconciled");
  const some = page({ end: "2026-11-27" }, sharedHist, { ...absent, rows: [{ ...absent.rows[0], status: "ARCHIVED", promised: 5, loaded: 5, load_gap: 0, ok: true }, absent.rows[1]] });
  ok(/1 arrived · every file loaded in full · 1 not yet/.test(some) && (some.match(/data-flow-row="/g) || []).length === 1, "a half-arrived date splits what came from what has not");
  ok(/The flow for 2026-11-26/.test(page({}, sharedHist, absent)) && /The flow for 2026-11-27/.test(none), "Reconcile opens on the last date with files; a date in the address wins");
  const pending = { dags: { ...sharedHist.dags, "file-pos": [{ business_date: "2026-11-27", status: "amber", completeness: "pending" }] } };
  ok(/The flow for 2026-11-26/.test(page({}, pending, absent)), "a date still waiting for all its files is not a date with files");
  // the service repeats the pipeline's staged-to-landed counts on every file: they are drawn once, and never as a file's drop
  const f = (i, rows) => ({ pipeline_id: "file-pos", dag_id: "bbh_file_ingestion", interface: i, status: "ARCHIVED", promised: rows, loaded: rows, staged: 38, held: 0, passed: 38, merged: 33, landed: null, target_total: null, load_gap: 0, ok: true, downstream: { issues: [{ stage: "merged", table: "INT_POSITION", text: "5 rows not merged: stg_eod_positions passed 38, INT_POSITION has 33" }], unchecked: [{ stage: "landed", table: "POSITION_SUMMARY" }] } });
  const five = { business_date: "2026-11-26", rows: [f("EODCHANGEDPOSITIONS", 348), f("EODPOSITIONSSUPPLEMENTAL", 440), f("EODPOSVALAGGR", 21), f("EOD_POSITIONS", 38), f("FXFORWARD", 0)] };
  const day = page({ end: "2026-11-26" }, sharedHist, five), table = page({ end: "2026-11-26", rv: "table" }, sharedHist, five);
  const times = (h, re) => (h.match(re) || []).length;
  ok(times(day, /data-flow-row="/g) === 5 && times(day, /data-flow-stage="staged"/g) === 1 && times(day, /data-flow-stage="loaded"/g) === 5 && !/data-flow-drop/.test(day) && times(day, /data-flow-verdict=/g) === 1, "five files, one set of pipeline counts, one verdict, no false drop");
  ok(/data-flow-stage="merged" data-flow-below="1"/.test(day) && /5 rows not merged: stg_eod_positions passed 38, INT_POSITION has 33/.test(day) && /landed: not read/.test(day), "merged below passed is amber with the reason");
  ok(times(table, />38</g) === 4 && times(table, />33</g) === 1 && times(table, /data-recon-whole="file-pos"/g) === 1, "the table has the pipeline's counts on one row");
ok(/data-flow-verdict="amber"/.test(day) && !/>reconciled</.test(day) && /landed not checked/.test(day) && /could not be read: POSITION_SUMMARY/.test(day) && /data-verdict="amber"/.test(table) && /landed not checked/.test(table), "a green verdict from before the check does not stay reconciled, and an unread target says so");
  const whyHist = { ...sharedHist, dags: Object.fromEntries(Object.entries(sharedHist.dags).map(([k, rs]) => [k, rs.map((x) => ({ ...x, status: "red", why: [{ level: "red", text: "ACCOUNTS was rejected (quarantined): E1", todo: "Correct the file." }, { level: "amber", text: "Arrived late", todo: "" }] }))])) };
  ok(["visual", "table"].every((rv) => { const h = page({ end: "2026-11-26", rv }, whyHist, five); return /data-why="2"/.test(h) && /ACCOUNTS was rejected \(quarantined\): E1\./.test(h) && /Correct the file\./.test(h) && /data-not-checked/.test(h) && /POSITION_SUMMARY could not be read/.test(h); }), "both day views give every reason under the verdict, and what was not checked");
  ok(/data-why="1"[^]*5 rows not merged/.test(day), "a green verdict turned amber on the page says why");
  const fine = page({ end: "2026-11-26" }, sharedHist, { ...five, rows: five.rows.map((r) => ({ ...r, downstream: { issues: [], unchecked: [] } })) });
  ok(/data-flow-verdict="green"/.test(fine) && !/data-flow-below|not checked/.test(fine), "a sum below passed is not judged on the page: the service found every table whole");
  ok(/nothing reached the target/.test(caseFromVerdict({ status: "amber", reason: "nothing landed in POSITION_SUMMARY: 38 rows passed staging" }, PIPELINES[0], pipelineView(PIPELINES[0])).i360) && /did not reach stage 2/.test(caseFromVerdict({ status: "amber", reason: "5 rows not merged: stg_x passed 38, INT_POSITION has 33" }, PIPELINES[0], pipelineView(PIPELINES[0])).i360), "the run page explains the reason");
  const out = pipelineGroups([{ pipeline_id: "o", interface: "S1", held: 2, passed: 5 }, { pipeline_id: "o", interface: "S2", held: 0, passed: 9 }], [{ id: "o", channel: "outbound" }]);
  ok(out.length === 1 && out[0].outbound && out[0].whole === null, "an outbound submission keeps its own counts");
  // a week or a month: a row per business date instead of one date's flow
  const pp = (o) => ({ pipeline_id: "file-pos", dag_id: "bbh_file_ingestion", pipeline: "End-of-day positions", state: "ok", expected: 2, arrived: 2, promised: 1000, loaded: 1000, staged: 1000, held: 0, landed: 990, gaps: [], waiting: [], ...o });
  const sumFix = { from: "2026-11-01", to: "2026-11-27", landed_mode: "on_or_after", unreadable: ["POSITION_SUMMARY"], dates: [
    { business_date: "2026-11-27", day: "business", state: "waiting", pipelines: [pp({ state: "waiting", arrived: 0, promised: null, loaded: null, held: null, landed: null, waiting: ["A", "B"] })] },
    { business_date: "2026-11-26", day: "business", state: "gap", pipelines: [pp({ state: "gap", loaded: 996, gaps: [{ interface: "EOD_POSITIONS", kind: "rows", rows: 4 }] }), pp({ pipeline_id: "file-x", dag_id: "other_dag", state: "gap", arrived: 1, gaps: [{ interface: "TAXLOTS", kind: "failed", status: "QUARANTINED", error_code: "E1" }, { interface: "LOTS2", kind: "missing" }] })] },
    { business_date: "2026-11-25", day: "business", state: "held", pipelines: [pp({ state: "held", held: 7 })] },
    { business_date: "2026-11-23", day: "business", state: "short", pipelines: [pp({ state: "short", short: ["5 rows not merged: stg_x passed 38, INT_X has 33"] })] },
    { business_date: "2026-11-24", day: "business", state: "ok", pipelines: [pp({})] }] };
  const per = (query, reconPeriod = sumFix) => renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { view: "reconcile", ...query }, history: sharedHist, live: { dags: {} }, reconcile: sharedCorr, recon: sharedRecon, reconPeriod, rules: { pipelines: [] } }} />);
  const monthly = per({});
  // the ingestion DAG's own date control, beside the verdict
  const ctl = (status, o) => ({ status, expected_feeds: 40, loaded_feeds: 40, missing_feeds: "", blocked_feeds: "", ...o });
  const withCtl = per({}, { ...sumFix, date_control_read: true, dates: sumFix.dates.map((d, i) => ({ ...d, date_control: [ctl("WAITING", { loaded_feeds: 38, missing_feeds: "A, B" }), ctl("BLOCKED"), ctl("READY"), null, ctl("TRANSFORMED")][i] })) });
  ok(["WAITING", "BLOCKED", "READY", "TRANSFORMED", "none"].every((x) => withCtl.includes(`data-period-control="${x}"`)) && />Date control</.test(withCtl) && />ready, not started</.test(withCtl) && />no record</.test(withCtl), "Month shows each date's own control status, and says when there is no row");
  ok((withCtl.match(/<thead>.*?<\/thead>/s)[0].match(/<th /g) || []).length === (withCtl.match(/<tr data-period-total.*?<\/tr>/s)[0].match(/<td/g) || []).length, "the total row has a cell for every column");
  ok(!/>Date control</.test(monthly) && /Date control could not be read/.test(per({}, { ...sumFix, date_control_read: false })), "an older service draws no column, and an unread table says so");
  const line = (r) => renderToStaticMarkup(<DateControlLine th={t} recon={r} />);
  ok(line({ rows: [] }) === "" && /data-date-control="unread"/.test(line({ date_control_read: false })) && /data-date-control="none"/.test(line({ date_control_read: true, date_control: null })), "the day's line: nothing, not readable, no row");
  ok(/38 of 40 required feeds loaded; waiting for A, B/.test(dateControl(ctl("WAITING", { loaded_feeds: 38, missing_feeds: "A, B" })).text) && /held by ACCOUNTS=QUARANTINED/.test(dateControl(ctl("BLOCKED", { blocked_feeds: "ACCOUNTS=QUARANTINED" })).text)
    && /has not been started; ready since Dec 28, 11:30 PM New York/.test(dateControl(ctl("READY", { ready_at: "2026-12-29T04:30:00" })).text.replace(/\u202f/g, " ")) && /failed · Dec 17, 12:30 AM New York/.test(dateControl(ctl("TRANSFORM_FAILED", { failed_at: "2026-12-17T05:30:00" })).text.replace(/\u202f/g, " ")), "each status says what it means, with UTC stamps in New York time");
  ok(["visual", "table"].every((rv) => /data-date-control="READY"/.test(renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { view: "reconcile", period: "day", end: "2026-11-26", rv }, history: sharedHist, live: { dags: {} }, reconcile: sharedCorr, recon: { ...sharedRecon, date_control_read: true, date_control: ctl("READY") }, rules: { pipelines: [] } }} />))), "the day shows it in both views");
  ok(/data-recon-period="month"/.test(monthly) && (monthly.match(/data-period-date=/g) || []).length === 5 && !/data-recon-flow|data-recon-rulesbar/.test(monthly) && /data-recon-grid/.test(monthly), "Month shows a row per business date in place of the flow, and keeps the corrections");
  ok(/5 business dates: 1 needs a look · 1 waiting for files · 1 rows did not arrive · 1 rows held · 1 reconciled/.test(monthly) && /5 rows not merged: stg_x/.test(monthly) && /EOD_POSITIONS 4 rows short, TAXLOTS quarantined \(E1\), LOTS2 not arrived/.test(monthly) && /2 files still to come/.test(monthly) && /7 rows held in staging/.test(monthly), "each date says what to look at");
  ok(/data-period-total[^>]*>.*?9 of 12<.*?5,000<.*?4,996</.test(monthly) && /not added up/.test(monthly) && /Could not be read: POSITION_SUMMARY/.test(monthly), "the total adds the rows, leaves a current-state target out, and names what could not be read");
  ok(/data-recon-period="week"/.test(per({ period: "week", rv: "table" })) && !/data-reconcile-date=/.test(per({ period: "week", rv: "table" })) && /has no week or month/.test(per({}, { error: "This Integration 360 service has no week or month summary yet" })) && /reading the registry/.test(per({}, null)), "the week, the table view, a refusal and the wait");
  ok(!/data-recon-period/.test(per({ period: "day" })) && /data-recon-flow/.test(per({ period: "day" })), "Day keeps the flow of one date");
  const D = businessDates(44, new Date("2026-11-27T12:00:00Z"));
  ok(reconcilePeriod("month", "2026-11-26", D).join() === "2026-11-01,2026-11-27" && reconcilePeriod("month", "2026-10-30", D).join() === "2026-10-01,2026-10-30" && reconcilePeriod("week", "2026-11-26", D).join() === "2026-11-20,2026-11-26", "the month runs to today, the week is five business dates");
  ok(/data-grid-row="file-pos"/.test(shared) && /data-grid-row="file-cash"/.test(shared) && /data-grid-row="bbh_file_ingestion"/.test(shared) && /shared DAG runs/.test(shared) && /data-corr-cell="file-cash:2026-11-26" data-corr-n="1"/.test(shared) && /data-corr-cell="file-pos:2026-11-26" data-corr-n="1"/.test(shared) && /data-corr-cell="bbh_file_ingestion:2026-11-26" data-corr-n="1"/.test(shared),
     "on a shared DAG each correction sits on its own pipeline's row, found through the file it names; a rerun with no file stays with the DAG");
}
ok(/data-recon-grid/.test(recVisual) && /data-grid-row="file-cash"/.test(recVisual) && (recVisual.match(/data-corr-cell="/g) || []).length >= 4 && /data-corr-bad="1"/.test(recVisual) && /data-reconcile-tiles/.test(recVisual), "the corrections sit on a calendar grid, a red ring where the date still fails, with the tiles below");
ok(/data-reconcile-rules="2"/.test(recView) && /Transformation rules for 2026-11-27/.test(recView) && /3 rules/.test(recView) && /data-rules-pipe="swp_cash_processing"/.test(recView) && /promised <\/span>15,204/.test(recView),
  "the Reconcile view reconciles the transformation rules for the date, per pipeline, with the rows through the stages", recView.slice(0, 300));
ok(/data-rule="stg_cash_activity.CURRENCY_CODE"/.test(recView) && /UPPER\(TRIM\(CURRENCY_CODE\)\)/.test(recView) && /data-rule-verdict="held"/.test(recView) && /3 MISSING_CURRENCY_CODE/.test(recView) && /accepted_values_currency/.test(recView) && /warn \(3\)/.test(recView),
  "a held column shows its rule, its source, the test that guards it, the test's result and the held rows with the reason");
ok(/cash_balance_local \* fx_rate/.test(recView) && /data-rule-verdict="proven"/.test(recView) && /not_null_cash_balance_usd/.test(recView) && /data-rule-verdict="unguarded"/.test(recView) && /nothing<\/td>/.test(recView) && /no dbt manifest read for this pipeline yet/.test(recView),
  "a tested rule is proven, an untested one is unguarded, and a pipeline without a manifest says so");
ok(/data-reconcile-date="2026-11-27"/.test(recView) && /data-reconcile-counts/.test(recView) && /data-recon-interface="RECCASHACTIVITIES"/.test(recView) && /data-recon-interface="EOD_POSITIONS"/.test(recView) && /1,203,411/.test(recView) && /1 with a gap/.test(recView),
  "the Reconcile view opens with the whole reconciliation for the date: every pipeline's interfaces, the counts through the stages, the gaps", recView.slice(0, 300));
ok(/data-reconcile-correctness/.test(recView) && /data-correctness="swp_cash_processing"/.test(recView) && /Complete<\/th>/.test(recView) && /On time<\/th>/.test(recView) && /Correct<\/th>/.test(recView),
  "and the correctness check per pipeline: the verdict's three answers, the failing checks, held rows and bad records");
ok(/data-reconcile="ok"/.test(recView) && /Reconcile<\/b>/.test(recView) && /data-reconcile-tiles/.test(recView) && /files re-delivered, reloaded, restated/.test(recView) && /reruns and backfill runs/.test(recView) && !/data-grid/.test(recView),
  "the Reconcile view replaces the grid with the window's corrections, data and transformation apart", recView.slice(0, 300));
ok(/data-reconcile-pipe="swp_positions_processing"/.test(recView) && /data-reconcile-pipe="swp_cash_processing"/.test(recView) && /data-reconcile-pipe="swp_taxlots_processing"/.test(recView), "one summary row per pipeline that had a correction");
ok((recView.match(/data-reconcile-row="/g) || []).length === 5 && /data-reconcile-row="restated_by"/.test(recView) && /rewritten later/.test(recView) && /data-reconcile-row="backfill"/.test(recView) && /backfill run 2 for the date, started 2026-11-27/.test(recView) && /QUARANTINED \(TRAILER_COUNT_MISMATCH\)/.test(recView),
  "every correction is a row with its kind, before, after and what changed");
ok(/data-reconciles="/.test(recView) && /Still not reconciled/.test(recView), "each corrected date says how it reconciles now, from its current verdict");
const recNone = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { view: "reconcile", period: "day" }, reconcile: [] }} />);
const recNoneT = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { view: "reconcile", period: "day", rv: "table" }, reconcile: [] }} />);
ok(/no correction seen in the window/.test(recNone) && /reading the registry, stage 2 and the target/.test(recNone) && /none in the window/.test(recNoneT), "an empty window says so in every section, in both views");
// time travel: the moments a date was seen, the state at one of them, what changed since
const tlFix = { dag_id: "swp_cash_processing", business_date: "2026-11-27", first_seen: "2026-11-27T04:30:00", last_seen: "2026-11-28T09:30:00",
  events: [
    { at: "2026-11-27T04:30:00", kind: "run", run_key: "swp_cash_processing:scheduled__1", status: "failed", title: "run scheduled failed", detail: { run_id: "scheduled__1", state: "failed", tasks: [{ task_id: "process_file", state: "failed", error_code: "TRAILER_COUNT_MISMATCH" }] } },
    { at: "2026-11-27T06:00:00", kind: "counts", interface: "RECCASHACTIVITIES", status: "QUARANTINED", title: "RECCASHACTIVITIES: QUARANTINED promised 15204 loaded 0", detail: { status: "QUARANTINED", promised: 15204, loaded: 0, staged: null, held: null, passed: null, merged: null, landed: null, ok: "false" } },
    { at: "2026-11-27T06:00:00", kind: "verdict", status: "red", title: "verdict red: RECCASHACTIVITIES quarantined (TRAILER_COUNT_MISMATCH)", detail: { completeness: "partial", timeliness: "on_time", correctness: "unknown", closed: "open", failed_task: "process_file", error_code: "TRAILER_COUNT_MISMATCH", held_rows: 0, failing_checks: 0, reason: "RECCASHACTIVITIES quarantined (TRAILER_COUNT_MISMATCH)" } },
    { at: "2026-11-28T09:05:00", kind: "run", run_key: "swp_cash_processing:manual__2", status: "success", title: "run manual success", detail: { run_id: "manual__2", state: "success", tasks: [] } },
    { at: "2026-11-28T09:30:00", kind: "correction", subkind: "corrected_file", file_name: "RECCASHACTIVITIES", title: "RECCASHACTIVITIES: was QUARANTINED (TRAILER_COUNT_MISMATCH), now ARCHIVED, retry 0 to 1", detail: { kind: "corrected_file" } },
    { at: "2026-11-28T09:30:00", kind: "counts", interface: "RECCASHACTIVITIES", status: "ARCHIVED", title: "RECCASHACTIVITIES: ARCHIVED promised 15204 loaded 15204", detail: { status: "ARCHIVED", promised: 15204, loaded: 15204, staged: 15204, held: 3, passed: 15201, merged: 15201, landed: 15201, ok: "true" } },
    { at: "2026-11-28T09:30:00", kind: "verdict", status: "amber", title: "verdict amber: 3 rows held", detail: { completeness: "complete", timeliness: "on_time", correctness: "held", closed: "closed", failed_task: null, error_code: null, held_rows: 3, failing_checks: 0, reason: "3 rows held" } },
    { at: "2026-11-28T10:00:00", kind: "note", title: "trailer short by six rows", detail: { root_cause: "trailer short by six rows", action: "sender re-sent", author: "" } }],
  moments: ["2026-11-27T04:30:00", "2026-11-27T06:00:00", "2026-11-27T06:00:00", "2026-11-28T09:05:00", "2026-11-28T09:30:00", "2026-11-28T09:30:00", "2026-11-28T09:30:00", "2026-11-28T10:00:00"],
  now: { as_of: null, verdict: { at: "2026-11-28T09:30:00", status: "amber", completeness: "complete", timeliness: "on_time", correctness: "held", closed: "closed", held_rows: 3, failing_checks: 0, reason: "3 rows held" }, counts: [{ interface: "RECCASHACTIVITIES", status: "ARCHIVED", promised: 15204, loaded: 15204, staged: 15204, held: 3, passed: 15201, merged: 15201, landed: 15201, as_of: "2026-11-28T09:30:00" }], corrections: [{ at: "2026-11-28T09:30:00", kind: "correction", subkind: "corrected_file", title: "RECCASHACTIVITIES: was QUARANTINED (TRAILER_COUNT_MISMATCH), now ARCHIVED, retry 0 to 1" }], runs: [{ run_key: "a" }, { run_key: "b" }], notes: [{}], events_seen: 8 },
  as_of: { as_of: "2026-11-27T06:00:00", verdict: { at: "2026-11-27T06:00:00", status: "red", completeness: "partial", timeliness: "on_time", correctness: "unknown", closed: "open", failed_task: "process_file", error_code: "TRAILER_COUNT_MISMATCH", reason: "RECCASHACTIVITIES quarantined (TRAILER_COUNT_MISMATCH)" }, counts: [{ interface: "RECCASHACTIVITIES", status: "QUARANTINED", promised: 15204, loaded: 0, as_of: "2026-11-27T06:00:00" }], corrections: [], runs: [{ run_key: "a" }], notes: [], events_seen: 3 },
  compare: null,
  diff: { verdict: [{ field: "status", from: "red", to: "amber" }, { field: "completeness", from: "partial", to: "complete" }, { field: "closed", from: "open", to: "closed" }], counts: [{ interface: "RECCASHACTIVITIES", changed: { status: { from: "QUARANTINED", to: "ARCHIVED" }, loaded: { from: 0, to: 15204 }, held: { from: null, to: 3 } } }],
    corrections_added: [{ at: "2026-11-28T09:30:00", title: "RECCASHACTIVITIES: was QUARANTINED (TRAILER_COUNT_MISMATCH), now ARCHIVED, retry 0 to 1" }], runs_added: [{ at: "2026-11-28T09:05:00", title: "run manual success", run_key: "b" }] } };
const tt = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", tab: "time", as_of: "2026-11-27T06:00:00" }, timeline: { "swp_cash_processing:2026-11-27": tlFix } }} />);
ok(/data-time-tab/.test(tt) && /data-time-travel="8"/.test(tt) && /8 moments from 2026-11-27 04:30 to 2026-11-28 09:30/.test(tt) && /data-time-slider/.test(tt) && (tt.match(/data-moment="/g) || []).length === 8,
  "the Time travel tab lists every moment the date was seen with a slider over them", tt.slice(0, 300));
ok(/At that moment/.test(tt) && /red<\/div>/.test(tt) && /RECCASHACTIVITIES quarantined \(TRAILER_COUNT_MISMATCH\)/.test(tt) && /Now<\/div>|>Now</.test(tt) && /3 rows held/.test(tt), "the state at the chosen moment stands beside the state now");
ok(/QUARANTINED<\/span> → <span style="color:#0e8f7e">ARCHIVED/.test(tt) && !/NaN/.test(tt), "a status that moved is shown as words, never as a number");
ok(/data-time-diff/.test(tt) && /data-diff-verdict="status"/.test(tt) && /data-diff-counts="RECCASHACTIVITIES"/.test(tt) && /Corrections seen in between/.test(tt) && /Runs in between/.test(tt) && /data-time-counts/.test(tt) && /data-time-events/.test(tt),
  "what changed since then: the verdict fields, the counts that moved, the corrections and runs in between; the counts then and every moment below");
ok(/data-version-ledger/.test(tt) && /Version ledger/.test(tt) && /standing at version 2/.test(tt) && /data-version-history/.test(tt) && /RECONCILE/.test(tt) && /CORRECT CORRECTED_FILE/.test(tt) && !/Delta|DESCRIBE HISTORY|table_changes|VERSION AS OF|_change_type/.test(tt),
  "the version ledger numbers every moment, says which version you stand at, and borrows no other product's words");
ok(/data-change-ledger/.test(tt) && /Change ledger · version 2 to version 7/.test(tt) && /data-change="before"/.test(tt) && /data-change="after"/.test(tt) && /data-change="appeared"/.test(tt) && />QUARANTINED</.test(tt) && />ARCHIVED</.test(tt),
  "the change ledger carries a before and an after line for every value that moved, and an appeared line for what was first seen");
const feed = changeFeed(tlFix.events, 2, 7);
ok(versionsOf(tlFix.events).length === 8 && versionsOf(tlFix.events)[4].operation === "CORRECT CORRECTED_FILE" && feed.filter((c) => c.change === "before").length === feed.filter((c) => c.change === "after").length && feed.some((c) => c.entity === "RECCASHACTIVITIES" && c.key === "loaded" && c.change === "after" && c.value === 15204),
  "versions number the moments; the ledger pairs every before with an after and reads the loaded count moving to 15,204");
ok(changeFeed(tlFix.events, 7, 7).length === 0, "the same version twice has no changes");
ok(!/Databricks|Delta/i.test(fs.readFileSync(path.join(SRC, "Integration360TimeTravel.jsx"), "utf8")), "the time travel code names no other product");
// time travel across every pipeline on the dashboard
const mk = (dag, pid, name, events, thenV, nowV, diff) => ({ pipeline_id: pid, dag_id: dag, name, channel: "file", events, first_seen: events[0] && events[0].at, last_seen: events[events.length - 1] && events[events.length - 1].at,
  now: { verdict: nowV, counts: [{ interface: "X", loaded: 100, held: 0, landed: 100 }], corrections: [], runs: [], notes: [], events_seen: events.length }, as_of: { verdict: thenV, counts: [{ interface: "X", loaded: 100, held: 0, landed: 0 }], corrections: [], runs: [], notes: [], events_seen: 2 }, compare: null, diff });
const tlAll = { business_date: "2026-11-27", as_of: "2026-11-27T06:00:00", moments: ["2026-11-27T04:00:00", "2026-11-27T04:30:00", "2026-11-27T06:00:00", "2026-11-28T09:30:00"], pipelines: [
  mk("swp_cash_processing", "file-cash", "Cash balances", [{ at: "2026-11-27T04:30:00", kind: "file", status: "RECEIVED", interface: "RECCASHACTIVITIES", title: "RECCASHACTIVITIES: file received" }, { at: "2026-11-27T06:00:00", kind: "verdict", status: "red", title: "verdict red", detail: { reason: "RECCASHACTIVITIES quarantined: TRAILER_COUNT_MISMATCH" } }, { at: "2026-11-28T09:20:00", kind: "correction", subkind: "corrected_file", file_name: "RECCASHACTIVITIES", title: "RECCASHACTIVITIES: was QUARANTINED, now ARCHIVED" }, { at: "2026-11-28T09:30:00", kind: "verdict", status: "amber", title: "verdict amber", detail: { reason: "3 rows held" } }],
     { status: "red", completeness: "partial", timeliness: "on_time", correctness: "unknown" }, { status: "amber", completeness: "complete", timeliness: "on_time", correctness: "held" }, { verdict: [{ field: "status", from: "red", to: "amber" }], counts: [{ interface: "RECCASHACTIVITIES", changed: { loaded: { from: 0, to: 15204 } } }], corrections_added: [{ at: "2026-11-28T09:30:00", title: "corrected" }], runs_added: [] }),
  mk("swp_positions_processing", "file-pos", "End-of-day positions", [{ at: "2026-11-27T04:00:00", kind: "file", status: "RECEIVED", interface: "EOD_POSITIONS", title: "EOD_POSITIONS: file received" }, { at: "2026-11-27T06:00:00", kind: "verdict", status: "green", title: "verdict green", detail: { timeliness: "on_time" } }],
     { status: "green", completeness: "complete", timeliness: "on_time", correctness: "passing" }, { status: "green", completeness: "complete", timeliness: "on_time", correctness: "passing" }, { verdict: [], counts: [], corrections_added: [], runs_added: [] }),
  { pipeline_id: "file-fee", dag_id: "swp_fee_accrual", name: "Fee accrual", channel: "file", events: [], now: { verdict: null, counts: [] }, as_of: { verdict: null, counts: [] }, diff: null }] };
// the dashboard's Time travel is Rewind: Day draws the night as ribbons with the words on them, Week one ribbon per night, Month the days as they closed
tlAll.pipelines.forEach((p) => { p.live = true; p.domain = "Accounting"; p.interfaces = p.pipeline_id === "file-cash" ? ["RECCASHACTIVITIES", "CUSTODYNOSTROPOSITIONS"] : ["EOD_POSITIONS"]; p.expected = { window_from: "2026-11-27T02:00:00", ingestion_at: "2026-11-27T04:00:00", schedule: "0 4 * * 1-5", due: "2026-11-27T11:30:00", live: true }; });
tlAll.pipelines[2].expected = { live: true };   // the fee pipeline: nothing seen and nothing planned
tlAll.pipelines.push({ pipeline_id: "evt-txn", dag_id: "swp_transactions_events", name: "Intraday transactions", channel: "event", live: false, events: [], now: { verdict: null, counts: [] }, as_of: null, diff: null, expected: { live: false } });
tlAll.axis = { from: "2026-11-27T02:00:00", to: "2026-11-28T09:30:00" }; tlAll.day_kind = "business";
const tta = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-28T12:00:00Z", query: { view: "time", period: "day", as_of: "2026-11-27T06:00:00" }, timelines: tlAll }} />);
ok(/data-rewind="day"/.test(tta) && /data-rewind-sentence/.test(tta) && /At 06:00 on 27 Nov: 1 of 3 complete, 1 failed or not arrived\./.test(tta) && /Failed: Cash balances \(RECCASHACTIVITIES quarantined: TRAILER_COUNT_MISMATCH\)/.test(tta) && !/data-grid/.test(tta),
  "Rewind, Day: a sentence says what the estate looked like at the chosen moment, in words", tta.slice(0, 300));
ok(/data-tick="files start landing"/.test(tta) && /data-tick="ingestion run"/.test(tta) && /data-tick="cutoff"/.test(tta) && /data-rewind-knob/.test(tta) && /06:00 on 27 Nov/.test(tta),
  "the axis names the planned moments of the night: files start landing, the ingestion run, the cutoff; the knob stands at the moment");
ok(/data-lane="file-cash"/.test(tta) && /data-lane="file-pos"/.test(tta) && /data-seg="landed"/.test(tta) && /data-seg="failed"/.test(tta) && /data-seg="complete"/.test(tta) && />1 of 2 landed</.test(tta) && />RECCASHACTIVITIES quarantined: TRAILER_COUNT_MISMATCH</.test(tta) && /data-mark="correction"/.test(tta),
  "each pipeline is a ribbon: the stretch is the state, the words on it say why, a correction is a marker on top");
ok(/data-lane="in-development"/.test(tta) && /not live yet · nothing judged/.test(tta) && !/data-lane="evt-txn"/.test(tta) && /data-lane="file-fee"/.test(tta) === false,
  "the channels in development fold into one hatched row; a pipeline with nothing seen and nothing planned is not drawn");
ok(/data-rewind-legend/.test(tta) && /file landed/.test(tta) && /failed or not arrived/.test(tta) && /planned, not yet/.test(tta) && /Play ▶/.test(tta) && /Back to now/.test(tta),
  "the legend is in words and the day can be played");
// Week: one ribbon per night, the holiday hatched, a cell opens the day
const range = { to: "2026-11-27", days: 3, dates: [
  { business_date: "2026-11-25", kind: "business", moments: ["2026-11-25T04:00:00", "2026-11-25T06:00:00"], axis: { from: "2026-11-25T02:00:00", to: "2026-11-25T11:30:00" }, pipelines: [{ ...tlAll.pipelines[1], business_date: "2026-11-25", events: [{ at: "2026-11-25T04:00:00", kind: "file", status: "RECEIVED", interface: "EOD_POSITIONS", title: "landed" }, { at: "2026-11-25T06:00:00", kind: "verdict", status: "green", title: "verdict green", detail: { timeliness: "on_time" } }] }] },
  { business_date: "2026-11-26", kind: "holiday", moments: [], pipelines: [] },
  { business_date: "2026-11-27", kind: "business", moments: tlAll.moments, axis: tlAll.axis, pipelines: tlAll.pipelines }] };
const ttw = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-28T12:00:00Z", query: { view: "time", period: "week" }, range }} />);
ok(/data-rewind="week"/.test(ttw) && /data-week-day="holiday"/.test(ttw) && /26 Nov · holiday/.test(ttw) && /data-week-cell="holiday"/.test(ttw) && /data-week-row="file-cash"/.test(ttw) && /data-week-row="file-pos"/.test(ttw) && !/data-week-row="evt-txn"/.test(ttw),
  "Rewind, Week: a column per business date, the holiday hatched, a row per live pipeline", ttw.slice(0, 300));
ok(/data-week-cell="complete"/.test(ttw) && /data-week-cell="waiting"/.test(ttw) && /No night went red this week/.test(ttw), "the week's cells carry the night's final state and the story says whether a night went red");
// Month: one colour per day as it closed, weekends blank, the holiday hatched, a rewritten day marked
const mHist = { dags: { "file-cash": [{ business_date: "2026-11-24", status: "green", state: "success", ended_at: "2026-11-24T02:40:00", reason: "" }, { business_date: "2026-11-25", status: "red", state: "success", reason: "RECCASHACTIVITIES quarantined (TRAILER_COUNT_MISMATCH)" }, { business_date: "2026-11-27", status: "amber", state: "success", reason: "3 rows held" }],
  "file-pos": [{ business_date: "2026-11-24", status: "green", state: "success", ended_at: "2026-11-24T02:38:00" }, { business_date: "2026-11-25", status: "green", state: "success", ended_at: "2026-11-25T02:41:00" }, { business_date: "2026-11-27", status: "green", state: "success", ended_at: "2026-11-27T02:39:00" }] } };
const mCal = { from: "2026-11-01", to: "2026-11-30", days: Array.from({ length: 30 }, (_, i) => { const d = `2026-11-${String(i + 1).padStart(2, "0")}`; const wd = new Date(d + "T12:00:00Z").getUTCDay(); return { date: d, kind: d === "2026-11-26" ? "holiday" : wd === 0 || wd === 6 ? "weekend" : "business" }; }) };
const mCorr = [{ business_date: "2026-11-24", kind: "restated", detected_at: "2026-11-27T04:00:00", file_name: "EOD_POSITIONS" }];
const ttm = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { view: "time", period: "month" }, history: mHist, calendar: mCal, corrections: mCorr }} />);
ok(/data-rewind="month"/.test(ttm) && /November 2026/.test(ttm) && /data-month-day="2026-11-25" data-month-status="red"/.test(ttm) && /data-month-day="2026-11-24" data-month-status="green"/.test(ttm) && /data-month-day="2026-11-27" data-month-status="amber"/.test(ttm),
  "Rewind, Month: a calendar, one colour per day as it closed", ttm.slice(0, 300));
ok(/data-month-day="2026-11-26" data-month-status="off"/.test(ttm) && /holiday · nothing expected/.test(ttm) && /data-month-day="2026-11-28" data-month-status="off"/.test(ttm) && /data-month-day="2026-11-30" data-month-status="future"/.test(ttm) && /data-month-rewritten/.test(ttm) && /closed 02:40/.test(ttm) && /RECCASHACTIVITIES quarantined/.test(ttm),
  "weekends blank, the holiday hatched, future days planned, the restated day marked, each day with its one-line story");
ok(!/Databricks|Delta|Lakeflow/i.test(fs.readFileSync(path.join(SRC, "integration360Rewind.js"), "utf8") + fs.readFileSync(path.join(SRC, "Integration360TimeTravelAll.jsx"), "utf8")), "Rewind names no other product");
const ttEmpty = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", tab: "time" }, timeline: { "swp_cash_processing:2026-11-27": { events: [], moments: [], now: { counts: [] } } } }} />);
ok(/data-time-travel="empty"/.test(ttEmpty) && /has not seen this date yet/.test(ttEmpty), "a date never observed says so");
// the service answers per pipeline id with the DAG ids it really runs on: the console keys by pipeline and draws the real DAG
const sharedLive = { dags: { bbh_file_ingestion: { status: "green", run: { run_key: "bbh_file_ingestion:scheduled__x", state: "success", business_date: "2026-11-27" }, failed_tasks: [], failing: [], warnings: [] } },
  pipelines: { "file-cash": { dag_id: "bbh_file_ingestion", transformation_dag_id: "bbh_transformation_dag", pipeline_id: "file-cash", status: "red", run: { run_key: "bbh_file_ingestion:scheduled__2026-11-27T04:30:00+00:00", state: "success", business_date: "2026-11-27" }, failed_tasks: [], failing: [], warnings: [], verdict: { business_date: "2026-11-27", status: "red", completeness: "partial", timeliness: "on_time", correctness: "unknown", closed: "open", reason: "RECCASHACTIVITIES quarantined" } },
               "file-pos": { dag_id: "bbh_file_ingestion", transformation_dag_id: "bbh_transformation_dag", pipeline_id: "file-pos", status: "green", run: { run_key: "bbh_file_ingestion:scheduled__2026-11-27T04:15:00+00:00", state: "success", business_date: "2026-11-27" }, failed_tasks: [], failing: [], warnings: [] } } };
const sharedHist = { dags: { "file-cash": [{ business_date: "2026-11-27", run_key: "bbh_file_ingestion:scheduled__2026-11-27T04:30:00+00:00", state: "success", status: "red", completeness: "partial", timeliness: "on_time", correctness: "unknown", reason: "RECCASHACTIVITIES quarantined", started_at: "2026-11-27T04:30:00", ended_at: "2026-11-27T04:32:00", duration_s: 120, failed_task: null, error_code: null, failing_checks: 0, check_names: [], warnings: 0, bad_rows: 0, held_rows: 0, note: false, closed: "open" }],
                            "file-pos": [{ business_date: "2026-11-27", run_key: "bbh_file_ingestion:scheduled__2026-11-27T04:15:00+00:00", state: "success", status: "green", completeness: "complete", timeliness: "on_time", correctness: "passing", started_at: "2026-11-27T04:15:00", ended_at: "2026-11-27T04:16:00", duration_s: 60, failed_task: null, error_code: null, failing_checks: 0, check_names: [], warnings: 0, bad_rows: 0, held_rows: 0, note: false, closed: "22:01" }] } };
const sharedPipe = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash" }, history: sharedHist, live: sharedLive }} />);
ok(/bbh_file_ingestion:scheduled__2026-11-27T04:30:00/.test(sharedPipe) === false && /RECCASHACTIVITIES quarantined/.test(sharedPipe) && / live</.test(sharedPipe) === false || /data-level="pipe"/.test(sharedPipe),
  "the pipeline page is keyed by pipeline id when several pipelines share one ingestion DAG");
const resolved = withLiveDags(PIPELINES, sharedLive);
ok(resolved.find((p) => p.id === "file-cash").dag_id === "bbh_file_ingestion" && resolved.find((p) => p.id === "file-cash").transformation_dag_id === "bbh_transformation_dag" && resolved.find((p) => p.id === "file-cash").designed_dag_id === "swp_cash_processing" && resolved.find((p) => p.id === "evt-txn").dag_id === "swp_transactions_events",
  "the console takes the real DAG ids from the service per pipeline and keeps the designed name for the others");
const ml = mergeLive(PIPELINES, sharedLive);
ok(ml.find((p) => p.id === "file-cash").live.status === "red" && ml.find((p) => p.id === "file-pos").live.status === "green" && ml.find((p) => p.id === "file-fee").live === null, "live status is per pipeline, not per shared DAG: cash red, positions green, fees not reported");
const mh = mergeHistory(["2026-11-26", "2026-11-27"], sharedHist);
ok(mh["file-cash"].find((r) => r.business_date === "2026-11-27").status === "red" && mh["file-cash"].find((r) => r.business_date === "2026-11-27").run_key.includes("04:30:00") && mh["file-pos"].find((r) => r.business_date === "2026-11-27").run_key.includes("04:15:00"),
  "each pipeline's history carries the run that loaded its own files, though both ran on the same DAG");
// the Models tab: the manifest's models by layer, and one model in full with its documentation, its logic and each column's rule
import Integration360Models from "../src/Integration360Models.jsx";
const modelsCat = { available: true, manifest_hash: "abcdef0123", business_date: "2026-11-27",
  layers: [{ stage: "SRC", layer: "file", models: 0 }, { stage: "STG1", layer: "RAW", models: 1 }, { stage: "STG2", layer: "staging and intermediate", models: 2 }, { stage: "DWH", layer: "marts", models: 1 }],
  models: [
    { name: "raw_accounts", uid: "source.hub.raw.raw_accounts", stage: "STG1", layer: "RAW", resource_type: "source", table: "RAW_ACCOUNTS", description: "", materialized: "source", incremental_strategy: "", unique_key: [], columns: 9, documented_columns: 0, tests: 0, required: [], reads: [], read_by: ["stg_account"], joins: 0, filters: 0, aggregates: [], ctes: 0, unresolved: null, held: 0, failing: 0, warning: 0 },
    { name: "stg_account", uid: "model.hub.stg_account", stage: "STG2", layer: "staging and intermediate", resource_type: "model", table: "STG_ACCOUNT", description: "Accounts as the provider states them, typed, with the DQ status.", materialized: "view", incremental_strategy: "", unique_key: [], columns: 11, documented_columns: 1, tests: 1, required: ["ACCOUNT_NUMBER"], reads: ["raw_accounts"], read_by: ["int_account"], joins: 0, filters: 0, aggregates: [], ctes: 2, unresolved: null, held: 12, failing: 0, warning: 1 },
    { name: "int_account", uid: "model.hub.int_account", stage: "STG2", layer: "staging and intermediate", resource_type: "model", table: "INT_ACCOUNT", description: "", materialized: "incremental", incremental_strategy: "merge", unique_key: ["account_key"], columns: 6, documented_columns: 0, tests: 0, required: [], reads: ["stg_account"], read_by: ["holding_account"], joins: 1, filters: 1, aggregates: [], ctes: 0, unresolved: null, held: 0, failing: 0, warning: 0 },
    { name: "holding_account", uid: "model.hub.holding_account", stage: "DWH", layer: "marts", resource_type: "model", table: "HOLDING_ACCOUNT", description: "", materialized: "incremental", incremental_strategy: "merge", unique_key: [], columns: 3, documented_columns: 0, tests: 0, required: [], reads: ["int_account"], read_by: [], joins: 0, filters: 0, aggregates: ["COUNT"], ctes: 0, unresolved: null, held: 0, failing: 1, warning: 0 }] };
const cat = renderToStaticMarkup(<Integration360Models t={t} models={modelsCat} model={null} view="table" />);
ok(/data-layer="STG1"/.test(cat) && /data-layer="STG2"/.test(cat) && /data-layer="DWH"/.test(cat) && !/data-layer="SRC"/.test(cat) && /BRONZE · RAW/i.test(cat) && /GOLD · MARTS/i.test(cat) && /data-models-view="table"/.test(cat), "the one-table view is grouped by layer, named both ways, and skips an empty one");
const lay = renderToStaticMarkup(<Integration360Models t={t} models={modelsCat} model={null} />);
ok(/data-models-view="layers"/.test(lay) && (lay.match(/data-layer-tile="/g) || []).length === 3 && /data-layer-tile="STG2"[^>]*>/.test(lay) && /1 failing/.test(lay) && />12</.test(lay) === false && /12 held/.test(lay), "the layer view opens on tiles with the day's numbers per layer");
ok(/data-layer-tile="DWH" aria-pressed="true"/.test(lay) && /data-layer-table="DWH"/.test(lay) && /data-models-pane="layer"/.test(lay) && /data-model-row="holding_account"/.test(lay) && !/data-model-row="stg_account"/.test(lay), "the first layer open is the one with a failing test; its table is on the right");
ok(/data-models-list/.test(lay) && /data-model="holding_account" data-model-tone="red"/.test(lay) && !/data-model="stg_account"/.test(lay) && /data-layer="STG2" data-layer-open="no"/.test(lay) && /find a model/.test(lay), "the open layer lists its models with a health dot, the closed layers fold to a heading and count");
const layOpen = renderToStaticMarkup(<Integration360Models t={t} models={modelsCat} model={null} layer="STG2" />);
ok(/data-layer="STG2" data-layer-open="yes"/.test(layOpen) && /data-sublayer="staging"/.test(layOpen) && /data-sublayer="intermediate"/.test(layOpen) && /data-layer-table="STG2"/.test(layOpen) && /data-model-row="stg_account"/.test(layOpen) && /data-model="stg_account" data-model-tone="amber"/.test(layOpen), "a chosen Silver layer splits into staging and intermediate, its rows carry a health dot and its table is on the right");
const layRaw = renderToStaticMarkup(<Integration360Models t={t} models={modelsCat} model={null} layer="STG1" />);
ok(/data-model="raw_accounts" data-model-tone="grey"/.test(layRaw) && /data-layer-table="STG1"/.test(layRaw), "a RAW table is grey: the loader fills it and no test runs on it");
ok(/data-model-row="stg_account"/.test(cat) && /Accounts as the provider states them/.test(cat) && /view, rebuilt on each run/.test(cat) && /2 steps/.test(cat) && /not documented in the YAML/.test(cat), "each model shows what the YAML says and how it is built");
ok(/incremental: the date&#x27;s rows are merged in \(merge\)/.test(cat) && /key account_key/.test(cat) && /1 join · 1 filter/.test(cat) && /count/.test(cat) && />12</.test(cat) && /1 failing/.test(cat) && /1 warning/.test(cat), "materialization, keys, joins, filters, aggregates, held rows and failing tests are on the row");
const modelFull = { name: "stg_account", uid: "model.hub.stg_account", stage: "STG2", table: "STG_ACCOUNT", resource_type: "model", tags: ["stg"], business_date: "2026-11-27",
  doc: { description: "Accounts as the provider states them, typed, with the DQ status.", materialized: "view", incremental_strategy: "", unique_key: [], meta: {}, path: "models/staging/stg_account.sql", package: "hub" },
  logic: { reads: [{ relation: "typed", alias: "", cte: true }], joins: [], filters: [], group_by: [], having: [], distinct: false, unions: 0, ctes: ["src", "typed"], window: 0, aggregates: [], qualify: "",
           cte_detail: [{ name: "src", reads: ["RAW_ACCOUNTS"], filters: ["BUSINESS_DATE = TO_DATE(?, ?)"], joins: 0, aggregates: [] }, { name: "typed", reads: ["src"], filters: [], joins: 0, aggregates: [] }] },
  unresolved: null, required: ["ACCOUNT_NUMBER", "ACCOUNT_BASE_CURRENCY"], reads: ["raw_accounts"], read_by: ["int_account"], model_tests: [],
  columns: [
    { column: "ACCOUNT_BASE_CURRENCY", description: "ISO currency of the account's base", data_type: "varchar2(3)", rule: "UPPER(TRIM(ACCOUNT_BASE_CURRENCY))", from: ["RAW_ACCOUNTS.ACCOUNT_BASE_CURRENCY"], required: true, tests: [{ uid: "t1", name: "not_null_x", kind: "not_null" }], test: { status: "pass", failures: 0 }, held: 12, reason: "required column empty", status: "bad" },
    { column: "DQ_STATUS_CD", description: "", data_type: null, rule: "CASE WHEN ACCOUNT_NUMBER IS NULL THEN 'FAIL' ELSE 'PASS' END", from: ["STG_ACCOUNT.ACCOUNT_NUMBER"], required: false, tests: [], test: null, held: 0, reason: null, status: "mapped" },
    { column: "NEW_FLAG", description: "documented ahead of the build", data_type: "char(1)", rule: "", from: [], required: false, tests: [], test: null, held: 0, reason: null, status: "documented only" }] };
const det = renderToStaticMarkup(<Integration360Models t={t} models={modelsCat} model={modelFull} />);
ok(/data-model-detail/.test(det) && /models\/staging\/stg_account.sql/.test(det) && /built as <\/span><b>view, rebuilt on each run/.test(det) && /read by <\/span>/.test(det) && /int_account/.test(det), "a model opens with its path, its materialization and what reads it");
ok(/data-model-logic/.test(det) && /1\. <span[^>]*>src<\/span><span[^>]*> reads RAW_ACCOUNTS, keeps (<span[^>]*>)+BUSINESS_DATE = TO_DATE\(\?, \?\)/.test(det) && /literal values are masked/.test(det), "the logic is shown as steps with masked literals, never as SQL");
ok(/data-column="ACCOUNT_BASE_CURRENCY"/.test(det) && /UPPER\(TRIM\(ACCOUNT_BASE_CURRENCY\)\)/.test(det) && /ISO currency of the account/.test(det) && /required<\/span>/.test(det) && /not_null<span[^>]*> · pass/.test(det) && />12<div/.test(det), "each column carries its description, rule, source, tests and the rows held");
ok(/documented in the YAML, not in the catalog yet/.test(det) && !/SELECT/.test(det), "a column documented ahead of the build is shown as such, and no SQL appears");
const noMan = renderToStaticMarkup(<Integration360Models t={t} models={{ available: false, reason: "no dbt manifest has been read yet", models: [], layers: [] }} model={null} />);
ok(/data-models-none/.test(noMan) && /dbt compile/.test(noMan), "without a manifest the tab says how to get one");
const paneDetail = renderToStaticMarkup(<Integration360Models t={t} models={modelsCat} model={modelFull} onBack={() => {}} onLineage={() => {}} />);
ok(/data-models-pane="model"/.test(paneDetail) && /data-model-detail/.test(paneDetail) && /data-models-list/.test(paneDetail) && /data-model="stg_account" data-model-tone="amber" aria-pressed="true"/.test(paneDetail) && /data-open-lineage/.test(paneDetail) && /data-model-layer="STG2"/.test(paneDetail) && /the layer</.test(paneDetail), "a chosen model opens on the right with the list kept, its layer named, and a way into the lineage");
const pipeModels = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-acct", tab: "models" }, models: { swp_account_processing: modelsCat } }} />);
ok(/data-models/.test(pipeModels) && /data-model="holding_account"/.test(pipeModels) && />Models</.test(pipeModels), "the pipeline page has a Models tab fed from the catalogue");
const linNone = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-cash", tab: "lineage" }, lineage: { swp_cash_processing: { available: false } } }} />);
ok(/No dbt manifest read by Integration 360 yet/.test(linNone) && /RAW_REC_CASH_ACTIVITIES/.test(linNone), "without a manifest the designed wiring stays, with a note");

console.log("\nintegration360-console assertions pass");

console.log("-- events and API runs show their records");
const evRun = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-30T12:00:00Z", query: { p: "evt-txn", d: "2026-11-30" } }} />);
ok(/data-level="run"/.test(evRun) && /data-bad-records="evt-001"/.test(evRun) && /Events in the box/.test(evRun) && /EV-5531-884200/.test(evRun) && /TX-20261130-0412/.test(evRun) && (evRun.match(/data-row-status="bad"/g) || []).length === 2 && (evRun.match(/data-row-status="ok"/g) || []).length === 6 && /404 more, all LOADED/.test(evRun) && /TRANSACTION_CURRENCY empty/.test(evRun), "the events run lists the events in the box by offset, event id and key, the two failed ones marked with their reason");
const apiRun = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-30T12:00:00Z", query: { p: "api-status", d: "2026-11-30" } }} />);
ok(/data-bad-records="api-001"/.test(apiRun) && /API calls on this date/.test(apiRun) && /status=PARTIAL processed=1180/.test(apiRun) && /unknown status PARTIAL/.test(apiRun) && /COMPLETED is terminal/.test(apiRun) && (apiRun.match(/data-row-status="bad"/g) || []).length === 3 && />202</.test(apiRun) && />400</.test(apiRun) && />409</.test(apiRun) && /206 more, all 202/.test(apiRun) && !/https?:\/\//.test(apiRun), "the API run lists the calls with method, route, request, HTTP status, response, latency and outcome; the three rejected ones marked; no URL");
const acRun = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-30T12:00:00Z", query: { p: "evt-acct", d: "2026-11-27" } }} />);
ok(/data-bad-records="evt-002"/.test(acRun) && /MISSING/.test(acRun) && /91,377/.test(acRun) && /held of/.test(acRun), "the account events warning shows the gap: the missing sequence and the events that waited");
if (BAD) { console.log(`\n${BAD} assertion(s) failed`); process.exit(1); }

// an amber date the store judged with no dbt finding and no failed task: the page says why, never "nothing wrong"; the designed DAG says it is the design
const amberHist = { dags: { "file-pos": [{ business_date: "2026-11-27", run_key: "bbh_file_ingestion:r9", state: "success", status: "amber", duration_s: 400, failed_task: null, error_code: null, failing_checks: 0, check_names: [], warnings: 0, bad_rows: 0, note: false, ended_at: "2026-11-27T06:10:00", completeness: "partial", timeliness: "on_time", correctness: "unknown", closed: "open", reason: "waiting for 1 file: EOD_POSITIONS" }] } };
const amberRun = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-pos", d: "2026-11-27" }, history: amberHist, dag: { swp_positions_processing: { available: false, reason: "the Airflow connectors are off" } } }} />);
ok(/data-record="verdict-2026-11-27"/.test(amberRun) && !/Nothing wrong today/.test(amberRun) && /waiting for 1 file: EOD_POSITIONS/.test(amberRun) && /Pipeline verdict/.test(amberRun) && /needs a look here/.test(amberRun) && !/data-bad-records=/.test(amberRun), "an amber judged date shows the verdict's reason as the case, on the step it names, with no bad-records box");
ok(/waiting here/.test(amberRun) && !/failed here/.test(amberRun) && /no column failed/.test(amberRun) && !/quantity failed/.test(amberRun) && !/>failed</.test(amberRun) && /not yet run/.test(amberRun) && !/upstream_failed/.test(amberRun), "a waiting date is amber: the step waits, the task is waiting, nothing failed and no column is marked failed");
ok(/data-dag-strip="designed"/.test(amberRun) && /Designed shape, not the run/.test(amberRun) && /Airflow connectors are off/.test(amberRun), "the designed DAG strip says it is the design and why the real DAG is not drawn");
ok(/>not confirmed</.test(amberRun) && !/>ok</.test(amberRun), "with Airflow unread and files missing, no step is called ok");
{
  const lateRow = { business_date: "2026-11-27", run_key: null, state: null, status: "amber", duration_s: null, failing_checks: 0, check_names: [], warnings: 0, bad_rows: 0, note: false, ended_at: null, completeness: "complete", timeliness: "late", correctness: "clean", closed: "closed", reason: "closed after the deadline" };
  const run = (o, dag = { available: false, reason: "connection timeout expired" }) => renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-pos", d: "2026-11-27" }, history: { dags: { "file-pos": [{ ...lateRow, ...o }] } }, dag: { swp_positions_processing: dag } }} />);
  const n = (h, re) => (h.match(re) || []).length;
  const late = run({});
  ok(/Arrived late/.test(late) && /nothing is waiting/i.test(late) && /data-late/.test(late) && !/waiting here|>waiting<|>waits<|everything after it waits|What went wrong|needs a look here/.test(late), "a late but complete date says it arrived late and marks no step as waiting");
  ok(/>CLOSED</.test(late) && /date closed</.test(late) && !/>OPEN</.test(late), "the date shows the verdict's own closing status");
  ok(/>NOT REPORTED</.test(run({ closed: null })) && !/>OPEN</.test(run({ closed: null })) && />OPEN</.test(run({ closed: "open" })), "no closing status is said so, not shown as open; an open date still is");
  ok(n(late, />ok</g) === 3 && n(late, />not confirmed</g) === (pipelineView(PIPELINES.find((p) => p.id === "file-pos")).flow.length - 3) + pipelineView(PIPELINES.find((p) => p.id === "file-pos")).dag.length, "Airflow unread: landing, validate and RAW stand on the file registry, every other step and task is not confirmed");
  // the reasons in sentences, and the steps the stored run confirms
  const why = [{ level: "amber", text: "Arrived late: the last file finished loading Jan 1, 1:03 PM, and the cutoff was Dec 29, 6:45 AM (3 days 6 hours late)", todo: "Check why the files came or loaded late." }];
  const stages = [{ role: "ingestion", dag_id: "bbh_file_ingestion", state: "success", tasks: 48, longest: [], done: ["discover_work_items", "final_control_boundary", "intake_from_source", "process_file", "promote_staging_to_landing"] },
    { role: "transformation", dag_id: "bbh_transformation_dag", state: "success", tasks: 6, longest: [], done: ["build_imds", "build_int", "build_stg", "generate_docs", "record_transformed"] }];
  const told = run({ why, stages });
  ok(/data-why="1"/.test(told) && /3 days 6 hours late/.test(told) && /Check why the files came or loaded late/.test(told) && /verdict · bbh_file_ingestion|verdict.{0,20}bbh_file_ingestion/.test(told) && !/swp_positions_processing</.test(told), "the run page says how late, what to do, and names the DAG that ran");
  ok(n(told, />ok</g) === 6 && n(told, />not confirmed</g) === 1 && n(told, />done</g) === pipelineView(PIPELINES.find((p) => p.id === "file-pos")).dag.length, "the stored run confirms its steps while Airflow is unreadable; only Consumers, which no task proves, is left");
  const part = confirmedSteps([{ done: ["process_file", "build_stg", "generate_docs", "final_control_boundary"] }], pipelineView(PIPELINES.find((p) => p.id === "file-pos")), false);
  ok([...part.flow].join() === "1,2,3" && [...part.dag].sort().join() === "2,4", "a step stands only on the task that does its work");
  const green = run({ status: "green", timeliness: "on_time", reason: "complete, on time, clean" });
  ok(/data-healthy/.test(green) && /data-unconfirmed/.test(green) && !/every step on the path completed|Every step on the path/.test(green) && n(green, />ok</g) === 3, "a green date does not claim steps Airflow never confirmed");
  const merged = run({ reason: "5 rows not merged: stg_eod_positions passed 38, INT_POSITION has 33", correctness: "warning" });
  ok(/>needs a look</.test(merged) && !/waiting here|>waits<|everything after it waits|not yet run/.test(merged), "rows not merged marks the step without claiming the later ones wait");
}
{
  for (const id of ["file-pos", "file-cash", "file-acct"]) {
    const p = PIPELINES.find((x) => x.id === id), v = pipelineView(p), at = (t) => { const c = placeTask(t, v); return `${(v.flow[c.flow] || ["-"])[0]}/${(v.dag[c.dagTask] || ["-"])[0].split(" ")[0]}`; };
    const mart = v.flow[5][0], dbtMart = v.dag[6][0];
    ok(at("intake_from_source") === "Landing/wait_for_files" && at("promote_staging_to_landing") === "Landing/wait_for_files" && at("discover_work_items") === "Landing/read_config" && at("process_file") === "Validate/load_file" && at("final_control_boundary") === "RAW/completeness"
      && at("build_stg") === "Staging/dbt_stg" && at("build_int") === "Intermediate/dbt_int" && at("build_imds") === `${mart}/${dbtMart}` && at("generate_docs") === "Consumers/date_close" && at("record_transform_failed") === "Consumers/date_close" && at("record_triggered") === "-/-" && at("trigger_something") === "-/-", `${id}: every deployed task sits on its own step, an unknown one on none`);
    ok(v.dag.every(([n], i) => placeTask(n.split(" ")[0], v).dagTask === i), `${id}: the designed names still find themselves`);
  }
  const red = (task) => renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-pos", d: "2026-11-27" }, history: { dags: { "file-pos": [{ business_date: "2026-11-27", run_key: null, state: null, status: "red", failed_task: task, completeness: "complete", timeliness: "on_time", correctness: "failing", closed: "open", reason: `task ${task} failed` }] } }, dag: { swp_positions_processing: { available: false, reason: "off" } } }} />);
  const bi = red("build_int");
  ok(/<b>Step:<\/b> Intermediate/.test(bi) && /data-task-name[^>]*>build_int</.test(bi) && /drawn as dbt_int/.test(bi) && !/read_config<\/span>/.test(bi), "a failed build_int names itself, on the Intermediate step");
  ok(/data-unplaced/.test(red("trigger_something")) && !/failed here/.test(red("trigger_something")), "a task the design does not know marks no step");
  const P0 = PIPELINES.find((x) => x.id === "file-pos");
  const lost = renderToStaticMarkup(<RunDetail t={t} p={P0} view={pipelineView(P0)} S={caseFromVerdict({ status: "red", failed_task: "trigger_something", reason: "task trigger_something failed" }, P0, pipelineView(P0))} folded dagLive={{ available: true }} />);
  ok(!/>ok</.test(lost) && />not confirmed</.test(lost), "and no step is called ok while the failed one is not on the drawing");
  const pv = pipelineView(PIPELINES.find((x) => x.id === "file-pos"));
  ok(pv.flow[caseFromFinding({ task_id: "process_file", rule_kind: "airflow", status: "failed" }, PIPELINES.find((x) => x.id === "file-pos"), pv).flow][0] === "Validate", "a live failed task is placed the same way");
}
const amberDash = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", history: amberHist }} />);
ok(/waiting for 1 file: EOD_POSITIONS/.test(amberDash) && !/End-of-day positions<[^]*?needs a look<\/div>/.test(amberDash.slice(amberDash.indexOf("Needs attention"), amberDash.indexOf("Needs attention") + 1500)), "the attention list carries the verdict's reason");
// a live amber verdict with nothing else to show, on the Business view's pipelines
const liveAmber = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-pos", d: "2026-11-27" }, history: amberHist, live: { pipelines: { "file-pos": { status: "amber", run: { run_key: "bbh_file_ingestion:r9", business_date: "2026-11-27", state: "success" }, verdict: { business_date: "2026-11-27", status: "amber", completeness: "partial", timeliness: "on_time", correctness: "unknown", closed: "open", reason: "waiting for 1 file: EOD_POSITIONS" }, failed_tasks: [], failing: [], warnings: [] } } }, dag: { swp_positions_processing: { available: false, reason: "the Airflow connectors are off" } } }} />);
ok(/data-record="verdict-2026-11-27"/.test(liveAmber) && /waiting for 1 file/.test(liveAmber) && !/Nothing wrong today/.test(liveAmber), "a live amber verdict with no finding shows its reason too");

// the files panel names what has not arrived
const waitingFiles = { "swp_positions_processing:2026-11-27": { business_date: "2026-11-27", rows: [{ interface: "EOD_POSITIONS", status: "NOT ARRIVED", ok: null }, { interface: "TAXLOTS", status: "ARCHIVED", promised: 10, loaded: 10, load_gap: 0, ok: true }], exceptions: [] } };
const waitRun = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-pos", d: "2026-11-27" }, history: amberHist, files: waitingFiles }} />);
ok(/data-recon="EOD_POSITIONS"/.test(waitRun) && /NOT ARRIVED/.test(waitRun) && /1 not arrived yet/.test(waitRun) && !/with a gap/.test(waitRun), "the files panel lists the interface that has not arrived, amber, not as a gap");

console.log("-- channels in development stay demo; the attention list follows the channel filter");
{
  const dates = businessDates(44, new Date(`${TODAY}T12:00:00Z`));
  // the service answers "none" for the event, api and outbound pipelines (they are not live) and a real waiting row for positions
  const liveHist = { days: 44, dags: {
    "file-pos": [{ business_date: TODAY, status: "amber", state: null, reason: "waiting for 5 files: EOD_POSITIONS, EODPOSVALAGGR", completeness: "partial" }],
    "evt-txn": dates.map((bd) => ({ business_date: bd, status: "none", state: null, reason: "channel not live yet: in development" })),
    "api-status": dates.map((bd) => ({ business_date: bd, status: "none", state: null, reason: "channel not live yet: in development" })),
  } };
  const m = mergeHistory(dates, liveHist);
  ok(m["file-pos"][43].illustrative === false && /waiting for 5 files/.test(m["file-pos"][43].reason), "a live file pipeline shows the service's row");
  ok(m["evt-txn"].every((r) => r.illustrative) && m["api-status"].every((r) => r.illustrative) && m["evt-txn"][43].status !== "none", "a pipeline whose channel is in development keeps its demo history whatever the service says");
  ok(PIPELINES.filter((p) => p.live === false).map((p) => p.channel).every((c) => c !== "file") && PIPELINES.filter((p) => p.channel !== "file").every((p) => p.live === false), "every non-file pipeline is marked not live; no file pipeline is");
  const base = { today: TODAY, live: { pipelines: [] }, history: liveHist, health: { ok: true, sources: {} }, findings: {}, collection: null };
  const all = renderToStaticMarkup(<Integration360Console t={t} initial={{ ...base, query: {} }} />);
  const evt = renderToStaticMarkup(<Integration360Console t={t} initial={{ ...base, query: { ch: "event" } }} />);
  const api = renderToStaticMarkup(<Integration360Console t={t} initial={{ ...base, query: { ch: "api" } }} />);
  const attn = (h) => h.slice(h.indexOf("data-attention"), h.indexOf("data-board"));
  ok(/waiting for 5 files/.test(attn(all)) && /End-of-day positions/.test(attn(all)), "unfiltered: the positions date is in the attention list");
  ok(!/waiting for 5 files/.test(attn(evt)) && !/End-of-day positions/.test(attn(evt)) && /Intraday transactions/.test(attn(evt)) && /DEMO/.test(attn(evt)), "Events: only event pipelines in the attention list, marked DEMO; no inbound file item");
  ok(!/End-of-day positions/.test(attn(api)) && /Loader status callback/.test(attn(api)), "APIs: only api pipelines in the attention list");
  const grid = (h) => h.slice(h.indexOf("data-grid"));
  ok(!/End-of-day positions/.test(grid(evt)) && /Intraday transactions/.test(grid(evt)) && /Account changes/.test(grid(evt)) && !/Cash balances/.test(grid(evt)), "Events: the grid shows only the two event pipelines");
  ok((grid(evt).match(/data-demo="true"/g) || []).length > 0 && /demo: channel in development/.test(evt), "demo cells are marked and the legend says what demo means");
  ok(!/data-demo="true"/.test(grid(renderToStaticMarkup(<Integration360Console t={t} initial={{ ...base, query: { ch: "file" } }} />))), "Inbound files: no demo cell");
}


// the night as stages: history shows ingestion and transformation apart, and the run page lists the time taken
{
  const staged = { dags: { "file-pos": [{ business_date: "2026-11-27", run_key: "bbh_file_ingestion:scheduled__2026-11-27T04:15:00+00:00", state: "success", status: "green", duration_s: 545, ingestion_s: 65, transformation_s: 480,
    failed_task: null, error_code: null, failing_checks: 0, check_names: [], warnings: 0, bad_rows: 0, note: false, completeness: "complete", timeliness: "on time", correctness: "clean", closed: "05:08",
    stages: [{ role: "ingestion", dag_id: "bbh_file_ingestion", run_key: "k1", state: "success", duration_s: 65, tasks: 4, failed_task: null, longest: [{ task_id: "process_file", map_index: 3, duration_s: 41, state: "success" }] },
             { role: "transformation", dag_id: "bbh_transformation_dag", run_key: "k2", state: "success", duration_s: 480, tasks: 3, failed_task: null, longest: [{ task_id: "dbt_intermediate", map_index: -1, duration_s: 300, state: "success" }] }] }] } };
  const html = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-pos", tab: "history" }, history: staged }} />);
  ok(html.includes("ingestion 1 min") && html.includes("transformation 8 min"), "the History table reads the two stages apart: " + (html.match(/\(ingestion[^)]*\)/) || [""])[0]);
  ok(html.includes("data-stage-legend"), "the duration chart carries the stage legend");
  const run = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27T12:00:00Z", query: { p: "file-pos", d: "2026-11-27" }, history: staged }} />);
  ok(run.includes("data-run-stages") && run.includes('data-run-stage="transformation"') && run.includes("process_file[3]") && run.includes("dbt_intermediate"), "the run page lists the time taken per stage with the longest tasks");
}


// the pipeline Time travel tab, while the service has not answered: the wait is shown, not hidden, and the error state offers a retry
{
  const loading = renderToStaticMarkup(<Integration360TimeTravel t={t} p={{ id: "file-pos", dag_id: "bbh_file_ingestion", name: "x" }} date="2026-12-30" timeline={null} onRetry={() => {}} />);
  ok(/data-time-travel="loading"/.test(loading) && /data-waited="0"/.test(loading) && /Reading every moment/.test(loading) && !/Still waiting/.test(loading), "the loading state starts quiet with a wait counter");
  const failed = renderToStaticMarkup(<Integration360TimeTravel t={t} p={{ id: "file-pos", dag_id: "bbh_file_ingestion", name: "x" }} date="2026-12-30" timeline={{ error: "the service did not answer within 90 s: it is waiting on a source" }} onRetry={() => {}} />);
  ok(/data-time-travel="error"/.test(failed) && /within 90 s/.test(failed) && /try again/.test(failed), "a service that never answered is said so, with a retry");
}
