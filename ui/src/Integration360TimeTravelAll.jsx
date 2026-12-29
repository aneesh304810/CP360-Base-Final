import React, { useEffect, useMemo, useState } from "react";
import { ribbon, groupRows, sentenceAt, axisTicks, dayAxis, posOn, monthCells, monthGrid, weekRows, stateAt, zoned, zonedRange, utcToZone, zoneToUtc, zoneName, TONE_WORD, whenSaid, whenShort } from "./integration360Rewind.js";
import { fmtDay } from "./integration360History.js";

/**
 * Rewind: time travel across every pipeline, read without a legend. Day draws the night as ribbons with the words on them and
 * a sentence that says what the estate looked like at the chosen moment; Week lays the same ribbons side by side, one per date;
 * Month colours each day as it closed and marks the days rewritten later. Pure drawing: the data comes in as props.
 * Every moment is shown on the hub's own clock (the zone the service names); the address keeps the service's UTC.
 */
const MONO = "ui-monospace, Menlo, monospace";
const NAME_W = 250;
const when = (v) => String(v || "").replace("T", " ").slice(0, 16);

export function palette(t) {
  return {
    landed: t.info || "#0091bf", loading: t.accent || "#0f4775", waiting: t.warning || "#e67e22", failed: t.danger || "#c1113a", complete: t.success || "#159943",
    idle: t.panel2 || "#dfe6e9", planned: "transparent", mark: t.projPivotal || "#7c3aed", navy: t.navy || "#10193b", now: t.info || "#0091bf",
    text: t.text || "#333", sub: t.sub || "#666", muted: t.textMuted || "#999", panel: t.panel || "#fff", panel2: t.panel2 || "#dfe6e9", border: t.border || "#b5b6b6",
    warningBg: t.warningBg || "#fae5d3", dangerBg: t.dangerBg || "#f3d2d7", successBg: t.successBg || "#d0ebd9", font: t.font || "Roboto, 'Helvetica Neue', Arial, sans-serif",
  };
}
const hatch = (c) => ({ background: `repeating-linear-gradient(45deg, ${c}, ${c} 4px, #fff 4px, #fff 8px)` });
const Legend = ({ P, marks = true, style }) => (
  <div data-rewind-legend style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: 11, color: P.sub, ...style }}>
    {Object.entries(TONE_WORD).map(([k, w]) => <span key={k} style={{ whiteSpace: "nowrap" }}><i style={{ display: "inline-block", width: 14, height: 10, borderRadius: 2, verticalAlign: -1, marginRight: 4, background: P[k], ...(k === "planned" ? { ...hatch(P.panel2), border: `1px dashed ${P.border}` } : {}) }} />{w}</span>)}
    {marks && <span style={{ whiteSpace: "nowrap" }}><span style={{ color: P.mark }}>▼</span> correction</span>}
  </div>);

export default function Integration360TimeTravelAll({ t = {}, date, period = "day", timelines, range, hist, corrections, calendar, pipelines, today, asOf, onAsOf, onOpen, onDay }) {
  const P = palette(t);
  const tz = (timelines && timelines.tz) || (range && range.tz) || null;
  const tl = useMemo(() => zoned(timelines, tz), [timelines, tz]);
  const rg = useMemo(() => zonedRange(range, tz), [range, tz]);
  const todayZ = utcToZone(today, tz);
  if (period === "month") return <MonthView P={P} date={date} hist={hist} corrections={corrections} calendar={calendar} pipelines={pipelines} today={todayZ} onDay={onDay} />;
  if (period === "week") return <WeekView P={P} date={date} range={rg} today={todayZ} onDay={onDay} tz={tz} />;
  return <DayView P={P} date={date} timelines={tl} today={todayZ} asOf={utcToZone(asOf, tz)} onAsOf={(m) => onAsOf && onAsOf(m ? zoneToUtc(m, tz) : m)} onOpen={onOpen} tz={tz} />;
}

/* ------------------------------------------------------------------ day */
function DayView({ P, date, timelines, today, asOf, onAsOf, onOpen, tz }) {
  const [picked, setPicked] = useState(null);
  const [playing, setPlaying] = useState(false);
  const moments = (timelines && timelines.moments) || [];
  useEffect(() => {
    if (!playing || !moments.length) return undefined;
    const id = setInterval(() => {
      const cur = asOf ? moments.findIndex((m) => m >= asOf) : moments.length - 1;
      const next = cur < 0 ? 0 : cur + 1;
      if (next >= moments.length) { setPlaying(false); onAsOf && onAsOf(null); } else onAsOf && onAsOf(moments[next]);
    }, 900);
    return () => clearInterval(id);
  }, [playing, asOf, moments.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!timelines) return <div data-time-all="loading" style={{ marginTop: 12, color: P.sub, fontSize: 12 }}>Reading every moment of {date} across the pipelines…</div>;
  if (timelines.error) return <div data-time-all="error" style={{ marginTop: 12, background: P.panel, border: `1px solid ${P.border}`, borderLeft: `4px solid ${P.failed}`, borderRadius: 3, padding: "10px 14px", fontSize: 12.5 }}><b style={{ color: P.failed }}>The timelines could not be read.</b> <span style={{ color: P.sub }}>{timelines.error}</span></div>;
  const pipes = (timelines.pipelines || []).map((p) => ({ ...p, business_date: date }));
  const axis = dayAxis(timelines, today);
  const at = asOf || (moments.length ? moments[moments.length - 1] : today || axis.to);
  const live = pipes.filter((p) => p.live !== false), dev = pipes.filter((p) => p.live === false);
  // a pipeline with nothing seen and nothing planned for the date has nothing to say and is not drawn
  const rows = live.filter((p) => (p.events || []).length || (p.expected && (p.expected.window_from || p.expected.due))).map((p) => ({ ...p, ...ribbon(p, axis, today) }));
  const groups = groupRows(rows);
  const ticks = axisTicks(timelines, today, axis);
  const ex0 = live.map((p) => p.expected || {}).sort((a, b) => ((a.window_from || "") < (b.window_from || "") ? -1 : 1))[0] || {};
  const sentence = sentenceAt(pipes, at, date, ex0);
  const seen = moments.length;
  const sel = picked ? rows.find((r) => r.pipeline_id === picked) : null;
  const idx = asOf ? Math.max(0, moments.findIndex((m) => m >= asOf)) : Math.max(0, moments.length - 1);
  const pick = (r) => setPicked(picked === r.pipeline_id ? null : r.pipeline_id);
  const pos = (m) => posOn(axis, m);
  const zone = zoneName(tz, at);
  const seg = (s, i, h) => {
    const w = Math.max(0.4, pos(s.to) - pos(s.from));
    return (
      <div key={i} data-seg={s.tone} title={`${whenShort(s.from, date)} to ${whenShort(s.to, date)} · ${TONE_WORD[s.tone]}${s.label ? ` · ${s.label}` : ""}`}
        style={{ position: "absolute", left: `${pos(s.from)}%`, width: `${w}%`, top: 0, height: h, lineHeight: `${h}px`, fontSize: 10.5, padding: "0 6px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", boxSizing: "border-box",
          color: s.tone === "idle" ? P.sub : s.tone === "planned" ? P.muted : "#fff", background: P[s.tone], borderRight: "1px solid #fff", ...(s.tone === "planned" ? { ...hatch(P.panel2), border: `1px dashed ${P.border}` } : {}), opacity: asOf && s.from > asOf ? 0.35 : 1 }}>
        {w >= 4 ? s.label : ""}
      </div>);
  };
  const laneGrid = { display: "grid", gridTemplateColumns: `${NAME_W}px 1fr 64px`, alignItems: "center", columnGap: 8 };
  const lane = (r) => (
    <div key={r.pipeline_id} data-lane={r.pipeline_id} style={{ ...laneGrid, minHeight: 30, borderTop: `1px solid ${P.panel2}`, background: picked === r.pipeline_id ? P.warningBg : "transparent" }}>
      <div style={{ fontSize: 12, color: P.text, minWidth: 0 }}>
        <span role="link" tabIndex={0} onClick={() => onOpen && onOpen(r.pipeline_id, date)} title={r.name} style={{ cursor: "pointer", color: P.navy, fontWeight: 500, display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</span>
        <span style={{ display: "block", fontSize: 10.5, color: P.sub }}>{r.interfaces && r.interfaces.length ? `${r.interfaces.length} file${r.interfaces.length > 1 ? "s" : ""}` : r.channel}{r.state && r.state.verdict ? ` · now ${r.state.verdict}` : ""}</span>
      </div>
      <div onClick={() => pick(r)} style={{ position: "relative", height: 20, background: P.idle, borderRadius: 2, cursor: "pointer" }}>
        {r.segs.map((s, k) => seg(s, k, 20))}
        {r.marks.map((mk, k) => <span key={"m" + k} data-mark={mk.kind} title={`${whenShort(mk.at, date)} · ${mk.title}`} style={{ position: "absolute", left: `${pos(mk.at)}%`, top: -5, width: 0, height: 0, borderLeft: "6px solid transparent", borderRight: "6px solid transparent", borderTop: `9px solid ${mk.kind === "note" ? P.sub : P.mark}`, transform: "translateX(-50%)" }} />)}
      </div>
      <div style={{ fontSize: 10.5, color: P.sub, textAlign: "right", whiteSpace: "nowrap" }}>
        {r.later && r.later.length ? <span data-later={r.later.length} title={r.later.map((e) => `${when(e.at)} ${e.title || e.kind}`).join("\n")} onClick={() => pick(r)} style={{ cursor: "pointer", color: r.later.some((e) => e.kind === "correction") ? P.mark : P.sub }}>{r.later.length} later ↗</span> : null}
      </div>
    </div>);
  const after = sel ? (sel.events || []).filter((e) => e.at > at && e.kind !== "counts") : [];
  const selState = sel ? stateAt(sel, at) : null;
  const tick = (k, i) => (
    <div key={i} data-tick={k.word} style={{ position: "absolute", left: `${pos(k.at)}%`, top: k.row ? 22 : 0, transform: "translateX(-50%)", textAlign: "center", fontSize: 10.5, color: k.now ? P.now : P.sub, fontWeight: k.now ? 700 : 400, whiteSpace: "nowrap", lineHeight: 1.15 }}>
      {k.now ? "now" : (String(k.at).slice(0, 10) === date ? String(k.at).slice(11, 16) : `${fmtDay(String(k.at).slice(0, 10))} ${String(k.at).slice(11, 16)}`)}
      <span style={{ display: "block", fontSize: 9.5, color: k.planned ? P.muted : P.sub }}>{k.now ? "" : k.word}</span>
    </div>);
  return (
    <div data-time-all={live.length} data-rewind="day" style={{ marginTop: 12, fontFamily: P.font }}>
      <div style={{ background: P.panel, border: `1px solid ${P.border}`, borderRadius: 3, padding: "12px 16px", boxShadow: "0 3px 5px rgba(0,0,0,0.08)" }}>
        <div data-rewind-sentence style={{ fontSize: 13.5, lineHeight: 1.5, color: P.text, borderLeft: `4px solid ${P.waiting}`, padding: "8px 14px", background: P.warningBg, borderRadius: 3 }}>
          {sentence} <span style={{ fontSize: 11, color: P.sub }}>{seen ? "Drag the line or press Play to move through the night." : "Nothing has been observed yet; the planned moments are drawn so you can see what is due."}</span>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11.5, color: P.sub, whiteSpace: "nowrap" }}>{seen} moment{seen === 1 ? "" : "s"} · stand at</span>
          <input data-time-all-slider type="range" min={0} max={Math.max(0, moments.length - 1)} value={idx} disabled={!seen} onChange={(e) => onAsOf && onAsOf(moments[Number(e.target.value)])} aria-label="moment" style={{ flex: "1 1 200px" }} />
          <span style={{ fontFamily: MONO, fontSize: 12, color: P.text, whiteSpace: "nowrap" }}>{when(at)} <span style={{ color: P.sub }}>{zone}{!asOf ? " · now" : ""}</span></span>
          <button type="button" aria-pressed={playing} disabled={!seen} onClick={() => { if (!playing && !asOf && moments.length) onAsOf && onAsOf(moments[0]); setPlaying(!playing); }} style={{ font: "inherit", fontSize: 11.5, fontWeight: 600, padding: "4px 11px", border: `1px solid ${P.border}`, borderRadius: 3, background: playing ? P.navy : P.panel, color: playing ? "#fff" : P.text, cursor: seen ? "pointer" : "default" }}>{playing ? "Pause" : "Play ▶"}</button>
          {asOf && <button type="button" onClick={() => { setPlaying(false); onAsOf && onAsOf(null); }} style={{ font: "inherit", fontSize: 11.5, padding: "4px 11px", border: `1px solid ${P.border}`, borderRadius: 3, background: P.panel, color: P.text, cursor: "pointer" }}>Back to now</button>}
        </div>
        <Legend P={P} style={{ marginTop: 8 }} />

        <div style={{ ...laneGrid, marginTop: 14 }}>
          <div style={{ fontSize: 10.5, color: P.muted, alignSelf: "end" }}>{tz ? `times in ${zone}` : ""}</div>
          <div data-rewind-axis style={{ position: "relative", height: ticks.some((k) => k.row) ? 48 : 28 }}>{ticks.map(tick)}</div>
          <div style={{ fontSize: 10.5, color: P.muted, textAlign: "right", alignSelf: "end" }}>after</div>
        </div>
        <div data-time-all-lanes style={{ position: "relative" }}>
          {groups.map((g) => (
            <React.Fragment key={g.domain}>
              <div data-rewind-group={g.domain} style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase", color: P.sub, padding: "8px 0 3px" }}>{g.domain} · {g.rows.length} pipeline{g.rows.length > 1 ? "s" : ""}</div>
              {g.rows.map(lane)}
            </React.Fragment>))}
          {dev.length > 0 && (
            <>
              <div data-rewind-group="In development" style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: 0.4, textTransform: "uppercase", color: P.sub, padding: "8px 0 3px" }}>In development · {dev.length} channel{dev.length > 1 ? "s" : ""}</div>
              <div data-lane="in-development" style={{ ...laneGrid, minHeight: 30, borderTop: `1px solid ${P.panel2}` }}>
                <div style={{ fontSize: 12, color: P.text }}>{[...new Set(dev.map((p) => ({ event: "Events", api: "APIs", outbound: "Outbound" })[p.channel] || p.channel))].join(", ")}<span style={{ display: "block", fontSize: 10.5, color: P.sub }}>not live yet</span></div>
                <div style={{ position: "relative", height: 20, borderRadius: 2, ...hatch(P.panel2), border: `1px dashed ${P.border}`, fontSize: 10.5, lineHeight: "20px", padding: "0 6px", color: P.muted, boxSizing: "border-box" }}>not live yet · nothing judged · demo data on the grid</div>
                <div />
              </div>
            </>)}
          <div data-rewind-knob style={{ position: "absolute", left: `calc(${NAME_W + 8}px + (100% - ${NAME_W + 8 + 72}px) * ${pos(at) / 100})`, top: 0, bottom: -6, width: 2, background: P.now, transform: "translateX(-50%)", pointerEvents: "none" }}>
            <b style={{ position: "absolute", bottom: -18, left: "50%", transform: "translateX(-50%)", background: P.now, color: "#fff", fontSize: 10, padding: "2px 7px", borderRadius: 3, whiteSpace: "nowrap", fontWeight: 700 }}>{whenSaid(at)}</b>
          </div>
        </div>
        <div style={{ height: 16 }} />

        {sel && (
          <div data-rewind-detail={sel.pipeline_id} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 12 }}>
            <div style={{ border: `1px solid ${P.border}`, borderRadius: 3, padding: "10px 12px", fontSize: 12 }}>
              <div style={{ fontWeight: 700, color: P.navy, marginBottom: 6 }}>{sel.name} at {whenSaid(at)} · why {TONE_WORD[selState.tone].split(" ")[0]}</div>
              <p style={{ margin: "3px 0" }}>{selState.label}.</p>
              {selState.landed.size > 0 && <p style={{ margin: "3px 0", color: P.sub }}>Landed: {[...selState.landed].join(", ")}.{selState.quarantined.size ? ` Quarantined: ${[...selState.quarantined].join(", ")}.` : ""}</p>}
              {sel.interfaces && sel.interfaces.length > 0 && sel.interfaces.filter((i) => !selState.landed.has(String(i).toUpperCase())).length > 0 && <p style={{ margin: "3px 0", color: P.sub }}>Not yet landed: {sel.interfaces.filter((i) => !selState.landed.has(String(i).toUpperCase())).join(", ")}.</p>}
              {sel.expected && sel.expected.due && <p style={{ margin: "3px 0", color: P.sub, fontSize: 11 }}>Due {whenSaid(sel.expected.due)}{sel.expected.ingestion_at ? ` · ingestion scheduled ${whenSaid(sel.expected.ingestion_at)}` : ""}</p>}
            </div>
            <div style={{ border: `1px solid ${P.border}`, borderRadius: 3, padding: "10px 12px", fontSize: 12 }}>
              <div style={{ fontWeight: 700, color: P.navy, marginBottom: 6 }}>What happened after</div>
              {after.length ? after.slice(0, 8).map((e, i) => <p key={i} style={{ margin: "3px 0" }}><span style={{ fontFamily: MONO, color: P.sub }}>{String(e.at).slice(0, 10) === date ? whenShort(e.at, date) : `${fmtDay(String(e.at).slice(0, 10))} ${String(e.at).slice(11, 16)}`}</span> {e.title}{e.kind === "correction" ? <span style={{ color: P.mark }}> · tagged {String(e.subkind || "").replace(/_/g, " ")}</span> : null}</p>)
                : <p style={{ margin: "3px 0", color: P.sub }}>Nothing yet. {sel.expected && sel.expected.due && at < sel.expected.due ? `The cutoff is ${whenSaid(sel.expected.due)}.` : ""}</p>}
            </div>
          </div>)}
      </div>
    </div>);
}

/* ------------------------------------------------------------------ week */
function WeekView({ P, date, range, today, onDay, tz }) {
  if (!range) return <div data-time-all="loading" style={{ marginTop: 12, color: P.sub, fontSize: 12 }}>Reading the week to {date}…</div>;
  if (range.error) return <div data-time-all="error" style={{ marginTop: 12, background: P.panel, border: `1px solid ${P.border}`, borderLeft: `4px solid ${P.failed}`, borderRadius: 3, padding: "10px 14px", fontSize: 12.5 }}><b style={{ color: P.failed }}>The week could not be read.</b> <span style={{ color: P.sub }}>{range.error}</span></div>;
  const w = weekRows(range, today);
  const live = w.rows.filter((r) => r.live !== false);
  const cols = `${NAME_W}px repeat(${Math.max(1, w.dates.length)}, 1fr)`;
  const cell = (c) => (
    <div style={{ position: "relative", height: 16, borderRadius: 2, background: P.idle, overflow: "hidden" }}>
      {c.segs.map((s, k) => <span key={k} data-seg={s.tone} title={`${whenShort(s.from, c.date || "")} ${TONE_WORD[s.tone]}${s.label ? ` · ${s.label}` : ""}`} style={{ position: "absolute", left: `${posOn(c.axis, s.from)}%`, width: `${Math.max(0.5, posOn(c.axis, s.to) - posOn(c.axis, s.from))}%`, top: 0, height: 16, background: P[s.tone], ...(s.tone === "planned" ? { ...hatch(P.panel2) } : {}) }} />)}
      {c.marks.map((m, k) => <span key={"m" + k} style={{ position: "absolute", left: `${posOn(c.axis, m.at)}%`, top: 0, width: 2, height: 16, background: P.mark }} />)}
    </div>);
  const days = w.dates.filter((d) => d.kind === "business" || d.kind === "holiday");
  // the days off between business dates: a holiday keeps its column (hatched), a weekend is folded away
  const story = (() => {
    const bad = {};
    for (const r of live) for (const d of days) { const c = r.cells[d.date]; if (c && c.state.tone === "failed") bad[r.name] = (bad[r.name] || 0) + 1; }
    const worst = Object.entries(bad).sort((a, b) => b[1] - a[1])[0];
    return worst ? `${worst[0]} was red on ${worst[1]} of ${days.filter((d) => d.kind === "business").length} nights.` : "No night went red this week.";
  })();
  return (
    <div data-time-all={live.length} data-rewind="week" style={{ marginTop: 12, fontFamily: P.font }}>
      <div style={{ background: P.panel, border: `1px solid ${P.border}`, borderRadius: 3, padding: "12px 16px", boxShadow: "0 3px 5px rgba(0,0,0,0.08)" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}><b style={{ fontSize: 13, color: P.navy, fontWeight: 500 }}>Week to {fmtDay(date)}</b><span style={{ fontSize: 11, color: P.sub }}>the same ribbons, one per night: which night went wrong, and whether a day was fixed later. Click a cell to rewind that day.</span></div>
        <div style={{ display: "grid", gridTemplateColumns: cols, gap: 4, alignItems: "center", marginTop: 8 }}>
          <div />{days.map((d) => <div key={d.date} data-week-day={d.kind} style={{ fontSize: 11, color: d.kind === "business" ? P.sub : P.muted, textAlign: "center", fontWeight: 600 }}>{fmtDay(d.date)}{d.kind === "holiday" ? " · holiday" : ""}</div>)}
        </div>
        {live.map((r) => (
          <div key={r.pipeline_id} data-week-row={r.pipeline_id} style={{ display: "grid", gridTemplateColumns: cols, gap: 4, alignItems: "center", marginTop: 4 }}>
            <div style={{ fontSize: 12, color: P.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={r.name}>{r.name}</div>
            {days.map((d) => (d.kind !== "business" ? <div key={d.date} data-week-cell="holiday" style={{ height: 16, borderRadius: 2, ...hatch(P.panel2), border: `1px dashed ${P.border}` }} />
              : <div key={d.date} data-week-cell={r.cells[d.date] ? r.cells[d.date].state.tone : "none"} role="link" tabIndex={0} onClick={() => onDay && onDay(d.date)} style={{ cursor: "pointer" }}>{r.cells[d.date] ? cell({ ...r.cells[d.date], date: d.date }) : <div style={{ height: 16, borderRadius: 2, background: P.idle }} />}</div>))}
          </div>))}
        <div data-rewind-week-story style={{ fontSize: 11, color: P.sub, marginTop: 8 }}>Each cell runs from the delivery window to the cutoff or the last thing seen that night{tz ? `, on the ${zoneName(tz, date + "T12:00:00")} clock` : ""}. {story}</div>
        <Legend P={P} marks={false} style={{ marginTop: 8 }} />
      </div>
    </div>);
}

/* ------------------------------------------------------------------ month */
function MonthView({ P, date, hist, corrections, calendar, pipelines, today, onDay }) {
  const month = date.slice(0, 7);
  const grid = monthGrid(month);
  const all = grid.flat().filter(Boolean);
  const cells = Object.fromEntries(monthCells(all, hist, corrections, calendar, today, pipelines).map((c) => [c.date, c]));
  const tone = { green: P.complete, amber: P.waiting, red: P.failed };
  const rewritten = all.filter((d) => cells[d] && cells[d].rewritten).length;
  const reds = all.filter((d) => cells[d] && cells[d].status === "red").length;
  const [y, m] = month.split("-");
  const M = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][Number(m) - 1];
  return (
    <div data-time-all={all.length} data-rewind="month" style={{ marginTop: 12, fontFamily: P.font }}>
      <div style={{ background: P.panel, border: `1px solid ${P.border}`, borderRadius: 3, padding: "12px 16px", boxShadow: "0 3px 5px rgba(0,0,0,0.08)" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}><b style={{ fontSize: 13, color: P.navy, fontWeight: 500 }}>{M} {y}</b><span style={{ fontSize: 11, color: P.sub }}>one colour per day: how the day closed. A ↻ means the day was rewritten later by a correction or a backfill. Click a day to rewind it.</span></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginTop: 8 }}>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((h) => <div key={h} style={{ fontSize: 10.5, color: P.sub, textAlign: "center" }}>{h}</div>)}
          {grid.flat().map((d, i) => {
            if (!d) return <div key={"e" + i} style={{ height: 58, borderRadius: 3, background: P.panel }} />;
            const c = cells[d] || { status: "unseen", story: "" };
            const off = c.status === "off", fut = c.status === "future", tdy = c.status === "today", unseen = c.status === "unseen";
            const bg = tone[c.status] || (off && c.kind === "holiday" ? null : off ? (P.bg || "#f5f8f8") : fut ? P.panel : tdy ? P.panel : P.panel2);
            const style = { height: 58, borderRadius: 3, padding: "5px 7px", fontSize: 10.5, position: "relative", color: tone[c.status] ? "#fff" : P.muted, background: bg || undefined, cursor: off || fut ? "default" : "pointer", boxSizing: "border-box",
              ...(off && c.kind === "holiday" ? { ...hatch(P.panel2), border: `1px dashed ${P.border}` } : {}), ...(fut || tdy ? { border: `1px dashed ${P.border}` } : {}), ...(unseen ? { border: `1px solid ${P.border}`, background: P.panel } : {}) };
            return (
              <div key={d} data-month-day={d} data-month-status={c.status} role={off || fut ? undefined : "link"} tabIndex={off || fut ? undefined : 0} onClick={() => !off && !fut && onDay && onDay(d)} title={`${fmtDay(d)}: ${c.story || c.status}`} style={style}>
                {Number(d.slice(8, 10))}
                {c.rewritten ? <span data-month-rewritten style={{ position: "absolute", top: 4, right: 6, fontSize: 10, background: "rgba(255,255,255,.9)", color: P.mark, borderRadius: 999, padding: "0 5px", fontWeight: 700 }}>↻</span> : null}
                <small style={{ position: "absolute", bottom: 5, left: 7, right: 7, fontSize: 9.5, lineHeight: 1.2, opacity: 0.95, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>{c.story}</small>
              </div>);
          })}
        </div>
        <div data-rewind-month-story style={{ fontSize: 11, color: P.sub, marginTop: 8 }}>Weekends are blank, holidays hatched, future days dashed, a day never observed white. {reds ? `${reds} day${reds > 1 ? "s" : ""} closed red.` : "No day closed red."}{rewritten ? ` ${rewritten} day${rewritten > 1 ? "s were" : " was"} rewritten after the night.` : ""}</div>
      </div>
    </div>);
}
