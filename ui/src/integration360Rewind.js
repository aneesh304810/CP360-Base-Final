// Rewind: the time travel views read without a legend. Pure functions over Integration 360's /timelines (one date),
// /timelines/range (a week), the history (a month) and the calendar. The console renders them.
//
// A date on a pipeline is drawn as a ribbon: left to right is the night, each stretch is the state the pipeline was in and the
// words say why; a correction is a marker on top. The sentence at a moment says what the whole estate looked like then.
import { STATUS_RANK } from "./integration360History.js";

/** The tones a ribbon can take; the colours come from the CP 360 theme at draw time. */
export const TONES = ["landed", "loading", "waiting", "failed", "complete", "idle", "planned"];
export const TONE_WORD = { landed: "file landed", loading: "loading or transforming", waiting: "waiting", failed: "failed or not arrived", complete: "complete", idle: "nothing happening", planned: "planned, not yet" };
const VERDICT_TONE = { green: "complete", amber: "waiting", red: "failed", none: "idle" };

const clock = (iso) => String(iso || "").slice(11, 16);
const dayOf = (iso) => String(iso || "").slice(0, 10);
export const whenShort = (iso, bd) => (iso ? (dayOf(iso) === bd ? clock(iso) : `${clock(iso)} +${Math.max(0, Math.round((Date.parse(dayOf(iso)) - Date.parse(bd)) / 86400000))}d`) : "");
/** "07:00 on 24 Dec" for a moment. */
export const whenSaid = (iso) => { if (!iso) return ""; const [y, m, d] = dayOf(iso).split("-"); const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1]; return `${clock(iso)} on ${Number(d)} ${M}${y ? "" : ""}`; };

const shortReason = (r) => String(r || "").replace(/^\s*(the\s+)?/i, "").replace(/\s+/g, " ").trim();

/** Apply one event to a pipeline's running state. */
function step(st, e, m) {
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
    const why = shortReason(e.detail && e.detail.reason);
    s.label = s.verdict === "green" ? `complete${e.detail && e.detail.timeliness === "late" ? " · late" : " · on time"}${e.detail && Number(e.detail.held_rows) ? ` · ${e.detail.held_rows} rows held` : ""}`
      : s.verdict === "amber" ? (why ? (/^waiting/i.test(why) ? why : `waiting · ${why}`) : "waiting")
      : s.verdict === "red" ? (why || "failed")
      : (why || "not judged");
  }
  return s;
}

const fresh = () => ({ tone: "idle", label: "nothing yet", verdict: null, landed: new Set(), loaded: new Set(), quarantined: new Set() });

/** The state of a pipeline at a moment: tone, label, verdict, which files landed, loaded, quarantined. */
const withWindow = (p) => { const w = p.expected && p.expected.window_from; const ev = (p.events || []).slice(); if (w) { ev.push({ at: w, kind: "window" }); ev.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)); } return ev; };

export function stateAt(p, at) {
  const m = (p.interfaces || []).length || 1;
  let st = fresh();
  for (const e of withWindow(p)) { if (at && e.at > at) break; st = step(st, e, m); }
  return st;
}

/** The ribbon of one pipeline over the axis: stretches of one state with the words, and the correction markers. */
export function ribbon(p, axis, today) {
  const m = (p.interfaces || []).length || 1;
  const from = axis.from, to = axis.to;
  const segs = [], marks = [];
  let st = fresh(), start = from;
  const push = (end, s) => { if (end > start) { const last = segs[segs.length - 1]; if (last && last.tone === s.tone && last.label === s.label) last.to = end; else segs.push({ from: start, to: end, tone: s.tone, label: s.label }); } };
  for (const e of withWindow(p)) {
    if (e.at > to) break;
    if (e.kind === "correction") { marks.push({ at: e.at, kind: "correction", title: e.title, subkind: e.subkind }); continue; }
    if (e.kind === "note") { marks.push({ at: e.at, kind: "note", title: e.title }); continue; }
    if (e.kind === "counts") continue;
    if (e.at < from) { st = step(st, e, m); continue; }
    push(e.at, st); st = step(st, e, m); start = e.at;
  }
  const ex = p.expected || {};
  const now = today && dayOf(today) >= dayOf(p.business_date || from) ? today : null;
  const end = now && now < to ? now : to;
  push(end, st);
  if (end < to) { start = end; push(to, { tone: "planned", label: ex.due && end < ex.due ? `due ${clock(ex.due)}` : "" }); }
  return { segs, marks, state: st };
}

/** Pipelines with the same ribbon shape fold into one row so the odd ones stand out. */
export function foldRows(rows) {
  const out = [], by = {};
  for (const r of rows) {
    const key = r.live === false ? "planned" : r.segs.map((s) => `${s.tone}:${s.label.replace(/\d[\d,]*/g, "#").replace(/\b[A-Z][A-Z0-9_]{3,}\b/g, "@")}`).join(">") + "|" + r.marks.length;
    if (!by[key]) { by[key] = { ...r, members: [r] }; out.push(by[key]); } else by[key].members.push(r);
  }
  return out;
}

/** The sentence at a moment: what the estate looked like then, in words. */
export function sentenceAt(pipes, at, date, expected) {
  const live = pipes.filter((p) => p.live !== false);
  if (!live.length) return `Nothing is live yet for ${date}.`;
  const states = live.map((p) => ({ p, s: stateAt(p, at) }));
  const ex = expected || {};
  const nothing = states.every((x) => x.s.tone === "idle");
  if (nothing) {
    const w = ex.window_from, d = ex.due;
    return `At ${whenSaid(at)} nothing had happened yet for ${date}.${w ? ` Files start landing at ${clock(w)}.` : ""}${d ? ` The cutoff is ${clock(d)} on ${whenSaid(d).split(" on ")[1]}.` : ""}`;
  }
  const done = states.filter((x) => x.s.tone === "complete"), bad = states.filter((x) => x.s.tone === "failed"), wait = states.filter((x) => x.s.tone === "waiting" || x.s.tone === "landed" || x.s.tone === "loading");
  const name = (x) => x.p.name;
  const parts = [`At ${whenSaid(at)}: ${done.length} of ${live.length} pipelines complete`];
  if (bad.length) parts.push(`${bad.length === 1 ? name(bad[0]) + " " + bad[0].s.label : bad.length + " failed or not arrived: " + bad.map(name).join(", ")}`);
  if (wait.length) parts.push(`${wait.length === 1 ? name(wait[0]) + " " + wait[0].s.label : wait.length + " still in flight: " + wait.slice(0, 4).map((x) => `${name(x)} (${x.s.label})`).join(", ") + (wait.length > 4 ? ` and ${wait.length - 4} more` : "")}`);
  const held = states.reduce((a, x) => a + (x.p.now && x.p.now.verdict && Number(x.p.now.verdict.held_rows) || 0), 0);
  return parts.join(". ") + "." + (at && pipes.some((p) => (p.events || []).some((e) => e.at > at)) ? "" : held ? ` ${held.toLocaleString()} rows held across the estate.` : "");
}

/** The ticks on the day axis: the planned moments and the observed milestones, each with a word. */
export function axisTicks(tl, today) {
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
  const firstVerdict = ev.filter((e) => e.kind === "verdict").map((e) => e.at).sort()[0];
  if (firstVerdict) out.push({ at: firstVerdict, word: "first judged" });
  const lastCorr = ev.filter((e) => e.kind === "correction").map((e) => e.at).sort().pop();
  if (lastCorr) out.push({ at: lastCorr, word: "correction" });
  if (today && tl.axis && tl.axis.from && today > tl.axis.from && today <= (tl.axis.to || today)) out.push({ at: today, word: "now", now: true });
  return out.sort((a, b) => (a.at < b.at ? -1 : 1));
}

/** The axis of a date: from the window (or the first thing seen) to the cutoff, the last thing seen, or now. */
export function dayAxis(tl, today) {
  const ms = tl.moments || [];
  const ex = (tl.pipelines || []).map((p) => p.expected || {});
  const w = ex.map((e) => e.window_from).filter(Boolean).sort()[0], d = ex.map((e) => e.due).filter(Boolean).sort().pop();
  let from = [w, ms[0]].filter(Boolean).sort()[0], to = [d, ms[ms.length - 1]].filter(Boolean).sort().pop();
  if (today && from && today > from && (!to || today > to) && dayOf(today) <= dayOf(to || today)) to = today;
  if (!from) from = `${tl.business_date}T00:00:00`;
  if (!to || to <= from) to = `${tl.business_date}T23:59:59`;
  return { from, to };
}

/** Where a moment sits on an axis, 0 to 100. */
export const posOn = (axis, at) => { const a = Date.parse(axis.from), b = Date.parse(axis.to), x = Date.parse(at); return b > a ? Math.max(0, Math.min(100, ((x - a) / (b - a)) * 100)) : 0; };

/** One cell of the month: the day as it closed, the story in a line, and whether it was rewritten later. */
export function monthCells(dates, hist, corrections, calendar, today, pipelines) {
  const kinds = {}; (calendar && calendar.days || []).forEach((d) => { kinds[d.date] = d.kind; });
  const live = (pipelines || []).filter((p) => p.live !== false);
  const todayD = dayOf(today || "");
  return dates.map((bd) => {
    const kind = kinds[bd] || (/* weekend by the date itself */ [0, 6].includes(new Date(bd + "T12:00:00Z").getUTCDay()) ? "weekend" : "business");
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
      (byPipe[p.pipeline_id] = byPipe[p.pipeline_id] || { pipeline_id: p.pipeline_id, name: p.name, live: p.live, channel: p.channel, cells: {} }).cells[d.business_date] = { axis, ...r };
    }
  }
  return { dates: dates.map((d) => ({ date: d.business_date, kind: d.kind })), rows: Object.values(byPipe) };
}
