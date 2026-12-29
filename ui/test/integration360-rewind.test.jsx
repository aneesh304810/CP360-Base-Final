// Rewind's drawing logic: a date's ribbon from its events, the sentence at a moment, folding same-shaped pipelines, the axis.
import { ribbon, groupRows, sentenceAt, axisTicks, dayAxis, stateAt, monthCells, monthGrid, weekRows, utcToZone, zoneToUtc, zoned, zoneName } from "../src/integration360Rewind.js";

let BAD = 0;
const ok = (c, m, got = "") => { console.log((c ? "ok   " : "FAIL ") + m + (c ? "" : `  -> ${String(got).slice(0, 220)}`)); if (!c) BAD += 1; };

const BD = "2026-12-23";
const ex = { window_from: "2026-12-24T02:00:00", ingestion_at: "2026-12-24T07:10:00", schedule: "10 7 * * 1-5", due: "2026-12-24T12:00:00", live: true };
// the Dec 23 story: four of five files land, the run loads them, the verdict waits then goes red at the cutoff, the fifth file is re-sent, a manual run, a late verdict
const pos = { pipeline_id: "file-pos", name: "End-of-day positions", channel: "file", live: true, domain: "Accounting", business_date: BD, expected: ex,
  interfaces: ["EOD_POSITIONS", "EODPOSVALAGGR", "EODCHANGEDPOSITIONS", "EODPOSITIONSSUPPLEMENTAL", "FXFORWARD"],
  events: [
    { at: "2026-12-24T02:40:00", kind: "file", status: "RECEIVED", interface: "EODPOSVALAGGR", title: "EODPOSVALAGGR: file received" },
    { at: "2026-12-24T02:41:00", kind: "file", status: "RECEIVED", interface: "EODCHANGEDPOSITIONS", title: "x" },
    { at: "2026-12-24T02:41:30", kind: "file", status: "RECEIVED", interface: "EODPOSITIONSSUPPLEMENTAL", title: "x" },
    { at: "2026-12-24T02:42:00", kind: "file", status: "RECEIVED", interface: "FXFORWARD", title: "x" },
    { at: "2026-12-24T07:10:00", kind: "run", status: "success", run_key: "r1", title: "run scheduled success" },
    { at: "2026-12-24T07:16:00", kind: "file", status: "LOADED", interface: "EODPOSVALAGGR", title: "x" },
    { at: "2026-12-24T07:16:10", kind: "file", status: "LOADED", interface: "EODCHANGEDPOSITIONS", title: "x" },
    { at: "2026-12-24T07:16:20", kind: "file", status: "LOADED", interface: "EODPOSITIONSSUPPLEMENTAL", title: "x" },
    { at: "2026-12-24T07:16:30", kind: "file", status: "LOADED", interface: "FXFORWARD", title: "x" },
    { at: "2026-12-24T10:00:00", kind: "verdict", status: "amber", title: "verdict amber", detail: { reason: "waiting for 1 file: EOD_POSITIONS", completeness: "partial" } },
    { at: "2026-12-24T12:00:00", kind: "verdict", status: "red", title: "verdict red", detail: { reason: "1 file not arrived: EOD_POSITIONS", completeness: "partial" } },
    { at: "2026-12-24T14:40:00", kind: "file", status: "RECEIVED", interface: "EOD_POSITIONS", title: "EOD_POSITIONS: file received (retry 1)" },
    { at: "2026-12-24T14:52:00", kind: "run", status: "success", run_key: "r2", title: "run manual success" },
    { at: "2026-12-24T14:55:00", kind: "correction", subkind: "late_file", file_name: "EOD_POSITIONS", title: "EOD_POSITIONS: was absent, now ARCHIVED" },
    { at: "2026-12-24T14:58:00", kind: "file", status: "LOADED", interface: "EOD_POSITIONS", title: "x" },
    { at: "2026-12-24T15:20:00", kind: "verdict", status: "amber", title: "verdict amber", detail: { reason: "complete 2h55m late; 12 rows held", timeliness: "late", held_rows: 12 } },
    { at: "2026-12-24T16:30:00", kind: "note", title: "SFTP outage at the sender" }] };
const cash = { pipeline_id: "file-cash", name: "Cash balances", channel: "file", live: true, domain: "Accounting", business_date: BD, expected: ex, interfaces: ["RECCASHACTIVITIES"],
  events: [{ at: "2026-12-24T02:50:00", kind: "file", status: "RECEIVED", interface: "RECCASHACTIVITIES", title: "x" }, { at: "2026-12-24T07:16:00", kind: "file", status: "LOADED", interface: "RECCASHACTIVITIES", title: "x" }, { at: "2026-12-24T15:20:00", kind: "verdict", status: "green", title: "verdict green", detail: { timeliness: "on_time" } }] };
const fee = { ...cash, pipeline_id: "file-fee", name: "Fee accrual", interfaces: ["FEECOMPUTATION"], events: cash.events.map((e) => ({ ...e, interface: "FEECOMPUTATION" })) };
const evt = { pipeline_id: "evt-txn", name: "Intraday transactions", channel: "event", live: false, events: [], expected: { live: false } };
const tl = { business_date: BD, moments: [...new Set([...pos.events, ...cash.events].map((e) => e.at))].sort(), pipelines: [pos, cash, fee, evt], axis: { from: ex.window_from, to: "2026-12-24T16:30:00" } };
const today = "2026-12-28T12:00:00";

const axis = dayAxis(tl, today);
ok(axis.from === ex.window_from && axis.to === "2026-12-24T16:30:00", "the day axis runs from the delivery window to the last thing seen", JSON.stringify(axis));
const r = ribbon(pos, axis, today);
const labels = r.segs.map((s) => `${s.tone}:${s.label}`);
ok(labels[0] === "waiting:waiting for 5 files" && labels.includes("landed:4 of 5 landed") && labels.includes("loading:loaded 4 of 5") && labels.includes("waiting:waiting for 1 file: EOD_POSITIONS") && labels.includes("failed:1 file not arrived: EOD_POSITIONS"),
  "the ribbon reads the night: waiting, 4 of 5 landed, loaded 4 of 5, waiting for the fifth, not arrived at the cutoff", labels.join(" | "));
ok(labels[labels.length - 1] === "waiting:complete · late · 12 rows held" === false && labels[labels.length - 1].startsWith("waiting:waiting · complete 2h55m late") && r.marks.length === 2 && r.marks[0].kind === "correction" && r.marks[1].kind === "note",
  "the late completion ends the ribbon amber with its reason; the correction and the note are markers, not stretches", labels[labels.length - 1]);
ok(r.segs.every((s, i) => i === 0 || s.from >= r.segs[i - 1].to) && r.segs[0].from === axis.from && r.segs[r.segs.length - 1].to === axis.to, "the stretches tile the axis without gaps or overlaps");
const atCutoff = stateAt(pos, "2026-12-24T12:00:00");
ok(atCutoff.tone === "failed" && atCutoff.landed.size === 4 && !atCutoff.landed.has("EOD_POSITIONS") && atCutoff.verdict === "red", "the state at the cutoff: red, four landed, EOD_POSITIONS missing");
const sent = sentenceAt(tl.pipelines, "2026-12-24T12:00:00", BD, ex);
ok(/^At 12:00 on 24 Dec: 0 of 3 complete, 1 failed or not arrived, 2 in flight\. Failed: End-of-day positions \(1 file not arrived: EOD_POSITIONS\)\.$/.test(sent),
  "the sentence at the cutoff: the counts first, then who failed and why", sent);
const early = sentenceAt(tl.pipelines, "2026-12-24T01:00:00", BD, ex);
ok(/nothing had happened yet for 2026-12-23\. Files start landing at 02:00\. The cutoff is 12:00 on 24 Dec\./.test(early), "before anything happens the sentence says what is due and when", early);
const later = sentenceAt(tl.pipelines, "2026-12-24T16:30:00", BD, ex);
ok(/2 of 3 complete, 1 in flight\. In flight: End-of-day positions \(waiting · complete 2h55m late; 12 rows held\)\./.test(later), "at the end the sentence says who completed and what is still open", later);
// rows are never folded: grouped by domain, the worst final state first
const groups = groupRows([cash, fee, pos].map((p) => ({ ...p, ...ribbon(p, axis, today) })));
ok(groups.length === 1 && groups[0].domain === "Accounting" && groups[0].rows.map((r) => r.pipeline_id).join() === "file-pos,file-cash,file-fee", "rows group by domain, the pipeline still open first, then by name", groups.map((g) => g.domain + ":" + g.rows.map((r) => r.pipeline_id)).join("|"));
// a verdict reason written for another pipeline on the same DAG (it names files this one never expected) is restated from its own files
const stale = { ...cash, events: [cash.events[0], { at: "2026-12-24T10:00:00", kind: "verdict", status: "amber", title: "v", detail: { reason: "waiting for 5 files: PAIDTO, PARTYOPTIONALFIELDS, ROLEDETAIL, USER_DETAIL, USER_TEAM_ROLE_DETAIL" } }] };
const staleFee = { ...fee, events: [{ at: "2026-12-24T10:00:00", kind: "verdict", status: "red", title: "v", detail: { reason: "5 files not arrived: PAIDTO, PARTYOPTIONALFIELDS, ROLEDETAIL, USER_DETAIL, USER_TEAM_ROLE_DETAIL" } }] };
ok(stateAt(stale, "2026-12-24T10:00:00").label === "loaded 0 of 1 · waiting",
  "a stale reason naming another pipeline's files is replaced by this pipeline's own standing (landed, not yet loaded)", stateAt(stale, "2026-12-24T10:00:00").label);
ok(stateAt(staleFee, "2026-12-24T10:00:00").label === "1 file not arrived: FEECOMPUTATION", "a red reason naming another pipeline's files is restated from this one's own missing file", stateAt(staleFee, "2026-12-24T10:00:00").label);
// what came days later (a re-judging on a later collection) does not stretch the night: it is counted as later
const rejudged = { ...pos, events: [...pos.events, { at: "2026-12-28T22:45:00", kind: "verdict", status: "red", title: "v", detail: { reason: "1 file not arrived: EOD_POSITIONS" } }, { at: "2026-12-28T22:46:00", kind: "correction", subkind: "late_file", title: "c" }] };
const tlR = { ...tl, moments: [...tl.moments, "2026-12-28T22:45:00", "2026-12-28T22:46:00"], pipelines: [rejudged, cash] };
const axR = dayAxis(tlR, today);
const rR = ribbon(rejudged, axR, today);
ok(axR.from === ex.window_from && axR.to === "2026-12-24T16:30:00" && rR.later.length === 2 && rR.later[0].kind === "verdict" && rR.segs[rR.segs.length - 1].to === axR.to,
  "the axis stays the night; the re-judging four days later is counted as later, not drawn", JSON.stringify(axR) + " later=" + rR.later.length);
ok(!axisTicks(tlR, today, axR).some((k) => k.word === "correction") && axisTicks(tl, today, axis).some((k) => k.word === "correction"), "a correction tick is drawn only when it falls inside the night");
const crowded = axisTicks({ ...tl, pipelines: [{ ...pos, expected: { ...ex, ingestion_at: "2026-12-24T02:30:00" } }] }, today, axis);
ok(crowded.find((k) => k.word === "files start landing").row === 0 && crowded.find((k) => k.word === "ingestion run").row === 1, "two ticks closer than a tenth of the axis take different rows so they never overlap", JSON.stringify(crowded.map((k) => [k.word, k.row])));
// the clocks: the service keeps UTC, the screen reads in the hub's zone, the address keeps UTC
ok(utcToZone("2026-12-24T02:16:00", "America/New_York") === "2026-12-23T21:16:00" && zoneToUtc("2026-12-23T21:16:00", "America/New_York") === "2026-12-24T02:16:00" && utcToZone("2026-07-01T12:00:00", "America/New_York") === "2026-07-01T08:00:00",
  "a UTC moment reads on the New York clock and back, winter and summer", utcToZone("2026-12-24T02:16:00", "America/New_York"));
ok(utcToZone("2026-12-23", "America/New_York") === "2026-12-23" && utcToZone("2026-12-24T02:16:00", null) === "2026-12-24T02:16:00" && zoneName("America/New_York", "2026-12-24T02:16:00") === "EST",
  "dates and unzoned values pass through; the zone has a short name", zoneName("America/New_York", "2026-12-24T02:16:00"));
const z = zoned(tl, "America/New_York");
ok(z.pipelines[0].events[0].at === "2026-12-23T21:40:00" && z.pipelines[0].expected.window_from === "2026-12-23T21:00:00" && z.moments[0] === "2026-12-23T21:40:00" && z.axis.from === "2026-12-23T21:00:00" && tl.pipelines[0].events[0].at === "2026-12-24T02:40:00",
  "a whole answer moves to the zone's wall clock without touching the original", JSON.stringify(z.axis));
const ticks = axisTicks(tl, today, axis).map((k) => k.word);
ok(ticks.join(",") === "files start landing,ingestion run,first judged,correction,cutoff".split(",").sort((a, b) => 0).join(",") || (ticks.includes("files start landing") && ticks.includes("ingestion run") && ticks.includes("cutoff") && ticks.includes("correction") && !ticks.includes("first run") && !ticks.includes("now")),
  "the ticks: the planned window, run and cutoff, plus the observed correction; the scheduled run is not repeated as first run; no now tick on a past day", ticks.join(","));
const todayTl = { business_date: "2026-12-28", moments: [], pipelines: [{ ...cash, business_date: "2026-12-28", events: [], expected: { window_from: "2026-12-29T02:00:00", due: "2026-12-29T12:00:00", live: true } }], axis: { from: "2026-12-29T02:00:00", to: "2026-12-29T12:00:00" } };
const ax2 = dayAxis(todayTl, "2026-12-29T03:46:00");
const nowTicks = axisTicks(todayTl, "2026-12-29T03:46:00", ax2);
const r2 = ribbon(todayTl.pipelines[0], ax2, "2026-12-29T03:46:00");
ok(nowTicks.some((k) => k.now) && ax2.to === "2026-12-29T12:00:00" && r2.segs.map((s) => s.tone).join() === "waiting,planned" && r2.segs[1].label === "due 12:00",
  "tonight: waiting from the window up to now, then the planned stretch to the cutoff", r2.segs.map((s) => `${s.tone}:${s.label}`).join("|"));
// the month: the days as they closed, from the history
const hist = { "file-cash": [{ business_date: "2026-12-23", status: "amber", reason: "complete 2h55m late; 12 rows held", illustrative: false, closed: "15:20" }, { business_date: "2026-12-22", status: "green", illustrative: false, closed: "02:40" }],
  "file-pos": [{ business_date: "2026-12-23", status: "green", illustrative: false, closed: "02:41" }, { business_date: "2026-12-22", status: "green", illustrative: false, closed: "02:38" }] };
const cal = { days: [{ date: "2026-12-22", kind: "business" }, { date: "2026-12-23", kind: "business" }, { date: "2026-12-25", kind: "holiday" }, { date: "2026-12-26", kind: "weekend" }] };
const cells = monthCells(["2026-12-22", "2026-12-23", "2026-12-25", "2026-12-26", "2026-12-28", "2026-12-29"], hist, [{ business_date: "2026-12-22", kind: "restated", detected_at: "2026-12-27T04:00:00" }], cal, "2026-12-28T12:00:00", [{ id: "file-cash", live: true }, { id: "file-pos", live: true }, { id: "evt-txn", live: false }]);
const by = Object.fromEntries(cells.map((c) => [c.date, c]));
ok(by["2026-12-22"].status === "green" && by["2026-12-22"].story === "closed 02:40" && by["2026-12-22"].rewritten === 1 && by["2026-12-23"].status === "amber" && /12 rows held/.test(by["2026-12-23"].story) && !by["2026-12-23"].rewritten,
  "a day closes with the worst verdict and its reason; a day restated days later is marked rewritten", JSON.stringify(by["2026-12-22"]));
ok(by["2026-12-25"].status === "off" && by["2026-12-25"].kind === "holiday" && by["2026-12-26"].status === "off" && by["2026-12-28"].status === "today" && by["2026-12-29"].status === "future", "holiday, weekend, today and the future are told apart");
ok(monthGrid("2026-12").length === 5 && monthGrid("2026-12")[0][1] === "2026-12-01" && monthGrid("2026-12")[0][0] === null && monthGrid("2026-12")[4][3] === "2026-12-31", "the month grid starts on Monday and pads the ends");
const wk = weekRows({ dates: [{ business_date: BD, kind: "business", moments: tl.moments, pipelines: [pos, cash, evt], axis: tl.axis }, { business_date: "2026-12-24", kind: "business", moments: [], pipelines: [cash] }, { business_date: "2026-12-25", kind: "holiday", pipelines: [] }] }, today);
ok(wk.dates.length === 3 && wk.rows.length === 3 && wk.rows.find((x) => x.pipeline_id === "file-pos").cells[BD].state.tone === "waiting" && wk.rows.find((x) => x.pipeline_id === "file-cash").cells["2026-12-24"].segs.length >= 1,
  "the week folds the range into one row per pipeline with a cell per business date", JSON.stringify(wk.dates));

if (BAD) { console.log(`${BAD} assertion(s) failed`); process.exit(1); } else console.log("all rewind tests pass");
