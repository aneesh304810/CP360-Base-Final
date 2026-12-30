// Data point time travel: the pure helpers (story, moments, changes, the two clocks) and the screen with a record's versions.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseKey, keyText, fmtVal, moments, standing, nowDiffers, sentence, changeRows, twoClocks, versionTone, versionWord } from "../src/integration360Datapoint.js";
import Integration360DataPoint from "../src/Integration360DataPoint.jsx";
import Integration360Console from "../src/Integration360Console.jsx";

let BAD = 0;
const ok = (c, m, got = "") => { console.log((c ? "ok   " : "FAIL ") + m + (c ? "" : `  -> ${String(got).slice(0, 240)}`)); if (!c) BAD += 1; };

const TZ = "America/New_York";
const BD = "2026-12-16";
const M = ["QUANTITY_HELD", "SETTLED_QTY", "ASSET_PRICE", "MARKET_VALUE_IN_ASSET_CURRENCY"];
const vals = (q, mv) => ({ QUANTITY_HELD: q, SETTLED_QTY: q, ASSET_PRICE: 242.31, MARKET_VALUE_IN_ASSET_CURRENCY: mv });
// the day-one case: 1,000 shares delivered, corrected to 100 by the change feed four days later, re-sent the next day with no change
const RESULT = {
  dataset: "positions", name: "End-of-day positions", pipeline: "file-pos", key: { TAXLOT_PORTFOLIO_ID: "2048", TRD_INSTRUMENT_ID: "7711" }, business_date: BD, tz: TZ,
  measures: M, context: ["ASSET_CURRENCY", "AS_OF_DATE"],
  versions: [
    { n: 1, kind: "original", late: false, backfill: false, known_at: "2026-12-17T07:14:00", known_at_exact: true, row_business_date: BD, feed: "EOD_POSITIONS", table: "RAW_EOD_POSITIONS",
      file: { registry_id: 401, name: "GWP_Out_EodPositions_20261216.out", status: "ARCHIVED", row: 18221, retry: 0 }, values: vals(1000, 242310), context: { ASSET_CURRENCY: "USD", AS_OF_DATE: "2026-12-16T00:00:00" }, changes: [] },
    { n: 2, kind: "correction", late: false, backfill: false, known_at: "2026-12-20T07:20:00", known_at_exact: true, row_business_date: "2026-12-19", feed: "EODCHANGEDPOSITIONS", table: "RAW_EOD_CHANGED_POSITION",
      file: { registry_id: 455, name: "GWP_Out_EodChangedPositions_20261219.out", status: "ARCHIVED", row: 3, retry: 0 }, values: vals(100, 24231), context: { ASSET_CURRENCY: "USD", AS_OF_DATE: "2026-12-16T00:00:00" },
      changes: [{ column: "QUANTITY_HELD", from: 1000, to: 100 }, { column: "SETTLED_QTY", from: 1000, to: 100 }, { column: "MARKET_VALUE_IN_ASSET_CURRENCY", from: 242310, to: 24231 }] },
    { n: 3, kind: "change feed, no difference", late: false, backfill: false, known_at: "2026-12-21T07:18:00", known_at_exact: true, row_business_date: "2026-12-20", feed: "EODCHANGEDPOSITIONS", table: "RAW_EOD_CHANGED_POSITION",
      file: { registry_id: 470, name: "GWP_Out_EodChangedPositions_20261220.out", status: "ARCHIVED", row: 9, retry: 0 }, values: vals(100, 24231), context: { ASSET_CURRENCY: "USD", AS_OF_DATE: "2026-12-16T00:00:00" }, changes: [] }],
  now: { table: "INT_EOD_POSITIONS", values: vals(100, 24231), context: { ASSET_CURRENCY: "USD", AS_OF_DATE: "2026-12-16T00:00:00" }, differs_from_latest: false },
  sources: [{ table: "RAW_EOD_POSITIONS", kind: "delivery", ok: true, rows: 1 }, { table: "RAW_EOD_CHANGED_POSITION", kind: "change", ok: true, rows: 2 }, { table: "INT_EOD_POSITIONS", kind: "now", ok: true, rows: 1 }],
};
const DATASETS = { available: true, reason: "", gate: "host permission", datasets: [
  { id: "positions", name: "End-of-day positions", pipeline: "file-pos", key: ["TAXLOT_PORTFOLIO_ID", "TRD_INSTRUMENT_ID"], search: ["ACCOUNT_NUMBER", "INSTRUMENT_ID"], measures: M, context: ["ASSET_CURRENCY"], business_date: "BUSINESS_DATE", now: { table: "INT_EOD_POSITIONS", layer: "staging" }, versions: [{ table: "RAW_EOD_POSITIONS", feed: "EOD_POSITIONS", kind: "delivery" }, { table: "RAW_EOD_CHANGED_POSITION", feed: "EODCHANGEDPOSITIONS", kind: "change" }] },
  { id: "transactions", name: "Transactions", pipeline: "file-txn", key: ["TRANSACTION_ID"], search: ["ACCOUNT_ID"], measures: ["QUANTITY"], context: [], business_date: "BUSINESS_DATE", now: { table: "INT_TRANSACTION_HEADER", layer: "staging" }, versions: [] }] };

/* ---------------------------------------------------------------- pure */
ok(JSON.stringify(parseKey("account_number=ACCT-2048; INSTRUMENT_ID=7711")) === JSON.stringify({ ACCOUNT_NUMBER: "ACCT-2048", INSTRUMENT_ID: "7711" }), "a key string parses, names upper-cased");
ok(keyText({ TAXLOT_PORTFOLIO_ID: 2048, TRD_INSTRUMENT_ID: 7711, X: "" }, ["TAXLOT_PORTFOLIO_ID", "TRD_INSTRUMENT_ID", "X"]) === "TAXLOT_PORTFOLIO_ID=2048;TRD_INSTRUMENT_ID=7711", "a key writes back in column order, empties dropped");
ok(fmtVal(242310) === "242,310" && fmtVal(242.31) === "242.31" && fmtVal(null) === "·" && fmtVal("2026-12-16T00:00:00") === "2026-12-16", "values read for the eye", [fmtVal(242310), fmtVal(242.31), fmtVal(null), fmtVal("2026-12-16T00:00:00")].join("|"));
const ms = moments(RESULT, TZ);
ok(ms.length === 3 && ms[0].at === "2026-12-17T02:14:00" && ms[1].tone === "mark" && ms[0].tone === "complete" && ms[2].tone === "idle", "one moment per version on the hub's clock, coloured by kind", JSON.stringify(ms));
ok(standing(RESULT, null).n === 3 && standing(RESULT, 0).n === 1 && standing(RESULT, 9).n === 3, "standing at an index clamps; null is the latest");
ok(nowDiffers(RESULT, 0).join(",") === "QUANTITY_HELD,SETTLED_QTY,MARKET_VALUE_IN_ASSET_CURRENCY" && nowDiffers(RESULT, null).length === 0, "standing at the original, three columns differ from now; at the latest, none", nowDiffers(RESULT, 0).join(","));
const story = sentence(RESULT, TZ);
ok(/^3 versions\. original delivery 1,000 quantity held from EOD_POSITIONS row 18,221, known 02:14 on 17 Dec\./.test(story), "the story opens with the original value, its file and row, on the New York clock", story);
ok(/quantity held 1,000 → 100 by EODCHANGEDPOSITIONS \(file of 2026-12-19\), known 02:20 on 20 Dec\./.test(story) && /re-sent, no change 02:18 on 21 Dec\./.test(story) && /Stage 2 now agrees with the latest file\.$/.test(story), "then the correction, the re-send and whether stage 2 agrees", story);
const ch = changeRows(RESULT, TZ);
ok(ch.length === 3 && ch[0].column === "QUANTITY_HELD" && ch[0].from === 1000 && ch[0].to === 100 && ch[0].file === "GWP_Out_EodChangedPositions_20261219.out" && ch[0].row === 3 && ch[0].at === "2026-12-20T02:20:00", "every change is a row with its carrier", JSON.stringify(ch[0]));
ok(versionWord({ kind: "original", late: true, backfill: true }) === "original delivery · late · backfill" && versionTone({ kind: "original", late: true }) === "waiting" && versionTone({ kind: "correction" }) === "mark", "a version's words and tone");
const g = twoClocks({ [BD]: RESULT }, "QUANTITY_HELD", TZ);
ok(g.dates.join() === BD && g.rows.map((r) => r.day).join() === "2026-12-17,2026-12-20,2026-12-21" && g.rows[0].cells[0].value === 1000 && g.rows[0].cells[0].first === true && g.rows[1].cells[0].changed === true && g.rows[2].cells[0].changed === false && g.zone === "EST",
   "the two clocks: known-on days down, the value as known at the end of each; the 20th is the day the past changed", JSON.stringify(g));
const prior = { ...RESULT, business_date: "2026-12-15", versions: [{ ...RESULT.versions[0], known_at: "2026-12-16T07:10:00", row_business_date: "2026-12-15", values: vals(1000, 242310) }] };
const g2 = twoClocks({ [BD]: RESULT, "2026-12-15": prior }, "QUANTITY_HELD", TZ);
ok(g2.dates.join() === `2026-12-15,${BD}` && g2.rows[0].day === "2026-12-16" && g2.rows[0].cells[1] === null && g2.rows[1].cells[0].value === 1000 && g2.rows[2].cells[0].changed === false && g2.rows[2].cells[1].changed === true,
   "with a prior date, a column stays as it was while the other column's past is rewritten", JSON.stringify(g2.rows));
const empty = sentence({ ...RESULT, versions: [], now: { table: "X", values: vals(1, 1) } }, TZ);
ok(/no version in the files for this key\. Stage 2 holds a row the files do not explain\./.test(empty), "no version at all is said plainly", empty);

/* ---------------------------------------------------------------- the screen */
const t = { font: "Roboto", navy: "#10193b", accent: "#0f4775", info: "#0091bf", warning: "#e67e22", danger: "#c1113a", success: "#159943", border: "#b5b6b6", panel: "#fff", panel2: "#dfe6e9", text: "#333", sub: "#666" };
const picks = [];
const html = renderToStaticMarkup(<Integration360DataPoint t={t} date={BD} datasetId="positions" keyTextIn="TAXLOT_PORTFOLIO_ID=2048;TRD_INSTRUMENT_ID=7711" onPick={(p) => picks.push(p)} onOpenNight={() => {}} initial={{ datasets: DATASETS, result: RESULT }} />);
ok(html.includes('data-datapoint="versions"') && html.includes("data-datapoint-sentence") && /End-of-day positions · taxlot portfolio id 2048 · trd instrument id 7711 · 2026-12-16\./.test(html.replace(/<[^>]+>/g, "")), "the screen opens with the record and its story", html.slice(0, 300));
ok((html.match(/data-datapoint-version="/g) || []).length === 3 && html.includes('data-datapoint-slider') && html.includes("v3 · 02:18 on 21 Dec") && html.includes("EST · latest"), "one chip per version, the slider stands at the latest on the New York clock", html.match(/v3 · [^<]+/) && html.match(/v3 · [^<]+/)[0]);
ok(html.includes('data-datapoint-card="then"') && html.includes('data-datapoint-card="now"') && html.includes("GWP_Out_EodChangedPositions_20261220.out") && html.includes("The same as the version you stand at."), "the then and now cards, the file behind the version, and agreement when standing at the latest");
ok((html.match(/data-datapoint-change/g) || []).length === 3 && html.includes("<td") && html.includes("242,310") && html.includes("24,231"), "the change table lists the three columns the correction moved");
ok((html.match(/data-datapoint-ledger="/g) || []).length === 3 && html.includes("re-sent, no change") && html.includes("row 18,221"), "the ledger has every version with its file and row");
ok(html.includes('data-datapoint="clocks"') && (html.match(/data-datapoint-clock-row="/g) || []).length === 3 && html.includes('data-changed="1"') && html.includes("data-datapoint-widen"), "the two clocks grid with the changed cell, and the button to widen to prior dates");
ok(html.includes("data-datapoint-night") && html.includes("see that night in pipeline time travel") && html.includes("Every lookup is written down"), "a version links to the pipeline night; the screen says lookups are recorded and values are not kept");
ok(!/Databricks|Lakeflow|Delta/.test(html), "no reference to another vendor's product");
// a search without the full key shows the matching keys, never a value
const rows = renderToStaticMarkup(<Integration360DataPoint t={t} date={BD} datasetId="positions" keyTextIn="" initial={{ datasets: DATASETS, rows: [{ TAXLOT_PORTFOLIO_ID: 2048, TRD_INSTRUMENT_ID: 7711, ACCOUNT_NUMBER: "ACCT-2048", INSTRUMENT_ID: 7711, business_date: BD }] }} onPick={(p) => picks.push(p)} />);
ok(rows.includes('data-datapoint="rows"') && rows.includes("1 record match") && rows.includes("ACCT-2048") && !rows.includes("1,000") && (rows.match(/data-datapoint-field="/g) || []).length === 4, "a partial key lists matching records (keys only) with a field per key and search column", rows.slice(0, 200));
// a 400 from the service (nothing to look for) is a hint, not a failure
const hint = renderToStaticMarkup(<Integration360DataPoint t={t} date={BD} datasetId="positions" keyTextIn="" initial={{ datasets: DATASETS }} />);
ok(hint.includes('data-datapoint="lookup"') && !hint.includes("data-datapoint-notice"), "with nothing typed the screen waits for a key and shows no notice");
// the gate and the connection are explained, not thrown
const denied = renderToStaticMarkup(<Integration360DataPoint t={t} date={BD} datasetId="positions" keyTextIn="" initial={{ datasets: { available: false, reason: "I360_ORACLE_DSN not set", gate: "host permission", datasets: DATASETS.datasets } }} />);
ok(denied.includes('data-datapoint-notice="off"') && denied.includes("not connected for data point values") && denied.includes("I360_ORACLE_DSN not set"), "the hub not connected is a notice naming what to connect", denied.slice(0, 300));
// the console: the Pipelines | Data switch on Time travel, and the Data view mounted in data mode
const con = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-12-17T12:00:00Z", query: { view: "time", mode: "data", end: BD, ds: "positions", k: "TAXLOT_PORTFOLIO_ID=2048;TRD_INSTRUMENT_ID=7711" }, datapoint: { datasets: DATASETS, result: RESULT }, health: { ok: true, sources: {} }, collection: null, live: null, history: { dags: {} } }} />);
ok(con.includes("data-time-mode") && /aria-pressed="true"[^>]*>Data</.test(con) && con.includes('data-datapoint="versions"') && !con.includes('data-rewind="day"') && !/>week</.test(con), "in data mode the Time travel view shows the Data switch pressed, the record, no ribbons and no Day/Week/Month" + (con.includes("16 Dec 2026") ? "" : " (date label not by day)"), con.slice(0, 200));
const con2 = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-12-17T12:00:00Z", query: { view: "time", period: "day", end: BD }, timelines: { business_date: BD, moments: [], pipelines: [], axis: {}, day_kind: "business", tz: TZ }, health: { ok: true, sources: {} }, collection: null, live: null, history: { dags: {} } }} />);
ok(con2.includes("data-time-mode") && /aria-pressed="true"[^>]*>Pipelines</.test(con2) && />week</.test(con2) && !con2.includes('data-datapoint="'), "in pipelines mode the switch reads Pipelines and the period pills are back");

/* ---------------------------------------------------------------- the key across dates, and what changed on a date */
const HISTORY = {
  dataset: "positions", name: "End-of-day positions", pipeline: "file-pos", key: { TAXLOT_PORTFOLIO_ID: "2048", TRD_INSTRUMENT_ID: "7711" }, measures: M, as_of: "AS_OF_DATE", tz: TZ,
  dates: [
    { business_date: "2026-12-18", delivered: true, versions: 1, changes: 0, corrections: 0, original: vals(100, 24231), latest: vals(100, 24231), latest_known_at: "2026-12-19T07:12:00", now: vals(100, 24231), now_differs: false, files: ["GWP_Out_EodPositions_20261218.out"] },
    { business_date: "2026-12-17", delivered: true, versions: 1, changes: 0, corrections: 0, original: vals(100, 24231), latest: vals(100, 24231), latest_known_at: "2026-12-18T07:11:00", now: vals(1000, 242310), now_differs: true, files: ["GWP_Out_EodPositions_20261217.out"] },
    { business_date: BD, delivered: true, versions: 3, changes: 2, corrections: 1, original: vals(1000, 242310), latest: vals(100, 24231), latest_known_at: "2026-12-21T07:18:00", now: vals(100, 24231), now_differs: false, files: ["GWP_Out_EodPositions_20261216.out", "GWP_Out_EodChangedPositions_20261219.out"] },
    { business_date: "2026-11-23", delivered: false, versions: 1, changes: 1, corrections: 0, original: vals(-452379.49, 452379.49), latest: vals(-452379.49, 452379.49), latest_known_at: "2026-12-18T02:00:00", now: null, now_differs: false, files: ["GWP_Out_EodChangedPositions_20261204.out"] },
  ],
  summary: { dates: 4, corrected: 1, now_differs: 1, first: "2026-11-23", last: "2026-12-18" }, sources: [] };
const withHist = renderToStaticMarkup(<Integration360DataPoint t={t} date={BD} datasetId="positions" keyTextIn="TAXLOT_PORTFOLIO_ID=2048;TRD_INSTRUMENT_ID=7711" onPick={(p) => picks.push(p)} initial={{ datasets: DATASETS, result: RESULT, history: HISTORY }} />);
ok(withHist.includes('data-datapoint="history"') && (withHist.match(/data-datapoint-date="/g) || []).length === 4 && /aria-pressed="true"[^>]*>[\s\S]*?2026-12-16/.test(withHist.slice(withHist.indexOf('data-datapoint-date="2026-12-16"') - 60)),
   "above the story, the key's dates: one row per business date, the date on the stepper marked");
ok(withHist.includes("seen on 4 dates (2026-11-23 to 2026-12-18) · 1 corrected after delivery · 1 where stage 2 differs from the latest file") && withHist.includes("change feed only") && withHist.includes("→ 100") && withHist.includes("1,000 ≠"),
   "the summary line, a date known only from the change feed, the original → latest value, and stage 2 disagreeing marked");
ok(withHist.includes('data-datapoint="versions"') && withHist.includes("shown below") && withHist.includes("data-datapoint-mode") && /aria-pressed="true"[^>]*>One record</.test(withHist) && withHist.includes("What changed on 2026-12-16"),
   "the story still follows for the date on the stepper; the header carries the One record | What changed switch");
// the key has no row on the stepper's date: the history says which dates it has, no story is asked for
const offDate = renderToStaticMarkup(<Integration360DataPoint t={t} date="2026-12-10" datasetId="positions" keyTextIn="TAXLOT_PORTFOLIO_ID=2048;TRD_INSTRUMENT_ID=7711" initial={{ datasets: DATASETS, history: HISTORY, result: null }} />);
ok(offDate.includes('data-datapoint="history"') && offDate.includes("No row for this key on 2026-12-10. Pick a date above; the latest is 2026-12-18.") && !offDate.includes('data-datapoint="loading"') && !offDate.includes('data-datapoint="versions"'),
   "off a date the key has, the history stands alone with a hint naming the latest date", offDate.slice(-300));
// a search without the full key runs across every date and says when each key was seen
const rowsAll = renderToStaticMarkup(<Integration360DataPoint t={t} date={BD} datasetId="positions" keyTextIn="" initial={{ datasets: DATASETS, rows: [{ TAXLOT_PORTFOLIO_ID: 2048, TRD_INSTRUMENT_ID: 7711, ACCOUNT_NUMBER: "ACCT-2048", INSTRUMENT_ID: 7711, business_date: "2026-12-18", first_seen: "2026-11-23", last_seen: "2026-12-18", dates_seen: 4 }] }} onPick={(p) => picks.push(p)} />);
ok(rowsAll.includes("1 record match across every date") && rowsAll.includes("2026-11-23") && rowsAll.includes(">4<") && rowsAll.includes(">history<"), "the search lists each key with first seen, last seen and how many dates", rowsAll.slice(0, 200));
// what changed on a date: the records the change files moved, each against the version held before
const CHANGED = { dataset: "positions", name: "End-of-day positions", pipeline: "file-pos", business_date: "2026-12-19", scope: "delivered", measures: M, key_columns: ["TAXLOT_PORTFOLIO_ID", "TRD_INSTRUMENT_ID"], tz: TZ,
  rows: [{ key: { TAXLOT_PORTFOLIO_ID: "2048", TRD_INSTRUMENT_ID: "7711" }, record_date: BD, file_date: "2026-12-19", known_at: "2026-12-20T07:20:00", known_at_exact: true, changed_on: "2026-12-18",
           file: { registry_id: 455, name: "GWP_Out_EodChangedPositions_20261219.out", row: 3 }, prior: { kind: "delivery", file_date: BD },
           changes: [{ column: "QUANTITY_HELD", from: 1000, to: 100 }, { column: "MARKET_VALUE_IN_ASSET_CURRENCY", from: 242310, to: 24231 }], adjustment: null, context: {}, values: vals(100, 24231) }],
  counts: { read: 184, changed: 1, unchanged: 183, records: 184, truncated: false }, sources: [] };
const ch2 = renderToStaticMarkup(<Integration360DataPoint t={t} date="2026-12-19" datasetId="positions" keyTextIn="" dmode="changed" onPick={(p) => picks.push(p)} initial={{ datasets: DATASETS, changed: CHANGED }} />);
ok(ch2.includes('data-datapoint="changed"') && /aria-pressed="true"[^>]*>What changed on 2026-12-19</.test(ch2) && ch2.includes("184 change rows read: 1 moved a value, 183 re-sent what the hub already held") && (ch2.match(/data-datapoint-changed-row/g) || []).length === 1,
   "in changed mode the screen says how many rows the files carried and lists only the ones that moved a value", ch2.slice(0, 300));
ok(ch2.includes("quantity held</span> 1,000 <span") && ch2.includes("→ 100") && ch2.includes("against the delivery") && ch2.includes("GWP_Out_EodChangedPositions_20261219.out · row 3") && ch2.includes("source says changed 2026-12-18") && ch2.includes("data-datapoint-scope") && !ch2.includes("data-datapoint-field="),
   "each row: the columns that moved from → to, what it was compared against, the file and row, the source's own change date; the scope switch replaces the key fields");
ok(!/Databricks|Lakeflow|Delta/.test(withHist + ch2), "no reference to another vendor's product");

console.log(BAD ? `${BAD} assertion(s) failed` : "all datapoint tests pass");
if (BAD) process.exit(1);


// a change file that states its own correction: a row in the change table marked "stated by the file", a line in the ledger, a sentence
{
  const { changeRows, sentence } = require("../src/integration360Datapoint.js");
  const stated = { ...RESULT, measures: ["QUANTITY"], versions: [
    { ...RESULT.versions[0], values: { QUANTITY: 500 }, context: {}, changes: [], adjustment: null },
    { ...RESULT.versions[1], kind: "correction", values: { QUANTITY: 500 }, context: {}, changes: [], adjustment: { type: "SETTLEMENT_DATE", from: "20261218", to: "20261219", differs: true } }] };
  const rows = changeRows(stated, "America/New_York");
  ok(rows.length === 1 && rows[0].stated === true && rows[0].column === "SETTLEMENT_DATE" && rows[0].from === "20261218", "the stated adjustment becomes a change row");
  ok(/the file states it corrected settlement date 20261218 → 20261219/.test(sentence(stated, "America/New_York")), "the sentence says the file stated the correction: " + sentence(stated, "America/New_York"));
  const html = renderToStaticMarkup(<Integration360DataPoint t={t} date={BD} datasetId="positions" keyTextIn="TAXLOT_PORTFOLIO_ID=2048;TRD_INSTRUMENT_ID=7711" initial={{ datasets: DATASETS, result: stated }} />);
  ok(html.includes("stated by the file") && html.includes("data-datapoint-adjustment"), "the change table and the ledger carry the statement");
}
