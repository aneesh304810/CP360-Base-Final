// Rewind: the time travel views read without a legend. Pure functions over Integration 360's /timelines (one date),
// /timelines/range (a week), the history (a month) and the calendar. The console renders them.
//
// A date on a pipeline is drawn as a ribbon: left to right is the night, each stretch is the state the pipeline was in and the
// words say why; a correction is a marker on top. The sentence at a moment says what the whole estate looked like then.
// The service keeps every moment in UTC; the screen reads in the hub's own zone (the `tz` the service names).
import { STATUS_RANK } from "./integration360History.js";

/** The tones a ribbon can take; the colours come from the CP 360 theme at draw time. */
export const TONES = ["landed", "loading", "waiting", "failed", "complete", "idle", "planned"];
export const TONE_WORD = { landed: "file landed", loading: "loading or transforming", waiting: "waiting", failed: "failed or not arrived", complete: "complete", idle: "nothing happening", planned: "planned, not yet" };
const VERDICT_TONE = { green: "complete", amber: "waiting", red: "failed", none: "idle" };
const SEVERITY = { failed: 0, waiting: 1, landed: 2, loading: 2, complete: 3, idle: 4, planned: 4 };

const clock = (iso) => String(iso || "").slice(11, 16);
const dayOf = (iso) => String(iso || "").slice(0, 10);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const whenShort = (iso, bd) => (iso ? (dayOf(iso) === bd ? clock(iso) : `${clock(iso)} +${Math.max(0, Math.round((Date.parse(dayOf(iso)) - Date.parse(bd)) / 86400000))}d`) : "");
/** "07:00 on 24 Dec" for a moment. */
export const whenSaid = (iso) => { if (!iso) return ""; const [, m, d] = dayOf(iso).split("-"); return `${clock(iso)} on ${Number(d)} ${MONTHS[Number(m) - 1]}`; };
const addHours = (iso, h) => new Date(Date.parse(iso + "Z") + h * 3600000).toISOString().slice(0, 19);

/* ------------------------------------------------------------------ clocks */
const FMT = {};
const fmtIn = (tz) => FMT[tz] || (FMT[tz] = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
/** A naive UTC moment as the same instant on the wall clock of `tz`; dates and empty values pass through. */
export function utcToZone(iso, tz) {
  if (!iso || !tz || String(iso).length <= 10) return iso;
  const t = Date.parse(String(iso).slice(0, 19) + "Z");
  if (Number.isNaN(t)) return iso;
  let p;
  try { p = {}; for (const x of fmtIn(tz).formatToParts(new Date(t))) p[x.type] = x.value; } catch (e) { return iso; }
  return `${p.year}-${p.month}-${p.day}T${p.hour === "24" ? "00" : p.hour}:${p.minute}:${p.second}`;
}
/** A wall-clock moment in `tz` back to naive UTC (the service's clock). */
export function zoneToUtc(iso, tz) {
  if (!iso || !tz || String(iso).length <= 10) return iso;
  const naive = Date.parse(String(iso).slice(0, 19) + "Z");
  if (Number.isNaN(naive)) return iso;
  let guess = naive;
  for (let i = 0; i < 2; i++) { const back = Date.parse(utcToZone(new Date(guess).toISOString().slice(0, 19), tz) + "Z"); if (Number.isNaN(back)) return iso; guess += naive - back; }
  return new Date(guess).toISOString().slice(0, 19);
}
/** "ET", "EST", "GMT+1": the short name of the zone at a moment. */
export function zoneName(tz, iso) {
  if (!tz) return "UTC";
  try { return (new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date(Date.parse((iso || "2026-01-01T12:00:00").slice(0, 19) + "Z"))).find((x) => x.type === "timeZoneName") || {}).value || tz; } catch (e) { return tz; }
}
const zonePipe = (p, tz) => ({ ...p, events: (p.events || []).map((e) => ({ ...e, at: utcToZone(e.at, tz) })),
  expected: p.expected ? { ...p.expected, window_from: utcToZone(p.expected.window_from, tz), ingestion_at: utcToZone(p.expected.ingestion_at, tz), due: utcToZone(p.expected.due, tz) } : p.expected });
/** A /timelines answer on the zone's wall clock. */
export function zoned(tl, tz) {
  if (!tl || !tz || tl.error) return tl;
  return { ...tl, zoned: tz, moments: (tl.moments || []).map((m) => utcToZone(m, tz)), as_of: utcToZone(tl.as_of, tz), pipelines: (tl.pipelines || []).map((p) => zonePipe(p, tz)),
    axis: tl.axis ? { from: utcToZone(tl.axis.from, tz), to: utcToZone(tl.axis.to, tz) } : tl.axis };
}
/** A /timelines/range answer on the zone's wall clock. */
export function zonedRange(range, tz) {
  if (!range || !tz || range.error) return range;
  return { ...range, zoned: tz, dates: (range.dates || []).map((d) => (d.pipelines ? zoned(d, tz) : d)) };
}

const shortReason = (r) => String(r || "").replace(/^\s*(the\s+)?/i, "").replace(/\s+/g, " ").trim();
const nameList = (xs) => xs.slice(0, 4).join(", ") + (xs.length > 4 ? ` and ${xs.length - 4} more` : "");

/** Apply one event to a pipeline's running state. `own` is the pipeline's own file list, so a verdict reason written for
 *  another pipeline on the same DAG never names files this one never expected. */
function step(st, e, m, own) {
  const s = { ...st, landed: new Set(st.landed), loaded: new Set(st.loaded), quarantined: new Set(st.quarantined) };
  const iface = e.interface || "";
  const k = () => `${s.landed.size} of ${m}`;
  if (e.kind === "file") {
    if (e.status === "RECEIVED" || e.status === "VALIDATED") { s.landed.add(iface); if (!s.verdict) { s.tone = "landed"; s.label = m > 1 ? `${k()} landed` : `${iface} landed`; } }
    else if (e.status === "QUARANTINED") { s.quarantined.add(iface); s.tone = "failed"; s.label = `${iface} quarantined${e.detail && e.detail.error_code ? `: ${e.detail.error_code}` : ""}`; }
    else if (e.status === "LOADED") { s.loaded.add(iface); s.landed.add(iface); if (!s.verdict || s.verdict === "amber") { s.tone = "loading"; s.label = m > 1 ? `loaded ${s.loaded.size} of ${m}` : `${iface} loaded`; } }
  } else if (e.kind === "run") {
    const rs = String(e.status || "").toLowerCase();
    if (rs === "running" || rs === "queued") { s.tone = "loading"; s.label = `run ${rs}`; }
    else if (rs === "failed") { s.tone = "failed"; s.label = `run failed${e.detail && e.detail.tasks && e.detail.tasks[0] ? `: ${e.detail.tasks[0].task_id}` : ""}`; }
    else if (rs === "success" && !s.verdict) { s.tone = "loading"; s.label = m > 1 && s.loaded.size ? `loaded ${s.loaded.size} of ${m} · run done` : "run done"; }
  } else if (e.kind === "window") {
    if (s.tone === "idle") { s.tone = "waiting"; s.label = `waiting for ${m} file${m > 1 ? "s" : ""}`; }
  } else if (e.kind === "verdict") {
    s.verdict = e.status || "none"; s.tone = VERDICT_TONE[s.verdict] || "idle";
    let why = shortReason(e.detail && e.detail.reason);
    // a reason that lists files is restated from this pipeline's own files as they stood at that moment
    if (own && own.length && /^(waiting for|\d+ files? not arrived)/i.test(why) && /:/.test(why)) {
      const missing = own.filter((i) => !s.landed.has(i));
      const n = missing.length;
      if (s.verdict === "red") why = n ? `${n} file${n > 1 ? "s" : ""} not arrived: ${nameList(missing)}` : why;
      else why = n ? `waiting for ${n} file${n > 1 ? "s" : ""}: ${nameList(missing)}` : s.loaded.size >= m ? `all ${m} loaded · waiting on the rest of the estate` : `loaded ${s.loaded.size} of ${m} · waiting`;
    }
    s.label = s.verdict === "green" ? `complete${e.detail && e.detail.timeliness === "late" ? " · late" : " · on time"}${e.detail && Number(e.detail.held_rows) ? ` · ${e.detail.held_rows} rows held` : ""}`
      : s.verdict === "amber" ? (why ? (/^(waiting|all |loaded )/i.test(why) ? why : `waiting · ${why}`) : "waiting")
      : s.verdict === "red" ? (why || "failed")
      : (why || "not judged");
  }
  return s;
}

const fresh = () => ({ tone: "idle", label: "nothing yet", verdict: null, landed: new Set(), loaded: new Set(), quarantined: new Set() });
const withWindow = (p) => { const w = p.expected && p.expected.window_from; const ev = (p.events || []).slice(); if (w) { ev.push({ at: w, kind: "window" }); ev.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)); } return ev; };

/** The state of a pipeline at a moment: tone, label, verdict, which files landed, loaded, quarantined. */
export function stateAt(p, at) {
  const own = (p.interfaces || []).map((i) => String(i).toUpperCase());
  const m = own.length || 1;
  let st = fresh();
  for (const e of withWindow(p)) { if (at && e.at > at) break; st = step(st, e, m, own); }
  return st;
}

/** The ribbon of one pipeline over the axis: stretches of one state with the words, the correction markers, and what came
 *  after the axis (a re-judging days later, a correction found on a later collection) counted rather than drawn. */
export function ribbon(p, axis, today) {
  const own = (p.interfaces || []).map((i) => String(i).toUpperCase());
  const m = own.length || 1;
  const from = axis.from, to = axis.to;
  const ex = p.expected || {};
  const now = today && dayOf(today) >= dayOf(p.business_date || from) ? today : null;
  const end = now && now < to ? now : to;    // nothing is drawn past now: the rest of the night is planned
  const segs = [], marks = [], later = [];
  let st = fresh(), start = from;
  const push = (stop, s) => { if (stop > start) { const last = segs[segs.length - 1]; if (last && last.tone === s.tone && last.label === s.label) last.to = stop; else segs.push({ from: start, to: stop, tone: s.tone, label: s.label }); } };
  for (const e of withWindow(p)) {
    if (e.at > end) { if (e.at > to && e.kind !== "counts" && e.kind !== "window") later.push(e); continue; }
    if (e.kind === "correction") { marks.push({ at: e.at, kind: "correction", title: e.title, subkind: e.subkind }); continue; }
    if (e.kind === "note") { marks.push({ at: e.at, kind: "note", title: e.title }); continue; }
    if (e.kind === "counts") continue;
    if (e.at < from) { st = step(st, e, m, own); continue; }
    push(e.at, st); st = step(st, e, m, own); start = e.at;
  }
  push(end, st);
  if (end < to) { start = end; push(to, { tone: "planned", label: ex.due && end < ex.due ? `due ${clock(ex.due)}` : "" }); }
  return { segs, marks, later, state: st };
}

/** Rows in reading order: grouped by domain, the worst final state first within a group, no folding. */
export function groupRows(rows) {
  const by = {};
  for (const r of rows) (by[r.domain || "Other"] = by[r.domain || "Other"] || []).push(r);
  const order = (d) => (/^account/i.test(d) ? 0 : /^non/i.test(d) ? 1 : d === "Other" ? 3 : 2);
  return Object.keys(by).sort((a, b) => order(a) - order(b) || a.localeCompare(b)).map((domain) => ({
    domain, rows: by[domain].slice().sort((a, b) => (SEVERITY[a.state.tone] ?? 4) - (SEVERITY[b.state.tone] ?? 4) || a.name.localeCompare(b.name)) }));
}

/** The sentence at a moment: the counts first, then who failed, then who is still in flight. */
export function sentenceAt(pipes, at, date, expected) {
  const live = pipes.filter((p) => p.live !== false);
  if (!live.length) return `Nothing is live yet for ${date}.`;
  const states = live.map((p) => ({ p, s: stateAt(p, at) }));
  const ex = expected || {};
  if (states.every((x) => x.s.tone === "idle")) {
    const w = ex.window_from, d = ex.due;
    return `At ${whenSaid(at)} nothing had happened yet for ${date}.${w ? ` Files start landing at ${clock(w)}.` : ""}${d ? ` The cutoff is ${whenSaid(d)}.` : ""}`;
  }
  const done = states.filter((x) => x.s.tone === "complete"), bad = states.filter((x) => x.s.tone === "failed"), wait = states.filter((x) => ["waiting", "landed", "loading"].includes(x.s.tone));
  const name = (x) => x.p.name;
  const say = (xs) => xs.slice(0, 3).map((x) => `${name(x)} (${x.s.label})`).join("; ") + (xs.length > 3 ? ` and ${xs.length - 3} more` : "");
  const head = `At ${whenSaid(at)}: ${done.length} of ${live.length} complete${bad.length ? `, ${bad.length} failed or not arrived` : ""}${wait.length ? `, ${wait.length} in flight` : ""}.`;
  const tail = bad.length ? ` Failed: ${say(bad)}.` : wait.length ? ` In flight: ${say(wait)}.` : "";
  const held = states.reduce((a, x) => a + (x.p.now && x.p.now.verdict && Number(x.p.now.verdict.held_rows) || 0), 0);
  return head + tail + (!bad.length && !wait.length && held ? ` ${held.toLocaleString()} rows held across the estate.` : "");
}

/** The axis of a date: the night, from the delivery window (or the first thing seen shortly before it) to the cutoff, the last
 *  thing seen within a day of it (a file re-sent the next morning is still the date's story), or now. A re-judging days later
 *  does not stretch it; the ribbon counts it as "later". */
export function dayAxis(tl, today) {
  const ms = tl.moments || [];
  const ex = (tl.pipelines || []).map((p) => p.expected || {});
  const w = ex.map((e) => e.window_from).filter(Boolean).sort()[0], d = ex.map((e) => e.due).filter(Boolean).sort().pop();
  const bd = tl.business_date;
  let from = w || ms[0] || `${bd}T00:00:00`;
  if (w && ms[0] && ms[0] < w) from = ms[0] < addHours(w, -24) ? addHours(w, -24) : ms[0];
  const nightEnd = d ? addHours(d, 24) : addHours(from, 36);
  const lastInNight = ms.filter((m) => m <= nightEnd).pop();
  let to = [d, lastInNight].filter(Boolean).sort().pop();
  if (today && today > from && (!to || today > to) && today <= nightEnd) to = today;
  if (!to || to <= from) to = addHours(from, 24);
  return { from, to };
}

/** The ticks on the day axis: the planned moments and the observed milestones, each with a word; those closer than a tenth
 *  of the axis drop to a second row so they never overlap. */
export function axisTicks(tl, today, axis) {
  const ex = (tl.pipelines || []).map((p) => p.expected || {});
  const first = (k) => ex.map((e) => e[k]).filter(Boolean).sort()[0];
  const out = [];
  const w = first("window_from"), r = first("ingestion_at"), d = ex.map((e) => e.due).filter(Boolean).sort().pop();
  if (w) out.push({ at: w, word: "files start landing", planned: true });
  if (r) out.push({ at: r, word: "ingestion run", planned: true });
  if (d) out.push({ at: d, word: "cutoff", planned: true });
  const ev = (tl.pipelines || []).flatMap((p) => p.events || []);
  const firstRun = ev.filter((e) => e.kind === "run").map((e) => e.at).sort()[0];
  if (firstRun && !(r && Math.abs(Date.parse(firstRun) - Date.parse(r)) < 15 * 60000)) out.push({ at: firstRun, word: "first run" });
  const lastCorr = ev.filter((e) => e.kind === "correction").map((e) => e.at).sort().pop();
  if (lastCorr && (!axis || lastCorr <= axis.to)) out.push({ at: lastCorr, word: "correction" });
  const ax = axis || tl.axis;
  if (today && ax && ax.from && today > ax.from && today <= (ax.to || today)) out.push({ at: today, word: "now", now: true });
  const ticks = out.filter((k) => !ax || (k.at >= ax.from && k.at <= ax.to)).sort((a, b) => (a.at < b.at ? -1 : 1));
  let lastTop = -1e9, lastBottom = -1e9;
  for (const k of ticks) {
    const x = ax ? posOn(ax, k.at) : 0;
    if (x - lastTop >= 10) { k.row = 0; lastTop = x; } else if (x - lastBottom >= 10) { k.row = 1; lastBottom = x; } else { k.row = 0; lastTop = x; }
  }
  return ticks;
}

/** Where a moment sits on an axis, 0 to 100. */
export const posOn = (axis, at) => { const a = Date.parse(axis.from), b = Date.parse(axis.to), x = Date.parse(at); return b > a ? Math.max(0, Math.min(100, ((x - a) / (b - a)) * 100)) : 0; };

/** One cell of the month: the day as it closed, the story in a line, and whether it was rewritten later. */
export function monthCells(dates, hist, corrections, calendar, today, pipelines) {
  const kinds = {}; (calendar && calendar.days || []).forEach((d) => { kinds[d.date] = d.kind; });
  const live = (pipelines || []).filter((p) => p.live !== false);
  const todayD = dayOf(today || "");
  return dates.map((bd) => {
    const kind = kinds[bd] || ([0, 6].includes(new Date(bd + "T12:00:00Z").getUTCDay()) ? "weekend" : "business");
    if (kind !== "business") return { date: bd, kind, status: "off", story: kind === "holiday" ? "holiday · nothing expected" : "" };
    if (bd > todayD) return { date: bd, kind, status: "future", story: "planned" };
    const rows = live.map((p) => ({ p, r: ((hist && hist[p.id]) || []).find((x) => x.business_date === bd) })).filter((x) => x.r && x.r.status && x.r.status !== "planned" && x.r.status !== "none" && x.r.illustrative === false);
    const worst = rows.slice().sort((a, b) => (STATUS_RANK[b.r.status] || 0) - (STATUS_RANK[a.r.status] || 0))[0];
    const rewritten = (corrections || []).filter((c) => c.business_date === bd && (String(c.kind || "").includes("restat") || String(c.kind || "").includes("backfill") || (c.detected_at && dayOf(c.detected_at) > bd && Math.round((Date.parse(dayOf(c.detected_at)) - Date.parse(bd)) / 86400000) > 1)));
    if (!worst) return { date: bd, kind, status: bd === todayD ? "today" : "unseen", story: bd === todayD ? "today · tonight's files due" : "not observed" };
    const r = worst.r, st = r.status;
    const reds = rows.filter((x) => x.r.status === "red"), ambers = rows.filter((x) => x.r.status === "amber");
    const why = (x) => shortReason(x.r.reason || (x.r.failed_task ? `task ${x.r.failed_task} failed` : "")) || `${x.p.name} ${x.r.status}`;
    const closed = rows.map((x) => x.r.closed).filter((c) => c && c !== "open").sort().pop();
    const story = st === "green" ? `closed${closed ? " " + closed : ""}` : st === "red" ? (reds.length > 1 ? `${reds.length} pipelines red · ${why(reds[0])}` : why(reds[0])) : (ambers.length > 1 ? `${ambers.length} waiting · ${why(ambers[0])}` : why(ambers[0]));
    return { date: bd, kind, status: st, story: story.length > 60 ? story.slice(0, 57) + "…" : story, rewritten: rewritten.length, rows: rows.length, reds: reds.length, ambers: ambers.length };
  });
}

/** The calendar rows of a month: Monday to Sunday, padded. */
export function monthGrid(month) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const pad = (first.getUTCDay() + 6) % 7;
  const cells = Array.from({ length: pad }, () => null).concat(Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`));
  while (cells.length % 7) cells.push(null);
  const rows = []; for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));
  return rows;
}

/** The week: one ribbon per pipeline per date, from the range answer. */
export function weekRows(range, today) {
  const dates = (range && range.dates) || [];
  const byPipe = {};
  for (const d of dates) {
    if (d.kind !== "business") continue;
    const axis = dayAxis(d, today);
    for (const p of d.pipelines || []) {
      const r = ribbon({ ...p, business_date: d.business_date }, axis, today);
      (byPipe[p.pipeline_id] = byPipe[p.pipeline_id] || { pipeline_id: p.pipeline_id, name: p.name, live: p.live, channel: p.channel, domain: p.domain, cells: {} }).cells[d.business_date] = { axis, ...r };
    }
  }
  return { dates: dates.map((d) => ({ date: d.business_date, kind: d.kind })), rows: Object.values(byPipe) };
}
