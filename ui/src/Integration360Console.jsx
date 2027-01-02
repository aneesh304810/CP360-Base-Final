import React, { useState, useMemo, useEffect } from "react";
import { PIPELINES, CHANNELS, CHANNEL_ORDER, statusOf, STATUS_COLOR, STATUS_WORD, pipelineView } from "./hubPipelines.js";
import { integration360Api, withLiveDags, caseFromVerdict } from "./integration360Api.js";
import { PipelineHeader, RunDetail, useLiveCases, Chip, Dot, H } from "./HubBusiness.jsx";
import HubWires, { tableKey } from "./HubWires.jsx";
import { FlowStrip, DagStrip } from "./HubBusiness.jsx";
import LiveDag, { derivationOf } from "./LiveDag.jsx";
import Integration360Files from "./Integration360Files.jsx";
import Integration360Cost from "./Integration360Cost.jsx";
import Integration360Evidence from "./Integration360Evidence.jsx";
import Integration360Reconcile, { pipelineGroups, reachNote, FILE_STAGES, PIPE_STAGES } from "./Integration360Reconcile.jsx";
import Integration360TimeTravel from "./Integration360TimeTravel.jsx";
import Integration360TimeTravelAll from "./Integration360TimeTravelAll.jsx";
import Integration360DataPoint from "./Integration360DataPoint.jsx";
import Integration360Models from "./Integration360Models.jsx";
import { businessDates, mergeHistory, kpis, attention, dayBoard, searchAll, gridRows, periodDates, readQuery, writeQuery, levelOf, lastFileDate, reconcilePeriod, fmtDur, fmtDay, fmtMonth } from "./integration360History.js";

// Integration 360 console: three levels with an address each.
//   Dashboard  #guardrails                       period, KPIs, needs attention, the day's board, the month grid, search
//   Pipeline   #guardrails?p=<id>                header, the last business dates as dots, trends, tabs
//   Run        #guardrails?p=<id>&d=<date>       what went wrong, bad records, where in the flow, where in the data, notes
// Live records from /integration360 lay over the illustrative pipelines; until a dag reports, its history is synthetic and says so.

const NAVY = "#10193b", TEAL = "#0e8f7e", RED = "#cc3344", AMBER = "#e0a13d", MUTE = "#5c7c94", BLUE = "#1168bd", MONO = "ui-monospace, Menlo, monospace";
const theme = (t) => ({ border: t.border || "#d9dee3", sub: t.sub || "#4a5560", text: t.text || "#1a1a1a", panel: t.panel || "#fff", bg: t.bg || "#f4f6f8" });
const CELL = { green: TEAL, amber: AMBER, red: RED, planned: "#e3e8ef", none: "#e3e8ef", demo: "#c9d3df" };

const hashNow = () => (typeof window !== "undefined" ? window.location.hash : "#guardrails");

export default function Integration360Console({ t, initial }) {
  const th = theme(t);
  const today = initial?.today ? new Date(initial.today) : new Date();
  const allDates = useMemo(() => businessDates(44, today), [initial?.today]); // eslint-disable-line react-hooks/exhaustive-deps
  const [q, setQ] = useState(initial?.query || readQuery(hashNow()));
  const go = (patch) => {
    const next = { ...q };
    Object.entries(patch).forEach(([k, v]) => { if (v === null || v === undefined || v === "") delete next[k]; else next[k] = String(v); });
    setQ(next);
    try { if (typeof window !== "undefined" && !initial?.query) window.location.hash = writeQuery(hashNow(), patch); } catch { /* no window */ }
  };
  useEffect(() => {
    if (initial?.query || typeof window === "undefined") return undefined;
    const on = () => setQ(readQuery(window.location.hash));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, [initial?.query]);

  // live records
  const [live, setLive] = useState(initial?.live || null);
  const [liveHist, setLiveHist] = useState(initial?.history || null);
  const [findings, setFindings] = useState(initial?.findings || {});
  const [health, setHealth] = useState(initial?.health === undefined ? undefined : initial.health);   // undefined = not asked yet; null = the service did not answer
  const [collection, setCollection] = useState(initial?.collection || null);   // the collection ledger: what the nightly DAG or the initial load filled, and whether to read live
  useEffect(() => {
    if (initial?.live || initial?.history || initial?.health !== undefined) return;
    integration360Api.pipelines().then(setLive).catch(() => setLive(null));
    integration360Api.history(44).then(setLiveHist).catch(() => setLiveHist(null));
    integration360Api.health().then(setHealth).catch(() => setHealth(null));
    integration360Api.collection().then(setCollection).catch(() => setCollection(null));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const hist = useMemo(() => mergeHistory(allDates, liveHist), [allDates, liveHist]);

  const level = levelOf(q);
  const pipelines = useMemo(() => withLiveDags(PIPELINES, live), [live]);
  const p = q.p ? pipelines.find((x) => x.id === q.p) : null;
  const end = q.end && allDates.includes(q.end) ? q.end : allDates[allDates.length - 1];
  const period = q.period || "month";
  const dates = useMemo(() => periodDates(period, end, allDates), [period, end, allDates]);

  const crumbs = (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 12.5 }}>
      <span role="link" tabIndex={0} onClick={() => go({ p: null, d: null, tab: null })} style={{ fontWeight: 700, color: level === "dash" ? th.text : BLUE, cursor: "pointer" }}>Integration 360</span>
      {p && <><span style={{ color: "#9aa7b2" }}>{"›"}</span><span role="link" tabIndex={0} onClick={() => go({ d: null, tab: null })} style={{ fontWeight: 700, color: level === "pipe" ? th.text : BLUE, cursor: "pointer" }}>{p.name}</span></>}
      {p && q.d && <><span style={{ color: "#9aa7b2" }}>{"›"}</span><span style={{ fontWeight: 700, fontFamily: MONO }}>{q.d}</span></>}
    </div>);

  if (level === "run" && p) return <RunLevel t={t} th={th} p={p} date={q.d} hist={hist} allDates={allDates} live={live} findings={findings} setFindings={setFindings} go={go} crumbs={crumbs} dagInit={initial?.dag || null} collection={collection} liveInit={initial?.liveRead || null} filesInit={initial?.files || null} correctionsInit={initial?.corrections || null} />;
  if (level === "pipe" && p) return <PipelineLevel t={t} th={th} p={p} tab={q.tab || "history"} hist={hist} allDates={allDates} live={live} findings={findings} setFindings={setFindings} go={go} crumbs={crumbs} lineageInit={initial?.lineage || null} dagInit={initial?.dag || null} filesInit={initial?.files || null} timelineInit={initial?.timeline || null} modelsInit={initial?.models || null} modelInit={initial?.model || null} q={q} />;
  return <Dashboard t={t} th={th} q={q} hist={hist} allDates={allDates} dates={dates} period={period} end={end} today={today} pipelines={pipelines} live={live} health={health} collection={collection} go={go} crumbs={crumbs} filesInit={initial?.filesSummary} reconcileInit={initial?.reconcile} reconInit={initial?.recon} reconPeriodInit={initial?.reconPeriod} rulesInit={initial?.rules} timelinesInit={initial?.timelines} rangeInit={initial?.range} calendarInit={initial?.calendar} correctionsInit={initial?.corrections} datapointInit={initial?.datapoint} costInit={initial?.cost} evidenceInit={initial?.evidence} />;
}

/** The warning above the dashboard while no pipeline reports: which sources the service has, which it lacks, and where to connect them. */
export function SourcesBanner({ th, health, reporting }) {
  if (reporting > 0) return null;
  const srcs = health && health.sources ? Object.entries(health.sources) : [];
  const off = srcs.filter(([, v]) => !v.available);
  const on = srcs.filter(([, v]) => v.available);
  const toAdmin = () => { try { window.location.hash = "i360admin"; } catch { /* no window */ } };
  const link = <span role="link" tabIndex={0} onClick={toAdmin} style={{ color: BLUE, cursor: "pointer", fontWeight: 700 }}>Integration 360 - Admin</span>;
  return (
    <div data-sources-banner style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${health === null ? RED : AMBER}`, borderRadius: 10, padding: "10px 14px", fontSize: 12.5 }}>
      {health === null ? (
        <>
          <b style={{ color: RED }}>The Integration 360 service is not reachable.</b>
          <span style={{ color: th.sub }}> Everything below is the designed estate, not live data. Integration 360 runs inside the CP 360 API: check the API is up and reachable at <code style={{ fontFamily: MONO }}>/api/integration360/health</code>, then open {link} to connect the sources.</span>
        </>
      ) : (
        <>
          <b style={{ color: "#9a6a0e" }}>No pipeline has reported yet.</b>
          <span style={{ color: th.sub }}> The runs, findings and dates below are the designed estate until a source delivers. </span>
          {srcs.length > 0 && <span style={{ color: th.sub }}>Connected: {on.length ? on.map(([k]) => k).join(", ") : "none"}. Not connected: {off.length ? off.map(([k, v]) => `${k}${v.reason ? ` (${v.reason})` : ""}`).join("; ") : "none"}. </span>}
          <span style={{ color: th.sub }}>Connect the Airflow database, the Oracle control schema, stage 2 and the target, or wire the log forwarder, in {link}. Each connector there says what it needs and where to find it.</span>
        </>
      )}
    </div>);
}

/** The collection ledger line: when the store was last filled (the nightly Airflow DAG, the initial load, or the in-process cycle) and, when it failed or went stale, that the pages read the connectors directly. */
export function CollectionBanner({ th, collection }) {
  if (!collection || !collection.latest && !collection.live_fallback) return null;
  const L = collection.latest;
  const when = (v) => (v ? String(v).replace("T", " ").slice(0, 16) : "");
  const who = L ? `${L.mode}${L.requested_by ? ` by ${L.requested_by}` : ""}` : "";
  if (!collection.live_fallback) {
    return (
      <div data-collection-banner="ok" style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", fontSize: 11.5, color: th.sub }}>
        <Chip bg="#e6f4f2" fg={TEAL}>COLLECTED</Chip>
        <span>last collection {who} ended {when(L.ended_at)}{L.verdicts != null ? ` · ${L.verdicts} verdicts` : ""}{L.dates && L.dates.length ? ` · ${L.dates.length} business date${L.dates.length > 1 ? "s" : ""}` : ""}</span>
      </div>);
  }
  return (
    <div data-collection-banner="fallback" style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${AMBER}`, borderRadius: 10, padding: "9px 14px", fontSize: 12.5 }}>
      <b style={{ color: "#9a6a0e" }}>Reading the connectors live.</b>
      <span style={{ color: th.sub }}> {collection.reason ? `${collection.reason.charAt(0).toUpperCase()}${collection.reason.slice(1)}. ` : ""}Run pages for dates the store does not have are read straight from Airflow and the Oracle schemas while the collection is behind.{L && L.status === "failed" && L.requested_by === "airflow" ? " Clear the failed collect_date task in the integration360_collect DAG to fill them in." : ""}</span>
    </div>);
}

// Rewind's answers are kept for a few minutes: switching Day, Week and Month, or stepping back to a date already seen, re-reads nothing
const REWIND_KEEP_MS = 4 * 60 * 1000;
const rewindKept = new Map();
function remembered(key, fetcher) {
  const hit = rewindKept.get(key);
  if (hit && Date.now() - hit.at < REWIND_KEEP_MS) return hit.value;
  const value = fetcher().then((v) => { if (v && v.error) rewindKept.delete(key); return v; }, (e) => { rewindKept.delete(key); throw e; });
  rewindKept.set(key, { at: Date.now(), value });
  return value;
}

/* ------------------------------------------------------------------ level 1: dashboard */
function Dashboard({ t, th, q, hist, allDates, dates, period, end: endIn, today, pipelines, live, health, collection, go, crumbs, filesInit, reconcileInit, reconInit, reconPeriodInit, rulesInit, timelinesInit, rangeInit, calendarInit, correctionsInit, datapointInit, costInit, evidenceInit }) {
  const [text, setText] = useState(q.q || "");
  // the File ingestion view: the registry over a window, read live through the service
  const view = q.view === "files" ? "files" : q.view === "reconcile" ? "reconcile" : q.view === "time" ? "time" : q.view === "cost" ? "cost" : q.view === "evidence" ? "evidence" : "pipelines";
  // the files land the night of the business date, so Reconcile opens on the last date that has files unless the address names one
  const end = view === "reconcile" && !allDates.includes(q.end) ? lastFileDate(hist, endIn, pipelines) || endIn : endIn;
  // the cost meter over a window, and the control evidence for the chosen date, both read through the service
  const cdays = Number(q.cdays) || 31;
  const [costReport, setCostReport] = useState(costInit === undefined ? null : costInit);
  useEffect(() => {
    if (view !== "cost" || costInit !== undefined) return;
    setCostReport(null);
    integration360Api.cost(cdays, end).then(setCostReport).catch((e) => setCostReport({ error: String(e && e.message || "the service did not answer").replace(/^\d{3}\s*/, "") }));
  }, [view, cdays, end]); // eslint-disable-line react-hooks/exhaustive-deps
  const [evidence, setEvidence] = useState(evidenceInit === undefined ? null : evidenceInit);
  useEffect(() => {
    if (view !== "evidence" || evidenceInit !== undefined) return;
    setEvidence(null);
    integration360Api.evidence(end).then(setEvidence).catch((e) => setEvidence({ error: String(e && e.message || "the service did not answer").replace(/^\d{3}\s*/, "") }));
  }, [view, end]); // eslint-disable-line react-hooks/exhaustive-deps
  // time travel across every pipeline for the chosen date
  const [timelinesAll, setTimelinesAll] = useState(timelinesInit === undefined ? null : timelinesInit);
  // the day is read once; the moment to stand at is replayed on the client from the events, so dragging or playing never refetches
  useEffect(() => {
    if (view !== "time" || q.mode === "data" || period !== "day" || timelinesInit !== undefined) return;
    setTimelinesAll(null);
    remembered(`day:${end}`, () => integration360Api.timelines(end)).then(setTimelinesAll).catch((e) => setTimelinesAll({ error: String(e && e.message || "the service did not answer").replace(/^\d{3}\s*/, "") }));
  }, [view, period, end]); // eslint-disable-line react-hooks/exhaustive-deps
  // the week: the timelines of the five business dates to `end`; the month: the calendar and the corrections that rewrote a day
  const [rangeAll, setRangeAll] = useState(rangeInit === undefined ? null : rangeInit);
  const [calendarAll, setCalendarAll] = useState(calendarInit === undefined ? null : calendarInit);
  const [correctionsTime, setCorrectionsTime] = useState(correctionsInit === undefined ? null : correctionsInit);
  useEffect(() => {
    if (view !== "time" || q.mode === "data" || period !== "week" || rangeInit !== undefined) return;
    setRangeAll(null);
    remembered(`week:${end}`, () => integration360Api.timelinesRange(end, 5)).then(setRangeAll).catch((e) => setRangeAll({ error: String(e && e.message || "the service did not answer").replace(/^\d{3}\s*/, "") }));
  }, [view, period, end]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (view !== "time" || q.mode === "data" || period !== "month") return;
    const m = end.slice(0, 7);
    if (calendarInit === undefined) remembered(`cal:${m}`, () => integration360Api.calendar(`${m}-01`, `${m}-${new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate()}`)).then(setCalendarAll).catch(() => setCalendarAll(null));
    if (correctionsInit === undefined) remembered("corr:62", () => integration360Api.corrections(null, null, 62)).then((r) => setCorrectionsTime(r.corrections || [])).catch(() => setCorrectionsTime([]));
  }, [view, period, end]); // eslint-disable-line react-hooks/exhaustive-deps
  // Reconcile over a week or a month: one row per business date
  const [reconPeriod, setReconPeriod] = useState(reconPeriodInit === undefined ? null : reconPeriodInit);
  const [pFrom, pTo] = reconcilePeriod(period, end, allDates);
  useEffect(() => {
    if (view !== "reconcile" || period === "day" || reconPeriodInit !== undefined) return;
    setReconPeriod(null);
    let on = true;
    integration360Api.reconSummary(pFrom, pTo).then((r) => on && setReconPeriod(r)).catch((e) => on && setReconPeriod({ error: e && e.status === 404 ? "This Integration 360 service has no week or month summary yet: update it, or choose Day." : String((e && (e.detail || e.message)) || "the service did not answer") }));
    return () => { on = false; };
  }, [view, period, pFrom, pTo]); // eslint-disable-line react-hooks/exhaustive-deps
  // the Reconcile view: every correction in the window, all pipelines
  const rdays = Number(q.rdays) || 31;
  const [correctionsAll, setCorrectionsAll] = useState(reconcileInit === undefined ? null : reconcileInit);
  const [reconAll, setReconAll] = useState(reconInit === undefined ? null : reconInit);
  const [rulesAll, setRulesAll] = useState(rulesInit === undefined ? null : rulesInit);
  useEffect(() => {
    if (view !== "reconcile" || period !== "day" || rulesInit !== undefined) return;
    setRulesAll(null);
    let on = true;   // the date can move while a read is out: only the current date's answer is kept
    integration360Api.rules(end).then((r) => on && setRulesAll(r)).catch((e) => on && setRulesAll({ pipelines: [], error: String(e && e.message || "the service did not answer").replace(/^\d{3}\s*/, "") }));
    return () => { on = false; };
  }, [view, end, period]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (view !== "reconcile" || period !== "day" || reconInit !== undefined) return;
    setReconAll(null);
    let on = true;   // the date can move while a read is out: only the current date's answer is kept
    integration360Api.recon(end).then((r) => on && setReconAll(r)).catch((e) => on && setReconAll({ rows: [], error: String(e && e.message || "the service did not answer").replace(/^\d{3}\s*/, "") }));
    return () => { on = false; };
  }, [view, end, period]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (view !== "reconcile" || reconcileInit !== undefined) return;
    setCorrectionsAll(null);
    integration360Api.corrections(null, null, rdays).then((r) => setCorrectionsAll(r.corrections || [])).catch((e) => setCorrectionsAll({ error: String(e && e.message || "the service did not answer").replace(/^\d{3}\s*/, "") }));
  }, [view, rdays]); // eslint-disable-line react-hooks/exhaustive-deps
  const fdays = Number(q.fdays) || 31;
  const [filesSummary, setFilesSummary] = useState(filesInit === undefined ? null : filesInit);
  useEffect(() => {
    if (view !== "files" || filesInit !== undefined) return;
    setFilesSummary(null);
    integration360Api.filesSummary(fdays, end).then(setFilesSummary).catch((e) => setFilesSummary({ error: String(e && e.message || "the service did not answer").replace(/^\d{3}\s*/, "") }));
  }, [view, fdays, end]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = kpis(hist, dates);
  // the attention list follows the channel and domain filters, as the grid does
  const att = attention(hist, dates, 60).filter((x) => (!q.ch || x.p.channel === q.ch) && (!q.dom || x.p.domain === q.dom)).slice(0, 12);
  const board = dayBoard(hist, end);
  const rows = gridRows(hist, dates).filter((r) => (!q.ch || r.p.channel === q.ch) && (!q.dom || r.p.domain === q.dom));
  const results = q.q ? searchAll(q.q, hist, allDates) : null;
  const shift = (dir) => {
    const i = allDates.indexOf(end);
    if (period === "day" || (view === "time" && q.mode === "data")) return go({ end: allDates[Math.max(0, Math.min(allDates.length - 1, i + dir))] });
    if (period === "week") return go({ end: allDates[Math.max(0, Math.min(allDates.length - 1, i + dir * 5))] });
    const months = [...new Set(allDates.map((d) => d.slice(0, 7)))]; const mi = months.indexOf(end.slice(0, 7));
    const m = months[Math.max(0, Math.min(months.length - 1, mi + dir))]; const inM = allDates.filter((d) => d.slice(0, 7) === m);
    return go({ end: inM[inM.length - 1] });
  };
  const label = period === "day" || (view === "time" && q.mode === "data") ? fmtDay(end) + " " + end.slice(0, 4) : period === "week" ? `week to ${fmtDay(end)}` : fmtMonth(end);
  const tile = (label2, value, sub, accent) => (
    <div style={{ background: th.panel, border: `1px solid ${th.border}`, borderTop: accent ? `3px solid ${accent}` : `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px", minWidth: 0 }}>
      <div style={{ fontSize: 10, color: th.sub, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4 }}>{label2}</div>
      <div style={{ fontSize: 22, fontWeight: 700, color: accent || th.text, marginTop: 2 }}>{value}</div>
      <div style={{ fontSize: 10.5, color: th.sub }}>{sub}</div>
    </div>);
  const pill = (on, label2, onClick, key) => <button key={key} type="button" aria-pressed={on} onClick={onClick} style={{ font: "inherit", fontSize: 11.5, fontWeight: on ? 700 : 500, padding: "4px 11px", borderRadius: 999, border: `1px solid ${on ? NAVY : th.border}`, background: on ? NAVY : th.panel, color: on ? "#fff" : th.text, cursor: "pointer" }}>{label2}</button>;
  return (
    <div data-level="dash">
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        {crumbs}
        {k.live > 0 && <Chip bg="#e6f4f2" fg={TEAL}>LIVE · {k.live} of {k.pipelines} reporting</Chip>}
        <form onSubmit={(e) => { e.preventDefault(); go({ q: text.trim() || null }); }} style={{ flex: "1 1 320px", minWidth: 240, display: "flex" }}>
          <label htmlFor="i360q" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Search</label>
          <input id="i360q" type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Search a pipeline, DAG, rule, error code, column, file, business date" style={{ flex: 1, font: "inherit", fontSize: 12.5, padding: "8px 12px", border: `1px solid ${th.border}`, borderRadius: "8px 0 0 8px", background: th.panel, color: th.text }} />
          <button type="submit" style={{ font: "inherit", fontSize: 12.5, fontWeight: 600, padding: "8px 14px", border: `1px solid ${NAVY}`, background: NAVY, color: "#fff", borderRadius: "0 8px 8px 0", cursor: "pointer" }}>Search</button>
        </form>
        <div data-view-switch style={{ display: "flex", border: `1px solid ${th.border}`, borderRadius: 8, overflow: "hidden" }}>
          {[["pipelines", "Pipelines"], ["files", "File ingestion"], ["reconcile", "Reconcile"], ["time", "Time travel"], ["cost", "Cost"], ["evidence", "Evidence"]].map(([v, l]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => go({ view: v === "pipelines" ? null : v })} style={{ font: "inherit", fontSize: 12, fontWeight: view === v ? 700 : 500, padding: "6px 12px", border: 0, background: view === v ? NAVY : th.panel, color: view === v ? "#fff" : th.text, cursor: "pointer" }}>{l}</button>)}
        </div>
        {view === "time" && <div data-time-mode style={{ display: "flex", border: `1px solid ${th.border}`, borderRadius: 8, overflow: "hidden" }}>
          {[["pipelines", "Pipelines"], ["data", "Data"]].map(([mm, lab]) => <button key={mm} type="button" aria-pressed={(q.mode || "pipelines") === mm} onClick={() => go({ mode: mm === "pipelines" ? null : mm, period: mm === "data" ? null : period })} title={mm === "data" ? "what the hub held for one record, version by version" : "what each pipeline did through the night"} style={{ font: "inherit", fontSize: 12, fontWeight: (q.mode || "pipelines") === mm ? 700 : 600, padding: "7px 13px", border: 0, background: (q.mode || "pipelines") === mm ? NAVY : th.panel, color: (q.mode || "pipelines") === mm ? "#fff" : th.sub, cursor: "pointer" }}>{lab}</button>)}
        </div>}
        {!(view === "time" && q.mode === "data") && <div style={{ display: "flex", border: `1px solid ${th.border}`, borderRadius: 8, overflow: "hidden" }}>
          {["day", "week", "month"].map((pp) => <button key={pp} type="button" aria-pressed={period === pp} onClick={() => go({ period: pp })} style={{ font: "inherit", fontSize: 12, fontWeight: period === pp ? 700 : 600, padding: "7px 13px", border: 0, background: period === pp ? NAVY : th.panel, color: period === pp ? "#fff" : th.sub, cursor: "pointer", textTransform: "capitalize" }}>{pp}</button>)}
        </div>}
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button type="button" aria-label="earlier" onClick={() => shift(-1)} style={{ font: "inherit", padding: "5px 10px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, cursor: "pointer", color: th.text }}>{"‹"}</button>
          <span data-period-label style={{ fontWeight: 600, fontSize: 12.5, minWidth: 130, textAlign: "center", color: th.text }}>{label}</span>
          <button type="button" aria-label="later" onClick={() => shift(1)} style={{ font: "inherit", padding: "5px 10px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, cursor: "pointer", color: th.text }}>{"›"}</button>
        </div>
      </div>

      {health !== undefined && <SourcesBanner th={th} health={health} reporting={k.live} />}
      <CollectionBanner th={th} collection={collection} />
      {view === "files" && <Integration360Files t={th} summary={filesSummary} days={fdays} onDays={(d) => go({ fdays: d === 31 ? null : d })} />}
      {view === "cost" && <Integration360Cost t={th} report={costReport} days={cdays} onDays={(d) => go({ cdays: d === 31 ? null : d })} />}
      {view === "evidence" && <Integration360Evidence t={th} evidence={evidence} mdUrl={integration360Api.evidenceUrl(end)} />}
      {view === "time" && q.mode === "data" && <Integration360DataPoint t={t || {}} date={end} datasetId={q.ds || null} keyTextIn={q.k || ""} dmode={q.dm || "record"} onPick={({ ds, k, end: bd, dm }) => go({ ds, k, ...(bd ? { end: bd } : {}), ...(dm !== undefined ? { dm: dm === "record" ? null : dm } : {}) })} onOpenNight={({ date: bd, as_of }) => go({ mode: null, period: "day", end: bd, as_of: as_of || null, ds: q.ds, k: q.k })} initial={datapointInit} />}
      {view === "time" && q.mode !== "data" && <Integration360TimeTravelAll t={t || {}} date={end} period={period} timelines={timelinesAll} range={rangeAll} hist={hist} corrections={correctionsTime} calendar={calendarAll} pipelines={pipelines} today={today instanceof Date ? today.toISOString().slice(0, 19) : String(today || "")} asOf={q.as_of} onAsOf={(m) => go({ as_of: m })} onOpen={(pid, bd) => go({ view: null, as_of: null, p: pid, tab: "time", td: bd })} onDay={(bd) => go({ period: "day", end: bd, as_of: null })} />}
      {view === "reconcile" && <Integration360Reconcile period={period} periodData={reconPeriod} onDay={(bd) => go({ period: "day", end: bd })} canOpen={(bd) => allDates.includes(bd)} t={th} corrections={correctionsAll} hist={hist} days={rdays} date={end} recon={reconAll} rules={rulesAll} onDays={(d) => go({ rdays: d === 31 ? null : d })} onOpen={(pid, bd) => go({ view: null, rdays: null, p: pid, d: bd })} onDate={(bd) => go({ end: bd })} pipelines={pipelines} view={q.rv === "table" ? "table" : "visual"} onView={(v) => go({ rv: v === "table" ? "table" : null })} />}
      {view === "pipelines" && <>

      {results && (
        <div data-search-results style={{ marginTop: 12, border: `1px solid ${th.border}`, borderRadius: 10, background: th.panel, overflow: "hidden" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", padding: "9px 14px", borderBottom: `1px solid ${th.border}` }}><b style={{ fontSize: 12.5, color: th.text }}>Results for "{q.q}"</b><span style={{ fontSize: 11, color: th.sub }}>{results.pipelines.length} pipelines · {results.runs.length} runs · {results.cases.length} findings and columns</span><span role="button" tabIndex={0} onClick={() => { setText(""); go({ q: null }); }} style={{ marginLeft: "auto", fontSize: 11, color: BLUE, cursor: "pointer" }}>clear</span></div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 1, background: th.border }}>
            <div style={{ padding: "10px 14px", background: th.panel }}>{results.pipelines.length === 0 && <div style={{ fontSize: 11.5, color: th.sub }}>no pipeline</div>}{results.pipelines.map((pp) => <div key={pp.id} role="link" tabIndex={0} onClick={() => go({ p: pp.id, q: null })} style={{ fontSize: 12, padding: "4px 0", cursor: "pointer", color: BLUE, display: "flex", gap: 8, alignItems: "center" }}><Dot status={statusOf(pp)} /> {pp.name} <span style={{ color: th.sub, fontFamily: MONO, fontSize: 10.5 }}>{pp.dag_id}</span></div>)}</div>
            <div style={{ padding: "10px 14px", background: th.panel }}>{results.runs.length === 0 && <div style={{ fontSize: 11.5, color: th.sub }}>no run</div>}{results.runs.map(({ p: pp, r }) => <div key={pp.id + r.business_date} role="link" tabIndex={0} onClick={() => go({ p: pp.id, d: r.business_date, q: null })} style={{ fontSize: 12, padding: "4px 0", cursor: "pointer", color: BLUE, display: "flex", gap: 8, alignItems: "center" }}><Dot status={r.status} /> {pp.name} <span style={{ fontFamily: MONO, fontSize: 10.5, color: th.sub }}>{r.business_date}{r.error_code ? ` · ${r.error_code}` : ""}</span></div>)}</div>
            <div style={{ padding: "10px 14px", background: th.panel }}>{results.cases.length === 0 && <div style={{ fontSize: 11.5, color: th.sub }}>no finding</div>}{results.cases.map(({ p: pp, c }) => <div key={pp.id + c.id} role="link" tabIndex={0} onClick={() => go({ p: pp.id, d: (hist[pp.id] || []).slice().reverse().find((r) => (r.cases || []).includes(c.id))?.business_date || null, q: null })} style={{ fontSize: 12, padding: "4px 0", cursor: "pointer", color: BLUE }}><span style={{ fontFamily: MONO, fontSize: 10.5, color: c.status === "info" ? th.sub : RED }}>{c.rule}</span> <span style={{ color: th.sub }}>· {pp.name}</span></div>)}</div>
          </div>
        </div>)}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
        <span style={{ fontSize: 10.5, color: th.sub, fontWeight: 700 }}>Channel</span>
        {pill(!q.ch, "All", () => go({ ch: null }))}{CHANNEL_ORDER.map((c) => pill(q.ch === c, CHANNELS[c].name, () => go({ ch: c }), c))}
        <span style={{ width: 1, height: 18, background: th.border, margin: "0 4px" }} />
        <span style={{ fontSize: 10.5, color: th.sub, fontWeight: 700 }}>Domain</span>
        {pill(!q.dom, "All", () => go({ dom: null }))}{pill(q.dom === "Accounting", "Accounting", () => go({ dom: "Accounting" }))}{pill(q.dom === "Non-accounting", "Non-accounting", () => go({ dom: "Non-accounting" }))}
      </div>

      <div data-kpis style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0,1fr))", gap: 10, marginTop: 12 }}>
        {tile("Pipelines", k.pipelines, `${k.live} live · ${k.planned} not yet`)}
        {tile(period === "day" ? "Runs today" : `Runs this ${period}`, k.runs, `${k.dates} business date${k.dates === 1 ? "" : "s"}`)}
        {tile("Failed runs", k.failed, `${k.failedPct}% of runs`, k.failed ? RED : null)}
        {tile("Dates still open", k.late, k.lateLatest ? `latest ${fmtDay(k.lateLatest)}` : "every date closed", k.late ? AMBER : null)}
        {tile("Bad records", k.bad.toLocaleString(), "held with a reason, nothing dropped")}
        {tile("Red to green", k.failed ? "2 h 10 min" : "n/a", k.failed ? "median" : "no failures in the period")}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "flex-start", marginTop: 12 }}>
        <div data-attention style={{ flex: "1 1 400px", minWidth: 0, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "10px 14px", borderBottom: `1px solid ${th.border}` }}><b style={{ fontSize: 12.5, color: th.text }}>Needs attention</b><span style={{ fontSize: 11, color: th.sub }}>red and amber in the period, newest first</span></div>
          {att.length === 0 && <div style={{ padding: "12px 14px", fontSize: 12, color: TEAL, fontWeight: 600 }}>Nothing. Every pipeline on its path for the period.</div>}
          {att.map(({ p: pp, r, reason }) => (
            <div key={pp.id + r.business_date} role="link" tabIndex={0} onClick={() => go({ p: pp.id, d: r.business_date })} style={{ display: "grid", gridTemplateColumns: "10px 1fr auto", gap: 10, alignItems: "start", padding: "9px 14px", borderBottom: `1px solid ${th.border}`, cursor: "pointer" }}>
              <span style={{ marginTop: 4 }}><Dot status={r.status} /></span>
              <span><b style={{ fontSize: 12.5, color: th.text }}>{pp.name}</b> <span style={{ fontSize: 10.5, color: th.sub }}>{CHANNELS[pp.channel].name} · {pp.domain}</span>{pp.live === false && <span data-demo-item style={{ marginLeft: 6, fontSize: 9, fontWeight: 800, letterSpacing: 0.5, padding: "1px 6px", borderRadius: 999, background: "#eef2f7", color: MUTE }}>DEMO</span>}<div style={{ fontSize: 11.5, color: th.sub, marginTop: 2 }}>{reason}</div></span>
              <span style={{ fontFamily: MONO, fontSize: 11, color: th.sub }}>{fmtDay(r.business_date)}</span>
            </div>))}
        </div>
        <div data-board style={{ flex: "1 1 300px", minWidth: 0, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "10px 14px", borderBottom: `1px solid ${th.border}` }}><b style={{ fontSize: 12.5, color: th.text }}>Business date {fmtDay(board.date)}</b><span style={{ fontSize: 11, fontWeight: 700, color: board.open ? AMBER : TEAL }}>{board.open ? `open · ${board.in} of ${board.total} pipelines in` : `closed · ${board.in} of ${board.total}`}</span></div>
          <div style={{ padding: "10px 14px", display: "grid", gap: 6, fontSize: 12 }}>
            {board.channels.filter((c) => c.total).map((c) => (
              <React.Fragment key={c.ch}>
                <div style={{ display: "flex", justifyContent: "space-between", color: th.text }}><span>{CHANNELS[c.ch].name}</span><span style={{ fontFamily: MONO }}>{c.in} / {c.total}</span></div>
                <div style={{ height: 6, background: th.bg, borderRadius: 3 }}><div style={{ width: `${Math.round(c.in / c.total * 100)}%`, height: 6, background: c.in === c.total ? TEAL : RED, borderRadius: 3 }} /></div>
              </React.Fragment>))}
            {board.outstanding.length > 0 && <div style={{ fontSize: 11, color: th.sub, marginTop: 4 }}>Outstanding: {board.outstanding.join(" · ")}</div>}
          </div>
        </div>
      </div>

      <div data-grid style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "10px 14px", borderBottom: `1px solid ${th.border}`, flexWrap: "wrap" }}><b style={{ fontSize: 12.5, color: th.text }}>Every pipeline, every business date</b><span style={{ fontSize: 11, color: th.sub }}>click a cell to open that run, a name to open the pipeline</span>
          <span style={{ marginLeft: "auto", display: "flex", gap: 12, fontSize: 10.5, color: th.sub }}>{[["green", "healthy"], ["amber", "warning or late"], ["red", "failed"], ["none", "no run"], ["demo", "demo: channel in development"]].map(([s, w]) => <span key={s}><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 9, background: CELL[s], verticalAlign: -1, marginRight: 4 }} />{w}</span>)}</span></div>
        <div style={{ overflowX: "auto" }}>
          <div style={{ minWidth: 820, padding: "6px 14px 12px", display: "grid", gridTemplateColumns: "230px 1fr" }}>
            <div />
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${dates.length}, minmax(0,1fr))`, gap: 3, fontFamily: MONO, fontSize: 9.5, color: th.sub, textAlign: "center", paddingBottom: 4 }}>{dates.map((d) => <span key={d}>{Number(d.slice(8))}</span>)}</div>
            {rows.map(({ p: pp, cells }) => (
              <React.Fragment key={pp.id}>
                <div role="link" tabIndex={0} onClick={() => go({ p: pp.id })} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0", borderTop: `1px solid ${th.bg}`, cursor: "pointer", fontSize: 12 }}><span style={{ fontSize: 9.5, fontWeight: 700, color: th.sub, width: 56 }}>{CHANNELS[pp.channel].name.replace("Inbound Files", "File").replace("Outbound File", "Out")}</span><span style={{ fontWeight: 600, color: th.text }}>{pp.name}</span></div>
                <div style={{ display: "grid", gridTemplateColumns: `repeat(${dates.length}, minmax(0,1fr))`, gap: 3, alignItems: "center", borderTop: `1px solid ${th.bg}` }}>
                  {cells.map((c) => <span key={c.business_date} role="link" tabIndex={0} title={`${pp.name} · ${c.business_date} · ${STATUS_WORD[c.status] || "no run"}${pp.live === false ? " · demo" : ""}`} onClick={() => c.status !== "none" && c.status !== "planned" && go({ p: pp.id, d: c.business_date })} data-cell={c.status} data-demo={pp.live === false ? "true" : undefined} style={{ display: "block", height: 16, borderRadius: 4, background: CELL[c.status] || CELL.none, opacity: pp.live === false ? 0.45 : 1, cursor: c.status === "none" || c.status === "planned" ? "default" : "pointer" }} />)}
                </div>
              </React.Fragment>))}
          </div>
        </div>
      </div>
      </>}
    </div>);
}

/* ------------------------------------------------------------------ level 2: pipeline */
/** The files for a pipeline and date: the reconciliation rows (promised, loaded, staged, held, passed, merged, landed) and the
 * exceptions (quarantined or failed files with their code and detail, held rows with their reasons). Read live from the control
 * schema through the service, so they show whether or not the date was collected. null until they answer. */
function useFiles(p, date, filesInit, want) {
  const key = `${p.dag_id}:${date}`;
  const [files, setFiles] = useState(filesInit ? filesInit[key] || null : null);
  useEffect(() => {
    if (!want || !p.dag_id || !date || files || filesInit) return;
    Promise.all([integration360Api.recon(date, p.id).catch(() => ({ rows: [] })), integration360Api.exceptions(date).catch(() => ({ exceptions: [] }))])
      .then(([r, e]) => setFiles({ business_date: date, rows: (r.rows || []).filter((x) => !x.pipeline_id || x.pipeline_id === p.id), exceptions: (e.exceptions || []).filter((x) => !x.dag_id || x.dag_id === p.dag_id), available: true }))
      .catch(() => setFiles({ business_date: date, rows: [], exceptions: [], available: false }));
  }, [want, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return files;
}

/** What the files did for a date: one row per interface with the counts along the pipeline, and under it every exception with its code, detail, meaning and what to do. */
function FilesPanel({ th, files, date, title }) {
  const n = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString());
  const rows = (files && files.rows) || [], exc = (files && files.exceptions) || [];
  const bad = rows.filter((r) => r.ok === false).length, waiting = rows.filter((r) => /NOT ARRIVED/.test(String(r.status || ""))).length;
  const tone = (st) => (/QUARANTINED|FAILED/.test(String(st || "")) ? RED : /NOT ARRIVED/.test(String(st || "")) ? "#b8800f" : /ARCHIVED|ACCEPTED|HELD/.test(String(st || "")) ? (st === "HELD" ? "#b8800f" : TEAL) : th.sub);
  return (
    <div data-files-panel={files ? (bad || exc.length ? "exceptions" : "clean") : "loading"} style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px 12px" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
        <b style={{ fontSize: 12.5, color: th.text }}>{title || "Files and exceptions"}</b>
        <span>business date <b style={{ fontFamily: MONO, color: th.text }}>{date}</b> · from the file registry, the staging DQ flags, stage 2 and the marts, read now</span>
        {files && rows.length > 0 && <span style={{ marginLeft: "auto" }}>{rows.length} interfaces · <b style={{ color: bad ? RED : waiting ? "#b8800f" : TEAL }}>{bad ? `${bad} with a gap` : waiting ? `${waiting} not arrived yet` : "all reconciled"}</b>{exc.length ? <> · <b style={{ color: RED }}>{exc.length} exception{exc.length > 1 ? "s" : ""}</b></> : null}</span>}
      </div>
      {!files && <div style={{ fontSize: 11.5, color: th.sub, marginTop: 6 }}>reading the registry…</div>}
      {files && files.available === false && <div style={{ fontSize: 11.5, color: th.sub, marginTop: 6 }}>the service did not answer; connect the control schema in Integration 360 - Admin</div>}
      {files && files.available !== false && rows.length === 0 && <div style={{ fontSize: 11.5, color: th.sub, marginTop: 6 }}>no file registry row for this pipeline's interfaces on this date: the files have not arrived, or the control connection is not configured</div>}
      {rows.length > 0 && (
        <table data-recon-rows style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, marginTop: 8 }}>
          <thead><tr style={{ color: th.sub, textAlign: "left" }}>{["Interface", "Status", "Promised", "Loaded", "Staged", "Held", "Passed", "Merged", "Landed", "Gap"].map((h) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}` }}>{h}</th>)}</tr></thead>
          <tbody>{pipelineGroups(rows).map((g) => <React.Fragment key={g.key}>{g.rows.map((r, i) => <tr key={i} data-recon={r.interface}>
            <td style={{ padding: "4px 8px", fontFamily: MONO, color: th.text }}>{r.interface}</td>
            <td style={{ padding: "4px 8px", fontWeight: 700, color: tone(r.status) }}>{r.status || ""}</td>
            {[...FILE_STAGES, ...PIPE_STAGES].map((k) => <td key={k} style={{ padding: "4px 8px", fontFamily: MONO, color: k === "held" && g.outbound && r.held ? RED : th.text }}>{g.outbound || FILE_STAGES.includes(k) ? n(r[k]) : ""}</td>)}
            <td style={{ padding: "4px 8px", fontFamily: MONO, color: r.load_gap ? RED : th.sub }}>{n(r.load_gap)}</td>
          </tr>)}
          {g.whole && <tr data-recon-whole={g.key} style={{ fontWeight: 700, borderTop: `1px solid ${th.border}` }}>
            <td colSpan={4} style={{ padding: "4px 8px", color: th.sub }}>whole pipeline{reachNote(g.whole) ? ` · ${reachNote(g.whole)}` : ""}</td>
            {PIPE_STAGES.map((k) => <td key={k} style={{ padding: "4px 8px", fontFamily: MONO, color: k === "held" && g.whole.held ? RED : g.whole[k] != null && reachNote(g.whole, k) ? "#b8800f" : th.text }}>{n(g.whole[k])}</td>)}<td />
          </tr>}</React.Fragment>)}</tbody>
        </table>)}
      {exc.length > 0 && (
        <table data-exceptions style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, marginTop: 10 }}>
          <thead><tr style={{ color: th.sub, textAlign: "left" }}>{["Class", "Where", "Status", "Code", "Rows", "Detail", "Meaning", "What to do"].map((h) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}` }}>{h}</th>)}</tr></thead>
          <tbody>{exc.map((e, i) => <tr key={i} data-exception={e.code || ""}>
            <td style={{ padding: "4px 8px" }}><Chip bg={e.cls === "reject" || e.cls === "technical" ? "#fae0e2" : "#fdf1d8"} fg={e.cls === "reject" || e.cls === "technical" ? RED : "#b8800f"}>{e.cls}</Chip></td>
            <td style={{ padding: "4px 8px", fontFamily: MONO, color: th.text }}>{e.what}</td>
            <td style={{ padding: "4px 8px", fontWeight: 700, color: tone(e.status) }}>{e.status}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO, color: RED }}>{e.code || ""}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO }}>{n(e.count)}</td>
            <td style={{ padding: "4px 8px", color: th.text }}>{e.detail || ""}</td>
            <td style={{ padding: "4px 8px", color: th.sub }}>{e.meaning || ""}</td>
            <td style={{ padding: "4px 8px", color: th.text }}>{e.fix || ""}</td>
          </tr>)}</tbody>
        </table>)}
    </div>);
}

/** The backfills and corrections Integration 360 saw on one business date of one pipeline: which file, from what to what, and the reruns. */
function CorrectionsPanel({ th, p, date, initial }) {
  const [rows, setRows] = useState(initial === undefined ? null : initial);
  useEffect(() => {
    if (initial !== undefined || !p.dag_id) return;
    integration360Api.corrections(p.dag_id, date).then((r) => setRows(r.corrections || [])).catch(() => setRows([]));
  }, [p.dag_id, date]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!rows || !rows.length) return null;
  const KIND = { corrected_file: ["corrected file", "#5b3fa6", "#e8e4f7"], reloaded: ["reloaded", "#5b3fa6", "#e8e4f7"], regressed: ["regressed", RED, "#fae0e2"], rerun: ["rerun", "#b8800f", "#fdf1d8"], backfill: ["backfill run", "#b8800f", "#fdf1d8"], restated: ["restated data", "#1168bd", "#e3eefb"], restated_by: ["rewritten later", "#1168bd", "#e3eefb"] };
  const when = (v) => String(v || "").replace("T", " ").slice(0, 16);
  return (
    <div data-corrections={rows.length} style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderLeft: "4px solid #5b3fa6", borderRadius: 10, padding: "10px 14px 12px" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
        <b style={{ fontSize: 12.5, color: th.text }}>Backfill and corrections on this date</b>
        <span>{rows.length} change{rows.length > 1 ? "s" : ""} seen since the date was first observed · a corrected file is the registry row changing; restated data is this date's load rewriting records of earlier dates</span>
      </div>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, marginTop: 8 }}>
        <thead><tr style={{ color: th.sub, textAlign: "left" }}>{["Kind", "File", "Before", "After", "Retries", "Rows", "Seen", "What changed"].map((h) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}` }}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((c) => { const k = KIND[c.kind] || [c.kind, th.text, "#eef2f6"]; return (
          <tr key={c.correction_key} data-correction={c.kind}>
            <td style={{ padding: "4px 8px" }}><Chip bg={k[2]} fg={k[1]}>{k[0]}</Chip></td>
            <td style={{ padding: "4px 8px", fontFamily: MONO, color: th.text }}>{c.file_name || (c.run_key ? String(c.run_key).split(":").slice(1).join(":") : "")}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO, color: /QUARANTINED|FAILED|failed/.test(String(c.before_status)) ? RED : th.text }}>{c.before_status || ""}{c.before_error_code ? ` (${c.before_error_code})` : ""}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO, color: /ARCHIVED|success/.test(String(c.after_status)) ? TEAL : RED }}>{c.after_status || ""}{c.after_error_code ? ` (${c.after_error_code})` : ""}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO }}>{c.before_retry != null && c.after_retry != null && c.before_retry !== c.after_retry ? `${c.before_retry} → ${c.after_retry}` : ""}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO }}>{c.before_rows != null || c.after_rows != null ? `${c.before_rows == null ? "" : Number(c.before_rows).toLocaleString()} → ${c.after_rows == null ? "" : Number(c.after_rows).toLocaleString()}` : ""}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO, color: th.sub }}>{when(c.detected_at)}</td>
            <td style={{ padding: "4px 8px", color: th.text }}>{c.detail || ""}</td>
          </tr>); })}</tbody>
      </table>
    </div>);
}

/** The deployed DAG from Integration 360 for a pipeline and business date; null until it answers, {available:false} when Airflow is not connected. */
function useLiveDag(p, date, dagInit, want) {
  const [dag, setDag] = useState(dagInit && p.dag_id ? dagInit[p.dag_id] || null : null);
  useEffect(() => {
    if (!want || !p.dag_id || dag || dagInit) return;
    integration360Api.dag(p.dag_id, date ? { business_date: date } : {}).then((d) => setDag(d && d.available ? d : { available: false, reason: d && d.reason })).catch(() => setDag({ available: false }));
  }, [want, p.dag_id, date]); // eslint-disable-line react-hooks/exhaustive-deps
  return dag;
}

/** Time travel on a pipeline and date: the timeline from Integration 360, re-read when the moment or the comparison changes. */
const TIMELINE_WAIT_MS = 90000;
function useTimeline(p, date, asOf, compare, timelineInit, want) {
  const key = `${p.dag_id}:${date}:${asOf || ""}:${compare || ""}`;
  const [tl, setTl] = useState(timelineInit ? timelineInit[`${p.dag_id}:${date}`] || null : null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!want || !p.dag_id || !date || timelineInit) return;
    setTl(null);
    const ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = setTimeout(() => ctl && ctl.abort(), TIMELINE_WAIT_MS);
    // by pipeline id: eleven file pipelines share one ingestion DAG, and the service resolves either
    integration360Api.timeline(p.id, date, { as_of: asOf, compare }, ctl ? { signal: ctl.signal } : {})
      .then(setTl)
      .catch((e) => setTl({ error: e && e.name === "AbortError"
        ? `the service did not answer within ${TIMELINE_WAIT_MS / 1000} s: it is waiting on a source, usually the Airflow metadata database; check the service log for "timeline slow"`
        : String(e && e.message || "the service did not answer").replace(/^\d{3}\s*/, "") }))
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); if (ctl) ctl.abort(); };
  }, [want, key, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  return [tl, () => setTries((n) => n + 1)];
}

function useModels(p, tab, date, modelsInit, modelInit, name) {
  const [models, setModels] = useState(modelsInit && p.dag_id ? modelsInit[p.dag_id] || null : null);
  const [model, setModel] = useState(modelInit && name ? modelInit[`${p.dag_id}:${name}`] || null : null);
  useEffect(() => {
    if (tab !== "models" || !p.dag_id || models || modelsInit) return;
    integration360Api.models(p.dag_id, date ? { business_date: date } : {}).then(setModels).catch((e) => setModels({ available: false, reason: String(e && e.message || e), models: [], layers: [] }));
  }, [tab, p.dag_id, date]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (tab !== "models" || !p.dag_id || !name || modelInit) { if (!name) setModel(null); return; }
    setModel(null);
    integration360Api.model(p.dag_id, name, date ? { business_date: date } : {}).then(setModel).catch((e) => setModel({ error: String(e && e.message || e), columns: [] }));
  }, [tab, p.dag_id, name, date]); // eslint-disable-line react-hooks/exhaustive-deps
  return { models, model: name ? model : null };
}

/** A table opened from the Models tab that this pipeline's graph does not hold: that model's own graph, and what the manifest says it reads. */
function useTableLineage(p, base, lt, m, date, lineageInit, modelInit) {
  const name = m || (lt ? lt.split(":").slice(1).join(":") : null), key = `${p.dag_id}:${name}`;
  const missing = !!(base && base.available && lt && lt !== "all" && !tableKey(base, lt));
  const [got, setGot] = useState(lineageInit && missing ? { key, graph: lineageInit[key] || null, model: (modelInit && modelInit[key]) || null } : null);
  useEffect(() => {
    if (!missing || lineageInit) return undefined;
    let on = true;
    const none = () => null, q = date ? { business_date: date } : {};
    integration360Api.model(p.dag_id, name, q).catch(none).then((model) => integration360Api.lineage(p.dag_id, { ...q, model: (model && model.name) || name }).catch(none).then((graph) => { if (on) setGot({ key, graph, model }); }));
    return () => { on = false; };
  }, [missing, key, date]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!missing) return null;
  const mine = got && got.key === key ? got : null;
  return { table: lt.split(":").slice(1).join(":"), reading: !mine, graph: mine && mine.graph && tableKey(mine.graph, lt) ? mine.graph : null, model: mine && mine.model };
}

/** Says why the picture is not this pipeline's, and at table level what the model reads and feeds. */
function OtherTable({ th, p, other, go }) {
  const d = other.model, link = (x) => <button key={x} type="button" onClick={() => go({ tab: "models", m: x, lt: null })} style={{ font: "inherit", fontFamily: MONO, border: 0, background: "none", color: TEAL, cursor: "pointer", padding: "0 6px 0 0" }}>{x}</button>;
  const linked = other.graph && other.graph.edges.length > 0;
  return (
    <div data-other-table={other.graph ? "drawn" : other.reading ? "reading" : "none"} style={{ border: `1px solid ${th.border}`, borderLeft: `4px solid ${AMBER}`, borderRadius: 8, background: th.panel, padding: "9px 12px", marginBottom: 8, fontSize: 12, lineHeight: 1.55, color: th.text }}>
      <b style={{ fontFamily: MONO }}>{other.table}</b> is in the dbt project, but no column link connects it to the {p.name} tables.{" "}
      {other.reading ? "Reading its own lineage…" : linked ? "Its own lineage is drawn below." : other.graph ? "No column link was found for it, so only its columns are drawn below." : `Its columns could not be traced, so there is nothing to draw for it. The ${p.name} lineage is below.`}
      {!other.reading && d && d.unresolved ? <div>Why: {d.unresolved}.</div> : null}
      {d && (d.reads || []).length ? <div>Reads: {d.reads.map(link)}</div> : null}
      {d && (d.read_by || []).length ? <div>Read by: {d.read_by.map(link)}</div> : null}
      {!other.reading && !d && !other.graph ? <div>The dbt manifest Integration 360 read does not name this table.</div> : null}
      <button type="button" onClick={() => go({ lt: null, m: null })} style={{ font: "inherit", fontSize: 11.5, border: 0, background: "none", color: BLUE, cursor: "pointer", padding: 0, marginTop: 2 }}>show only the {p.name} lineage</button>
    </div>);
}

function PipelineLevel({ t, th, p, tab, hist, allDates, live, findings, setFindings, go, crumbs, lineageInit, dagInit, filesInit, timelineInit, modelsInit, modelInit, q }) {
  const view = useMemo(() => pipelineView(p), [p]);
  const ttDate = (q && q.td && allDates.includes(q.td)) ? q.td : allDates[allDates.length - 1];
  const [timelineData, retryTimeline] = useTimeline(p, ttDate, q && q.as_of, q && q.cmp, timelineInit, tab === "time");
  const dag = useLiveDag(p, null, dagInit, tab === "about");
  const filesDate = allDates[allDates.length - 1];
  const files = useFiles(p, filesDate, filesInit, tab === "files" && p.channel === "file");
  // the live column lineage from Integration 360: the manifest's edges with the day's held rows, failing tests, file state and drift on the columns
  const modelsData = useModels(p, tab, hist[p.id] && hist[p.id].length ? hist[p.id][hist[p.id].length - 1].business_date : null, modelsInit, modelInit, q && q.m);
  const [lineage, setLineage] = useState(lineageInit && p.dag_id ? lineageInit[p.dag_id] || null : null);
  // the last date with files: a date whose files are not due yet would mark every one of them as a problem
  const own = (hist[p.id] || []).filter((r) => r.status && r.status !== "none" && !r.illustrative);
  const lineageDate = lastFileDate(hist, allDates[allDates.length - 1], [p]) || (own.length ? own[own.length - 1].business_date : null);
  useEffect(() => {
    if (tab !== "lineage" || !p.dag_id || lineageInit) return undefined;
    let on = true;
    setLineage(null);
    // by pipeline: eleven of them share one ingestion DAG, and the DAG alone answers with the first one's models
    integration360Api.lineage(p.dag_id, { pipeline: p.id, ...(lineageDate ? { business_date: lineageDate } : {}) }).then((g) => { if (on) setLineage(g && g.available && g.nodes && g.nodes.length ? g : { available: false }); }).catch(() => { if (on) setLineage({ available: false }); });
    return () => { on = false; };
  }, [tab, p.id, lineageDate]); // eslint-disable-line react-hooks/exhaustive-deps
  const other = useTableLineage(p, tab === "lineage" ? lineage : null, q && q.lt, q && q.m, lineageDate, lineageInit, modelInit);
  const drawn = (other && other.graph) || lineage;
  const rows = (hist[p.id] || []).slice(-20);
  const L = live ? ((live.pipelines || {})[p.id] || (live.dags && p.dag_id ? live.dags[p.dag_id] : null)) : null;
  const status = L ? L.status : rows[rows.length - 1] ? (rows[rows.length - 1].status === "none" ? statusOf(p) : rows[rows.length - 1].status) : statusOf(p);
  const [filter, setFilter] = useState("all");
  const shown = rows.slice().reverse().filter((r) => filter === "all" ? true : filter === "failed" ? r.status === "red" : filter === "bad" ? (r.bad_rows || 0) > 0 : r.note);
  const maxDur = Math.max(1, ...rows.map((r) => r.duration_s || 0)), maxBad = Math.max(1, ...rows.map((r) => r.bad_rows || 0));
  const tabBtn = (k, label) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => go({ tab: k })} style={{ font: "inherit", fontSize: 12.5, fontWeight: tab === k ? 700 : 600, padding: "9px 16px", border: 0, background: "none", color: tab === k ? th.text : th.sub, borderBottom: `2px solid ${tab === k ? NAVY : "transparent"}`, cursor: "pointer" }}>{label}</button>;
  const latest = rows[rows.length - 1];
  return (
    <div data-level="pipe">
      {crumbs}
      <div style={{ marginTop: 10 }}><PipelineHeader t={t} p={p} status={status} L={L} /></div>
      <div data-history-strip style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "12px 16px 14px", display: "grid", gridTemplateColumns: "1.4fr 1fr 1fr", gap: 18 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}><b style={{ fontSize: 12.5, color: th.text }}>Last {rows.length} business dates</b><span style={{ fontSize: 11, color: th.sub }}>click a dot to open that run</span></div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${rows.length}, minmax(0,1fr))`, gap: 4, marginTop: 10 }}>
            {rows.map((r) => <span key={r.business_date} role="link" tabIndex={0} title={`${r.business_date} · ${STATUS_WORD[r.status] || "no run"}`} onClick={() => r.status !== "none" && go({ d: r.business_date })} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, cursor: "pointer" }}><span style={{ width: 13, height: 13, borderRadius: 13, background: CELL[r.status] || CELL.none, border: r.status === "red" ? `2px solid #fae0e2` : "2px solid transparent" }} /><span style={{ fontFamily: MONO, fontSize: 9, color: th.sub }}>{Number(r.business_date.slice(8))}</span></span>)}
          </div>
          <div style={{ fontSize: 11, color: th.sub, marginTop: 8 }}>{rows.filter((r) => r.status === "green").length} healthy · {rows.filter((r) => r.status === "red").length} failed · {rows.filter((r) => r.status === "amber").length} warning</div>
        </div>
        <div style={{ minWidth: 0 }}>
          <b style={{ fontSize: 12.5, color: th.text }}>Run duration</b>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${rows.length}, minmax(0,1fr))`, gap: 3, alignItems: "end", height: 54, marginTop: 10 }}>{rows.map((r) => {
            const tot = r.duration_s || 0, ing = r.ingestion_s != null && r.transformation_s != null ? r.ingestion_s : tot, tr = r.ingestion_s != null && r.transformation_s != null ? r.transformation_s : 0;
            return <span key={r.business_date} title={`${r.business_date} · ${fmtDur(tot)}${stageText(r) ? " " + stageText(r) : ""}`} style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", height: "100%", minWidth: 0 }}>
              {tr > 0 && <span style={{ display: "block", height: `${Math.max(2, (tr / maxDur) * 54)}px`, background: BLUE, borderRadius: "2px 2px 0 0" }} />}
              <span style={{ display: "block", height: `${Math.max(2, (ing / maxDur) * 54)}px`, background: tot ? NAVY : "#e6ebef", borderRadius: tr > 0 ? 0 : "2px 2px 0 0" }} />
            </span>; })}</div>
          <div style={{ fontSize: 11, color: th.sub, marginTop: 6 }}>latest {fmtDur(latest && latest.duration_s)}{latest && stageText(latest) ? ` ${stageText(latest)}` : ""}{rows.some((r) => r.ingestion_s != null || r.transformation_s != null) ? <span data-stage-legend style={{ marginLeft: 8 }}><span style={{ display: "inline-block", width: 8, height: 8, background: NAVY, marginRight: 4 }} />ingestion <span style={{ display: "inline-block", width: 8, height: 8, background: BLUE, margin: "0 4px 0 8px" }} />transformation</span> : null}</div>
        </div>
        <div style={{ minWidth: 0 }}>
          <b style={{ fontSize: 12.5, color: th.text }}>Bad records</b>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${rows.length}, minmax(0,1fr))`, gap: 3, alignItems: "end", height: 54, marginTop: 10 }}>{rows.map((r) => <span key={r.business_date} style={{ display: "block", height: `${Math.max(3, Math.round((r.bad_rows || 0) / maxBad * 54))}px`, background: (r.bad_rows || 0) > 0 ? RED : th.border, borderRadius: "2px 2px 0 0" }} />)}</div>
          <div style={{ fontSize: 11, color: th.sub, marginTop: 6 }}>{rows.reduce((a, r) => a + (r.bad_rows || 0), 0).toLocaleString()} held over the period</div>
        </div>
      </div>

      <div style={{ display: "flex", borderBottom: `1px solid ${th.border}`, marginTop: 12 }}>
        <button type="button" onClick={() => latest && go({ d: latest.business_date })} style={{ font: "inherit", fontSize: 12.5, fontWeight: 600, padding: "9px 16px", border: 0, background: "none", color: th.sub, borderBottom: "2px solid transparent", cursor: "pointer" }}>Latest run</button>
        {tabBtn("history", "History")}{p.channel === "file" && tabBtn("files", "Files")}{tabBtn("models", "Models")}{tabBtn("lineage", "Lineage")}{tabBtn("time", "Time travel")}{tabBtn("about", "About")}
      </div>

      {tab === "models" && <Integration360Models t={th} models={modelsData.models} model={modelsData.model} onOpen={(name) => go({ m: name })} onBack={() => go({ m: null })} onColumn={() => go({ tab: "lineage" })}
        onLineage={(stage, table) => go({ tab: "lineage", lt: `${stage}:${table}` })} view={q && q.mv === "table" ? "table" : "layers"} onView={(v) => go({ mv: v === "table" ? "table" : null })} layer={q && q.ml} onLayer={(st) => go({ ml: st, m: null })} />}

      {tab === "files" && <FilesPanel th={th} files={files} date={filesDate} title={`${p.name}: the files on the latest business date`} />}
      {tab === "time" && (
        <div data-time-tab>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, fontSize: 11.5, color: th.sub }}>
            <span>Business date</span>
            <select value={ttDate} onChange={(e) => go({ td: e.target.value, as_of: null, cmp: null })} aria-label="business date" style={{ font: "inherit", fontSize: 11.5, padding: "3px 6px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: th.text, fontFamily: MONO }}>
              {allDates.slice().reverse().map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
          <Integration360TimeTravel t={th} p={p} date={ttDate} timeline={timelineData} onRetry={retryTimeline} asOf={q && q.as_of} onAsOf={(m) => go({ as_of: m })} compare={q && q.cmp} onCompare={(m) => go({ cmp: m })} />
        </div>)}
      {tab === "history" && (
        <div data-history style={{ background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, overflow: "hidden", marginTop: 10 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", padding: "9px 14px", borderBottom: `1px solid ${th.border}`, flexWrap: "wrap" }}>
            <span style={{ fontSize: 10.5, color: th.sub, fontWeight: 700 }}>Show</span>
            {[["all", "All runs"], ["failed", "Failed only"], ["bad", "With bad records"], ["note", "With a note"]].map(([k, l]) => <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} style={{ font: "inherit", fontSize: 11.5, fontWeight: filter === k ? 700 : 500, padding: "4px 11px", borderRadius: 999, border: `1px solid ${filter === k ? NAVY : th.border}`, background: filter === k ? NAVY : th.panel, color: filter === k ? "#fff" : th.text, cursor: "pointer" }}>{l}</button>)}
            <span style={{ marginLeft: "auto", fontSize: 11, color: th.sub }}>{shown.length} of {rows.length} runs</span>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", minWidth: 860, borderCollapse: "collapse", fontSize: 12 }}>
              <thead><tr style={{ textAlign: "left", color: th.sub, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.4 }}>{["Business date", "State", "Duration", "Failed task", "Failing checks", "Bad records", "Date closed", "Corrected", "Note"].map((h) => <th key={h} style={{ padding: "8px 12px", borderBottom: `1px solid ${th.border}` }}>{h}</th>)}</tr></thead>
              <tbody>{shown.map((r) => (
                <tr key={r.business_date} style={{ borderBottom: `1px solid ${th.bg}` }}>
                  <td style={{ padding: "8px 12px", fontFamily: MONO }}><span role="link" tabIndex={0} onClick={() => r.status !== "none" && go({ d: r.business_date })} style={{ color: BLUE, cursor: "pointer" }}>{r.business_date}</span></td>
                  <td style={{ padding: "8px 12px" }}><Chip bg={r.status === "red" ? "#fae0e2" : r.status === "amber" ? "#fdf1d8" : r.status === "none" ? "#f6f8fa" : "#e6f4f2"} fg={r.status === "red" ? RED : r.status === "amber" ? "#b8800f" : r.status === "none" ? MUTE : TEAL}>{r.status === "none" ? "no run" : STATUS_WORD[r.status]}</Chip></td>
                  <td style={{ padding: "8px 12px", fontFamily: MONO, color: th.text }} title={stageTitle(r)}>{fmtDur(r.duration_s)}{stageText(r) ? <span style={{ color: th.sub, fontFamily: "inherit" }}> {stageText(r)}</span> : null}</td>
                  <td style={{ padding: "8px 12px", fontFamily: MONO, color: RED }}>{r.failed_task || ""}{r.error_code ? ` · ${r.error_code}` : ""}</td>
                  <td style={{ padding: "8px 12px", fontFamily: MONO, color: th.text }}>{(r.check_names || []).join(", ") || (r.failing_checks ? r.failing_checks : "")}</td>
                  <td style={{ padding: "8px 12px", fontFamily: MONO, color: (r.bad_rows || 0) ? RED : th.text }}>{r.bad_rows || 0}</td>
                  <td style={{ padding: "8px 12px", color: r.closed === "open" ? AMBER : th.sub }}>{r.closed || ""}</td>
                  <td style={{ padding: "8px 12px" }}>{r.corrections ? <span data-corrected={r.business_date} title={`${(r.correction_kinds || []).join(", ")}${(r.corrected_files || []).length ? ": " + r.corrected_files.join(", ") : ""}`}><Chip bg="#e8e4f7" fg="#5b3fa6">corrected ×{r.corrections}</Chip>{(r.corrected_files || []).length ? <span style={{ fontFamily: MONO, fontSize: 10.5, color: th.sub, marginLeft: 6 }}>{r.corrected_files.slice(0, 2).join(", ")}{r.corrected_files.length > 2 ? ` +${r.corrected_files.length - 2}` : ""}</span> : null}</span> : ""}</td>
                  <td style={{ padding: "8px 12px", color: th.sub }}>{r.note ? "yes" : ""}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <div style={{ padding: "7px 14px", fontSize: 10.5, color: th.sub, borderTop: `1px solid ${th.bg}` }}>Retention 13 months.</div>
        </div>)}
      {tab === "lineage" && (lineage && lineage.available ? (
        <div data-live-lineage style={{ marginTop: 10 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8, fontSize: 11.5, color: th.sub }}>
            <Chip bg="#e6f4f2" fg={TEAL}>LIVE · dbt manifest {String(lineage.manifest_hash || "").slice(0, 8)}</Chip>
            <span>business date <b style={{ fontFamily: MONO, color: th.text }}>{lineage.business_date}</b></span>
            {[["held_rows", "rows held", RED], ["held_columns", "columns holding", RED], ["failing_tests", "tests failing", RED], ["warning_tests", "tests warning", AMBER],
              ["files_quarantined", "files quarantined", RED], ["files_absent", "files absent", AMBER], ["drift_columns", "columns drifted", AMBER]].map(([k, l, c]) =>
              (lineage.summary && lineage.summary[k]) ? <Chip key={k} bg={c === RED ? "#fae0e2" : "#fdf1d8"} fg={c === RED ? RED : "#b8800f"}>{lineage.summary[k]} {l}</Chip> : null)}
            {lineage.summary && lineage.summary.unresolved_models && lineage.summary.unresolved_models.length > 0 && <span>· {lineage.summary.unresolved_models.length} model(s) resolved at table level only</span>}
          </div>
          {other && <OtherTable th={th} p={p} other={other} go={go} />}
          <HubWires key={`${other && other.graph ? other.table : p.id}:${(q && q.lt) || ""}`} t={t} graph={drawn} failed={drawn.focus || null} subjectInit={q && q.lt ? q.lt : undefined} title={`${other && other.graph ? other.table : p.name}: the columns, with ${drawn.business_date}'s bad data on them`} />
          {lineage.focus && (() => { const n = lineage.nodes.find((x) => x.id === lineage.focus); return n ? (
            <div data-lineage-focus style={{ marginTop: 8, fontSize: 12, color: th.text }}>
              <b style={{ fontFamily: MONO }}>{n.table}.{n.column}</b>{n.bad ? <> · <span style={{ color: RED }}>{n.bad.toLocaleString()} rows held</span>{n.reason ? <span style={{ color: th.sub }}> ({n.reason})</span> : null}</> : null}
              {n.test ? <> · test {n.test.name} <span style={{ color: n.test.status === "fail" ? RED : "#b8800f" }}>{n.test.status}{n.test.failures != null ? ` (${n.test.failures})` : ""}</span></> : null}
              {n.file ? <> · file {n.file.status}{n.file.error_code ? ` ${n.file.error_code}` : ""}</> : null}{n.drift ? <> · {n.drift}</> : null}
              {(() => { const steps = derivationOf(lineage, lineage.focus); return steps.length ? (
                <div data-derivation style={{ marginTop: 6, display: "grid", gap: 3 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 800, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4 }}>How it is derived, file to here</div>
                  {steps.map((s, i) => <div key={i} style={{ display: "grid", gridTemplateColumns: "minmax(140px, 0.6fr) 1.6fr", gap: 10, fontSize: 11.5 }}>
                    <span style={{ fontFamily: MONO, color: th.text }}>{s.to}{s.label ? <span style={{ color: th.sub }}> · {s.label}</span> : null}</span>
                    <span style={{ fontFamily: MONO, color: s.expression ? th.text : th.sub, wordBreak: "break-word" }}>{s.expression ? `= ${s.expression}` : s.transform}{s.expression && s.transform && s.transform !== "1:1" ? <span style={{ color: th.sub, fontFamily: "inherit" }}> ({s.transform})</span> : null}</span>
                  </div>)}
                  <div style={{ fontSize: 10.5, color: th.sub }}>each line is that column's own expression from the compiled dbt model, read from the manifest; filters, joins and the rest of the model's SQL are not kept</div>
                </div>) : null; })()}
            </div>) : null; })()}
        </div>
      ) : (
        <div style={{ marginTop: 10 }}>
          {lineage && !lineage.available && <div style={{ fontSize: 11.5, color: th.sub, marginBottom: 6 }}>No dbt manifest read by Integration 360 yet; showing the designed wiring.</div>}
          <HubWires t={t} graph={view.graph} failed={null} title={`${p.name}: where it lands`} />
        </div>))}
      {tab === "about" && (
        <div data-about style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: 12 }}>
          <div style={{ fontSize: 12.5, color: th.text, lineHeight: 1.5, marginBottom: 8 }}>{p.business}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0,1fr))", gap: 10, fontSize: 11, marginBottom: 8 }}>{[["From", p.source], ["To", p.destination], ["How", `${CHANNELS[p.channel].dir} · ${p.cadence}`], ["Volume", p.volume], ["Read by", p.consumers.join(", ")]].map(([k2, v]) => <div key={k2}><div style={{ fontSize: 9.5, fontWeight: 800, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4 }}>{k2}</div><div style={{ color: th.text }}>{v}</div></div>)}</div>
          <FlowStrip view={view} f={-1} />
          {dag && dag.available ? <LiveDag t={th} dag={dag} title="The DAG as deployed" /> : <>
            <DagStrip view={view} fd={-1} />
            <div style={{ fontSize: 11, color: th.sub, marginTop: 4 }}>{dag && !dag.available ? `Designed flow shown; the deployed DAG is not readable yet${dag.reason ? ` (${dag.reason})` : ""}. Connect Airflow's metadata database or REST API in Integration 360 - Admin.` : "Designed flow; the deployed DAG appears here once Integration 360 reads Airflow."}</div>
          </>}
        </div>)}
    </div>);
}

/** What the connectors say right now about a date the collection never stored: the Airflow run and tasks, the file registry rows, the held rows, the stage 2 and target counts. */
function LiveReadPanel({ th, p, date, read }) {
  const tone = read ? read.status : "none";
  const col = tone === "red" ? RED : tone === "amber" ? "#b8800f" : tone === "green" ? TEAL : th.sub;
  const n = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString());
  return (
    <div data-live-read={read ? read.status : "loading"} style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${tone === "none" ? AMBER : col}`, borderRadius: 10, padding: "10px 14px 12px" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
        <b style={{ fontSize: 12.5, color: th.text }}>Live from the connectors</b>
        <Chip bg="#fdf1d8" fg="#b8800f">NOT COLLECTED</Chip>
        {!read ? <span>reading Airflow and the Oracle schemas…</span> : <>
          <b style={{ color: col }}>{read.reason}</b>
          <span>· read {String(read.read_at || "").replace("T", " ").slice(0, 16)}</span>
          {read.sources && Object.keys(read.sources).length > 0 && <span>· {Object.entries(read.sources).map(([k, v]) => `${k} ${v}`).join(" · ")}</span>}
        </>}
      </div>
      {read && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 8, fontSize: 11.5 }}>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4 }}>Airflow run</div>
            {read.run ? <div style={{ fontFamily: MONO, color: th.text }}>{read.run.state}{read.run.start_date ? ` · started ${String(read.run.start_date).replace("T", " ").slice(11, 16)}` : ""}{read.run.end_date ? ` · ended ${String(read.run.end_date).replace("T", " ").slice(11, 16)}` : ""}</div> : <div style={{ color: th.sub }}>no run for this date in Airflow</div>}
            {read.tasks && read.tasks.length > 0 && <table data-live-tasks style={{ width: "100%", borderCollapse: "collapse", marginTop: 4 }}><tbody>{read.tasks.map((x, i) => <tr key={i}><td style={{ padding: "2px 6px 2px 0", fontFamily: MONO, color: th.text }}>{x.task_id}{x.map_index != null && x.map_index >= 0 ? `[${x.map_index}]` : ""}</td><td style={{ padding: "2px 6px", color: x.state === "failed" ? RED : x.state === "success" ? TEAL : th.sub, fontWeight: 700 }}>{x.state}</td><td style={{ padding: "2px 6px", fontFamily: MONO, color: RED }}>{x.error_code || ""}</td></tr>)}</tbody></table>}
          </div>
          <div>
            <div style={{ fontSize: 10.5, fontWeight: 800, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4 }}>Files, held rows, counts</div>
            {read.registry && read.registry.length > 0 ? <table data-live-registry style={{ width: "100%", borderCollapse: "collapse", marginTop: 4 }}><tbody>{read.registry.map((x, i) => <tr key={i}><td style={{ padding: "2px 6px 2px 0", fontFamily: MONO, color: th.text }}>{x.FILE_NAME}</td><td style={{ padding: "2px 6px", fontWeight: 700, color: /QUARANTINED|FAILED/.test(String(x.STATUS)) ? RED : TEAL }}>{x.STATUS}</td><td style={{ padding: "2px 6px", fontFamily: MONO }}>{n(x.RAW_ROW_COUNT || x.FILE_ROW_COUNT)}</td><td style={{ padding: "2px 6px", fontFamily: MONO, color: RED }}>{x.ERROR_CODE || ""}</td></tr>)}</tbody></table> : <div style={{ color: th.sub }}>no file registry rows for this date{read.sources && read.sources.control && read.sources.control !== "read" ? ` (${read.sources.control})` : ""}</div>}
            {read.held && read.held.length > 0 && <div style={{ marginTop: 4, color: RED }}>{read.held.map((h) => `${h.model || h.table || ""}: ${n(h.held_rows)} held`).join(" · ")}</div>}
            {((read.intermediate && read.intermediate.length) || (read.marts && read.marts.length)) ? <div style={{ marginTop: 4, fontFamily: MONO, color: th.text }}>{[...(read.intermediate || []), ...(read.marts || [])].map((c) => `${c.table || c.name}: ${n(c.rows != null ? c.rows : c.count)}`).join(" · ")}</div> : null}
            {read.date_control && <div style={{ marginTop: 4, color: th.sub }}>date control: {read.date_control.status || "?"}</div>}
          </div>
        </div>)}
      <div style={{ fontSize: 10.5, color: th.sub, marginTop: 8 }}>Nothing here is stored. Once the integration360_collect DAG collects this date (clear its failed task, or trigger it with this date), the page shows the stored verdict instead.</div>
    </div>);
}

/* ------------------------------------------------------------------ level 3: run */
/** "(ingestion 12m 10s · transformation 8m)" when the night's two stages are known apart. */
function stageText(r) {
  if (!r || (r.ingestion_s == null && r.transformation_s == null)) return "";
  const parts = [];
  if (r.ingestion_s != null) parts.push(`ingestion ${fmtDur(r.ingestion_s)}`);
  if (r.transformation_s != null) parts.push(`transformation ${fmtDur(r.transformation_s)}`);
  return `(${parts.join(" · ")})`;
}
function stageTitle(r) {
  if (!r || !r.stages || !r.stages.length) return undefined;
  return r.stages.map((x) => `${x.role}: ${fmtDur(x.duration_s)} · ${x.state || "?"} · ${x.tasks} task${x.tasks === 1 ? "" : "s"}`).join("\n");
}

/** Time taken: the night's stages, each run's duration and state, and the tasks that took longest (one per file when mapped). */
function StagesPanel({ th, stages }) {
  const total = stages.reduce((a, x) => a + (x.duration_s || 0), 0) || 1;
  return (<div data-run-stages style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px 12px" }}>
    <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}><b style={{ fontSize: 12.5, color: th.text }}>Time taken</b><span style={{ fontSize: 11, color: th.sub }}>the night as stages: files in, then the marts built; the longest tasks of each</span></div>
    <div style={{ display: "flex", height: 10, marginTop: 8, borderRadius: 3, overflow: "hidden", background: "#e6ebef" }}>{stages.map((x) => <span key={x.role} title={`${x.role} ${fmtDur(x.duration_s)}`} style={{ width: `${Math.max(1, ((x.duration_s || 0) / total) * 100)}%`, background: x.role === "ingestion" ? NAVY : BLUE }} />)}</div>
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))`, gap: 14, marginTop: 10 }}>
      {stages.map((x) => <div key={x.role} data-run-stage={x.role} style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}><span style={{ display: "inline-block", width: 9, height: 9, background: x.role === "ingestion" ? NAVY : BLUE, borderRadius: 2 }} /><b style={{ fontSize: 12, color: th.text, textTransform: "capitalize" }}>{x.role}</b><span style={{ fontFamily: MONO, fontSize: 12, color: th.text }}>{fmtDur(x.duration_s)}</span><span style={{ fontSize: 11, color: x.state === "failed" ? RED : th.sub }}>{x.state || "?"} · {x.tasks} task{x.tasks === 1 ? "" : "s"}{x.failed_task ? ` · stopped at ${x.failed_task}` : ""}</span></div>
        <div style={{ fontSize: 10.5, color: th.sub, marginTop: 4, fontFamily: MONO }}>{x.dag_id}</div>
        {x.longest && x.longest.length > 0 && <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 6, fontSize: 11.5 }}><tbody>{x.longest.map((t, i) => <tr key={i}><td style={{ padding: "2px 6px 2px 0", fontFamily: MONO, color: th.text }}>{t.task_id}{t.map_index != null && t.map_index >= 0 ? `[${t.map_index}]` : ""}</td><td style={{ padding: "2px 6px", fontFamily: MONO, color: th.text, textAlign: "right" }}>{fmtDur(t.duration_s)}</td><td style={{ padding: "2px 0 2px 6px", color: t.state === "failed" ? RED : th.sub }}>{t.state}</td></tr>)}</tbody></table>}
      </div>)}
    </div>
  </div>);
}

function RunLevel({ t, th, p, date, hist, allDates, live, findings, setFindings, go, crumbs, dagInit, collection, liveInit, filesInit, correctionsInit }) {
  const view = useMemo(() => pipelineView(p), [p]);
  const files = useFiles(p, date, filesInit, p.channel === "file");
  const rows = hist[p.id] || [];
  const r = rows.find((x) => x.business_date === date) || null;
  const L = live ? ((live.pipelines || {})[p.id] || (live.dags && p.dag_id ? live.dags[p.dag_id] : null)) : null;
  const liveForDate = L && L.run && (L.run.business_date === date || (L.verdict && L.verdict.business_date === date)) ? L : null;
  const collected = !!r && !r.illustrative && r.status !== "none";                 // a date the store judged: what Airflow ran is read for it too
  const dag = useLiveDag(p, date, dagInit, !!liveForDate || collected);
  const tdag = useLiveDag(p.transformation_dag_id ? { ...p, dag_id: p.transformation_dag_id } : { ...p, dag_id: "" }, date, dagInit, (!!liveForDate || collected) && !!p.transformation_dag_id);
  // the store has nothing collected for this date and the ledger says the collection is behind: read the connectors directly
  const notCollected = !liveForDate && (!r || r.illustrative || r.status === "none") && !!(collection && collection.live_fallback) && !!p.dag_id;
  const [liveRead, setLiveRead] = useState(liveInit && p.dag_id ? liveInit[`${p.dag_id}:${date}`] || null : null);
  useEffect(() => {
    if (!notCollected || liveRead || liveInit) return;
    integration360Api.live(p.id, date).then(setLiveRead).catch(() => setLiveRead({ mode: "live", status: "none", reason: "the Integration 360 service did not answer", sources: {} }));
  }, [notCollected, p.dag_id, date]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!liveForDate || !p.dag_id || findings[p.dag_id + ":" + date]) return;
    integration360Api.findings(p.dag_id, { business_date: date }).then((res) => setFindings((f) => ({ ...f, [p.dag_id + ":" + date]: res.findings || [] }))).catch(() => {});
  }, [liveForDate, p.dag_id, date]); // eslint-disable-line react-hooks/exhaustive-deps
  const liveCases = useLiveCases(p, view, liveForDate, { [p.dag_id]: findings[p.dag_id + ":" + date] || [] });
  const storedCases = view.cases.filter((c) => (r && r.cases ? r.cases.includes(c.id) : false));
  // a judged date that is amber or red with no illustrative case: the verdict's own reason is the case, never "nothing wrong"
  const cases = liveForDate ? liveCases : (!storedCases.length && collected && (r.status === "red" || r.status === "amber") ? [caseFromVerdict(r, p, view)] : storedCases);
  const [scen, setScen] = useState(null);
  const S = cases.find((x) => x.id === scen) || cases[0] || null;
  const status = r ? r.status : "none";
  const i = allDates.indexOf(date);
  const prevD = i > 0 ? allDates[i - 1] : null, nextD = i >= 0 && i < allDates.length - 1 ? allDates[i + 1] : null;
  const [note, setNote] = useState({ root_cause: S && S.cause ? S.cause : "", action: S ? S.i360 : "", saved: "" });
  const save = () => { integration360Api.note({ dag_id: p.dag_id || p.id, finding_key: S ? S.id : null, root_cause: note.root_cause, action: note.action, author: "" }).then(() => setNote((n) => ({ ...n, saved: "saved" }))).catch(() => setNote((n) => ({ ...n, saved: "kept here; the API did not answer" }))); };
  const copyLink = () => { try { navigator.clipboard?.writeText(typeof window !== "undefined" ? window.location.href : ""); } catch { /* no clipboard */ } };
  return (
    <div data-level="run">
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        {crumbs}
        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6 }}>
          <button type="button" disabled={!prevD} onClick={() => prevD && go({ d: prevD })} style={{ font: "inherit", fontSize: 12, padding: "5px 11px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: prevD ? th.text : MUTE, cursor: prevD ? "pointer" : "default" }}>{"‹"} {prevD ? fmtDay(prevD) : ""}</button>
          <span style={{ fontSize: 10.5, color: th.sub }}>business date</span>
          <button type="button" disabled={!nextD} onClick={() => nextD && go({ d: nextD })} style={{ font: "inherit", fontSize: 12, padding: "5px 11px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: nextD ? th.text : MUTE, cursor: nextD ? "pointer" : "default" }}>{nextD ? fmtDay(nextD) : ""} {"›"}</button>
          <button type="button" onClick={copyLink} style={{ font: "inherit", fontSize: 12, padding: "5px 11px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: th.text, cursor: "pointer" }}>Copy link</button>
        </div>
      </div>
      <div style={{ marginTop: 10 }}><PipelineHeader t={t} p={p} status={status === "none" ? statusOf(p) : status} L={liveForDate} compact /></div>
      <div data-run-line style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 8, fontSize: 11.5, color: th.sub }}>
        <b style={{ color: th.text, fontFamily: MONO }}>{date}</b>
        {r && r.status !== "none" ? <>
          <Chip bg={r.status === "red" ? "#fae0e2" : r.status === "amber" ? "#fdf1d8" : "#e6f4f2"} fg={r.status === "red" ? RED : r.status === "amber" ? "#b8800f" : TEAL}>{(r.state || STATUS_WORD[r.status] || "").toUpperCase()}</Chip>
          <span>{fmtDur(r.duration_s)}{stageText(r) ? ` ${stageText(r)}` : ""}{r.failed_task ? ` · stopped at ${r.failed_task}` : ""}{r.closed ? ` · date ${r.closed === "open" ? "still open" : `closed ${r.closed}${r.illustrative ? "" : " UTC"}`}` : ""}{r.illustrative ? (notCollected ? " · illustrative; not collected into the store" : "") : " · live"}</span>
        </> : <span>{notCollected ? "not collected into the store for this business date" : "no run recorded for this business date"}</span>}
        {S && !S.live && <span role="link" tabIndex={0} onClick={() => { try { window.location.hash = "hub"; } catch { /* no window */ } }} style={{ marginLeft: "auto", color: BLUE, cursor: "pointer" }}>Replay this scenario in the Business view</span>}
      </div>
      {notCollected && <LiveReadPanel th={th} p={p} date={date} read={liveRead} />}
      {r && r.stages && r.stages.length > 0 && <StagesPanel th={th} stages={r.stages} />}
      {dag && dag.available && <div data-run-dag style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px 12px" }}><LiveDag t={th} dag={dag} title={p.transformation_dag_id ? "Ingestion: what ran, task by task" : "What ran, task by task"} compact />{tdag && tdag.available && <div data-run-tdag style={{ marginTop: 8 }}><LiveDag t={th} dag={tdag} title="Transformation: what ran, task by task" compact /></div>}</div>}
      <CorrectionsPanel th={th} p={p} date={date} initial={correctionsInit && p.dag_id ? correctionsInit[`${p.dag_id}:${date}`] : undefined} />
      {p.channel === "file" && <FilesPanel th={th} files={files} date={date} />}
      <RunDetail t={t} p={p} view={view} S={S} cases={cases} onPickCase={setScen} L={liveForDate} folded stages={r && r.stages} filesIn={p.channel === "file" && !!r && r.completeness === "complete"} dagLive={p.dag_id && (liveForDate || collected) ? (dag ? { available: !!dag.available, reason: dag.reason } : { available: false, reason: "Airflow is still being read; a connector that cannot reach its host waits on the connection timeout first" }) : null} />
      <div data-notes style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderBottom: `1px solid ${th.border}` }}><b style={{ fontSize: 12.5, color: th.text }}>Notes on this run</b><span style={{ fontSize: 11, color: th.sub }}>kept with the run; shown in History</span></div>
        <div style={{ padding: "12px 14px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
          <div style={{ display: "grid", gap: 4 }}><label htmlFor="i360rc" style={{ fontSize: 10.5, fontWeight: 700, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4 }}>Root cause</label><textarea id="i360rc" rows={3} value={note.root_cause} onChange={(e) => setNote({ ...note, root_cause: e.target.value, saved: "" })} style={{ font: "inherit", fontSize: 12, padding: "8px 10px", border: `1px solid ${th.border}`, borderRadius: 6, resize: "vertical", background: th.panel, color: th.text }} /></div>
          <div style={{ display: "grid", gap: 4 }}><label htmlFor="i360ac" style={{ fontSize: 10.5, fontWeight: 700, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4 }}>Action</label><textarea id="i360ac" rows={3} value={note.action} onChange={(e) => setNote({ ...note, action: e.target.value, saved: "" })} style={{ font: "inherit", fontSize: 12, padding: "8px 10px", border: `1px solid ${th.border}`, borderRadius: 6, resize: "vertical", background: th.panel, color: th.text }} /></div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 14px 12px" }}><button type="button" onClick={save} style={{ font: "inherit", fontSize: 12, fontWeight: 700, padding: "7px 14px", border: 0, borderRadius: 6, background: NAVY, color: "#fff", cursor: "pointer" }}>Save note</button><span style={{ fontSize: 11, color: th.sub }}>{note.saved}</span></div>
      </div>
    </div>);
}
