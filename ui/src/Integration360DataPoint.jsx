/**
 * Data point time travel: what the hub held for one business record, version by version. Pipeline time travel asks what the
 * pipeline processed and when; this asks what the hub knew about one position or transaction, and when it changed. Values are
 * read live from the hub when you look, never kept by Integration 360, and every look is written down.
 *
 * Reads on the hub's clock, in the CP 360 palette. The data comes from the service (or from `initial`, for tests and previews).
 */
import React, { useEffect, useMemo, useState } from "react";
import { integration360Api } from "./integration360Api.js";
import { changeRows, fmtVal, keyText, moments, nowDiffers, parseKey, sentence, standing, twoClocks, versionTone, versionWord } from "./integration360Datapoint.js";
import { utcToZone, whenSaid, zoneName } from "./integration360Rewind.js";
import { palette } from "./Integration360TimeTravelAll.jsx";

const MONO = "ui-monospace, Menlo, Consolas, monospace";
const COL_WORD = (c) => String(c || "").toLowerCase().replace(/_/g, " ");

export default function Integration360DataPoint({ t = {}, date, datasetId, keyTextIn, dmode = "record", onPick, onOpenNight, initial }) {
  const P = palette(t);
  const [cat, setCat] = useState(initial && initial.datasets !== undefined ? initial.datasets : null);
  const [catErr, setCatErr] = useState(null);
  useEffect(() => {
    if (initial && initial.datasets !== undefined) return;
    integration360Api.datapointDatasets().then(setCat).catch((e) => setCatErr(e));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const datasets = (cat && cat.datasets) || [];
  const ds = datasets.find((d) => d.id === datasetId) || datasets[0] || null;
  const key = useMemo(() => parseKey(keyTextIn), [keyTextIn]);
  const [form, setForm] = useState(key);
  useEffect(() => { setForm((f) => ({ ...f, ...key })); }, [keyTextIn]); // eslint-disable-line react-hooks/exhaustive-deps
  const haveKey = ds && ds.key.every((c) => key[c]);
  // the search: rows matching whatever was typed (keys only), when the full key is not yet known
  const [rows, setRows] = useState(initial && initial.rows !== undefined ? initial.rows : null);
  const [result, setResult] = useState(initial && initial.result !== undefined ? initial.result : null);
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [more, setMore] = useState(initial && initial.more !== undefined ? initial.more : null);   // prior dates, for the two clocks
  const [hint, setHint] = useState(null);   // what to type, when Look up is pressed with nothing to look for
  const [history, setHistory] = useState(initial && initial.history !== undefined ? initial.history : null);   // the key across every date
  const [histErr, setHistErr] = useState(null);
  const [changed, setChanged] = useState(initial && initial.changed !== undefined ? initial.changed : null);   // what the files of the date moved
  const [scope, setScope] = useState((initial && initial.changed && initial.changed.scope) || "delivered");
  const [showAllDates, setShowAllDates] = useState(false);
  const mode = dmode === "changed" ? "changed" : "record";
  // the key across every date: the frame the date is picked in
  useEffect(() => {
    if (!ds || !haveKey || mode !== "record" || (initial && initial.history !== undefined)) return;
    setHistory(null); setHistErr(null);
    integration360Api.datapointHistory(ds.id, key).then(setHistory).catch(setHistErr);
  }, [ds && ds.id, keyTextIn, mode]); // eslint-disable-line react-hooks/exhaustive-deps
  const onDate = !!(history && history.dates && history.dates.some((x) => x.business_date === date));
  useEffect(() => {
    if (!ds || !haveKey || mode !== "record" || (initial && initial.result !== undefined)) return;
    if (history && !onDate) { setResult(null); return; }   // the key has no record on this date: the history says which dates it has
    setBusy(true); setErr(null); setResult(null); setMore(null);
    integration360Api.datapointVersions(ds.id, key, date).then((r) => { setResult(r); setBusy(false); }).catch((e) => { setErr(e); setBusy(false); });
  }, [ds && ds.id, keyTextIn, date, mode, history && onDate]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ds || mode !== "changed" || (initial && initial.changed !== undefined)) return;
    setBusy(true); setErr(null); setChanged(null);
    integration360Api.datapointChanged(ds.id, date, scope).then((r) => { setChanged(r); setBusy(false); }).catch((e) => { setErr(e); setBusy(false); });
  }, [ds && ds.id, date, mode, scope]); // eslint-disable-line react-hooks/exhaustive-deps
  const lookUp = () => {
    if (!ds) return;
    const full = ds.key.every((c) => String(form[c] || "").trim());
    if (full) { setHint(null); onPick && onPick({ ds: ds.id, k: keyText(form, ds.key) }); return; }
    if (![...ds.key, ...ds.search].some((c) => String(form[c] || "").trim())) { setHint(`Type ${ds.key.map(COL_WORD).join(" and ")} (the key), or ${ds.search.map(COL_WORD).join(" or ")}, then Look up.`); return; }
    setHint(null);
    setBusy(true); setErr(null); setRows(null);
    integration360Api.datapointSearch(ds.id, form, null).then((r) => { setRows(r.rows || []); setBusy(false); }).catch((e) => { setErr(e); setBusy(false); });
  };
  const widen = () => {
    if (!result || !ds) return;
    const bd = new Date(date + "T12:00:00Z");
    const prior = [];
    for (let k = 1; prior.length < 4 && k < 10; k++) { const d = new Date(bd.getTime() - k * 86400000); if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) prior.push(d.toISOString().slice(0, 10)); }
    setMore({});
    Promise.all(prior.map((d) => integration360Api.datapointVersions(ds.id, key, d).then((r) => [d, r]).catch(() => [d, null]))).then((pairs) => setMore(Object.fromEntries(pairs.filter(([, r]) => r))));
  };
  const tz = (result && result.tz) || null;
  const zone = zoneName(tz);
  const [at, setAt] = useState(null);           // version index the reader stands at; null = latest
  useEffect(() => { setAt(null); }, [result]);
  const [measure, setMeasure] = useState(null);
  const m0 = measure || (result && result.measures && result.measures[0]) || null;

  const panel = { background: P.panel, border: `1px solid ${P.border}`, borderRadius: 3, padding: "12px 16px", boxShadow: "0 3px 5px rgba(0,0,0,0.08)", marginTop: 12 };
  const input = { font: "inherit", fontSize: 12, padding: "5px 8px", border: `1px solid ${P.border}`, borderRadius: 3, background: P.panel, color: P.text, minWidth: 120 };
  const btn = (primary) => ({ font: "inherit", fontSize: 12, fontWeight: 700, padding: "6px 14px", border: `1px solid ${primary ? P.navy : P.border}`, borderRadius: 3, background: primary ? P.navy : P.panel, color: primary ? "#fff" : P.text, cursor: "pointer" });
  const th = { textAlign: "left", fontSize: 10.5, color: P.sub, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4, padding: "6px 8px", borderBottom: `1px solid ${P.border}`, whiteSpace: "nowrap" };
  const td = { padding: "6px 8px", borderBottom: `1px solid ${P.panel2}`, fontSize: 12, verticalAlign: "top" };
  const tone = (v) => P[versionTone(v)] || P.idle;

  // ---------------------------------------------------------------- notices
  const notice = (kind, text, sub) => (
    <div data-datapoint-notice={kind} style={{ ...panel, borderLeft: `4px solid ${kind === "denied" ? P.failed : kind === "off" ? P.waiting : P.loading}`, background: kind === "denied" ? P.dangerBg : kind === "off" ? P.warningBg : P.panel }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: P.text }}>{text}</div>
      {sub && <div style={{ fontSize: 12, color: P.sub, marginTop: 4 }}>{sub}</div>}
    </div>);
  const explain = (e) => {
    if (!e) return null;
    if (e.status === 403) return notice("denied", "Data point values need the Data point values permission.", "Holdings and amounts are business values. A security administrator grants the datapoint_values module in Security Entitlement; the refusal has been written down.");
    if (e.status === 503) return notice("off", "The hub is not connected for data point values.", `${e.detail || "the control connection is not set"}. Connect the control (RAW and registry) and staging (stage 2) connections in Admin.`);
    if (e.status === 502) return notice("off", "The hub could not answer this lookup.", e.detail || String(e.message || e));
    if (e.status === 404) return notice("off", "That dataset is not configured.", e.detail || "");
    if (e.status === 400) return notice("hint", e.detail || "Nothing to look for.");
    return notice("off", "The service did not answer.", String(e.message || e).replace(/^\d{3}\s*/, ""));
  };

  // ---------------------------------------------------------------- the lookup
  const pill = (on) => ({ font: "inherit", fontSize: 11.5, fontWeight: 700, padding: "5px 12px", border: "none", cursor: "pointer", background: on ? P.navy : P.panel, color: on ? "#fff" : P.text });
  const header = (
    <div data-datapoint="lookup" style={{ ...panel, marginTop: 12 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap" }}>
        <div data-datapoint-mode style={{ display: "flex", border: `1px solid ${P.border}`, borderRadius: 3, overflow: "hidden", alignSelf: "flex-end" }}>
          <button type="button" aria-pressed={mode === "record"} onClick={() => onPick && onPick({ ds: ds && ds.id, k: keyTextIn || null, dm: "record" })} style={pill(mode === "record")}>One record</button>
          <button type="button" aria-pressed={mode === "changed"} onClick={() => onPick && onPick({ ds: ds && ds.id, k: keyTextIn || null, dm: "changed" })} style={pill(mode === "changed")}>What changed on {date}</button>
        </div>
        <label style={{ fontSize: 11, color: P.sub }}>record<br />
          <select data-datapoint-dataset value={ds ? ds.id : ""} onChange={(e) => onPick && onPick({ ds: e.target.value, k: null })} style={{ ...input, minWidth: 190 }}>
            {datasets.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            {!datasets.length && <option value="">no dataset configured</option>}
          </select>
        </label>
        {mode === "record" && ds && [...ds.search, ...ds.key].map((c) => (
          <label key={c} style={{ fontSize: 11, color: P.sub }}>{COL_WORD(c)}{ds.key.includes(c) ? " (key)" : ""}<br />
            <input data-datapoint-field={c} value={form[c] || ""} onChange={(e) => setForm({ ...form, [c]: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") lookUp(); }} style={input} />
          </label>))}
        {mode === "record" && <button type="button" data-datapoint-lookup onClick={lookUp} disabled={!ds || busy} style={btn(true)}>{busy ? "Reading…" : "Look up"}</button>}
        {mode === "changed" && <div data-datapoint-scope style={{ display: "flex", border: `1px solid ${P.border}`, borderRadius: 3, overflow: "hidden", alignSelf: "flex-end" }}>
          <button type="button" aria-pressed={scope === "delivered"} onClick={() => setScope("delivered")} style={pill(scope === "delivered")} title="the change files delivered on this date, against what the hub held before">files of the date</button>
          <button type="button" aria-pressed={scope === "record"} onClick={() => setScope("record")} disabled={!(ds && ds.as_of)} style={{ ...pill(scope === "record"), opacity: ds && ds.as_of ? 1 : 0.5 }} title="the records OF this date that later files corrected">records of the date</button>
        </div>}
        <span style={{ fontSize: 11, color: P.sub, flex: "1 1 220px" }}>Read live from the hub when you look; nothing is copied into Integration 360. Every lookup is written down (who, which key, when).{cat && cat.gate ? ` Gate: ${cat.gate}.` : ""}</span>
      </div>
      {ds && mode === "record" && <div style={{ fontSize: 11, color: P.sub, marginTop: 8 }}>
        Type a key, or an account and instrument, and Look up: the search runs across every date. Versions come from <b>{ds.versions.map((v) => v.table).join(", ")}</b> (each row stamped with the file and row it came from); "now" is <b>{ds.now ? ds.now.table : "not configured"}</b>.
      </div>}
      {ds && mode === "changed" && <div style={{ fontSize: 11, color: P.sub, marginTop: 8 }}>
        Every record the change feed moved: each row of the change files is set against the version the hub held before it, and only the ones where a value moved are listed. Use the date stepper above to move the date.
      </div>}
    </div>);

  if (catErr) return <>{header}{explain(catErr)}</>;
  if (cat && cat.available === false) return <>{header}{notice("off", "The hub is not connected for data point values.", `${cat.reason}. Connect the control and staging connections in Admin; the datasets are configured.`)}</>;

  // ---------------------------------------------------------------- search results
  const results = rows && !haveKey && mode === "record" && (
    <div data-datapoint="rows" style={panel}>
      <div style={{ fontSize: 12.5, fontWeight: 700, color: P.text, marginBottom: 6 }}>{rows.length ? `${rows.length} record${rows.length === 1 ? "" : "s"} match across every date · pick one to see its history` : "No record matches on any date."}</div>
      {rows.length > 0 && <table style={{ borderCollapse: "collapse", width: "100%" }}><thead><tr>{[...ds.key, ...ds.search.filter((c) => !ds.key.includes(c))].map((c) => <th key={c} style={th}>{COL_WORD(c)}</th>)}<th style={th}>first seen</th><th style={th}>last seen</th><th style={{ ...th, textAlign: "right" }}>dates</th><th style={th} /></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} data-datapoint-row>{[...ds.key, ...ds.search.filter((c) => !ds.key.includes(c))].map((c) => <td key={c} style={{ ...td, fontFamily: MONO }}>{fmtVal(r[c])}</td>)}
          <td style={{ ...td, fontFamily: MONO }}>{r.first_seen || r.business_date}</td><td style={{ ...td, fontFamily: MONO }}>{r.last_seen || r.business_date}</td><td style={{ ...td, fontFamily: MONO, textAlign: "right" }}>{r.dates_seen != null ? fmtVal(r.dates_seen) : "·"}</td>
          <td style={td}><button type="button" onClick={() => onPick && onPick({ ds: ds.id, k: keyText(r, ds.key), end: r.last_seen || r.business_date })} style={btn(false)}>history</button></td></tr>)}</tbody></table>}
    </div>);

  // ---------------------------------------------------------------- what changed on the date
  if (mode === "changed") {
    const c = changed;
    const kcols = (c && c.key_columns) || (ds ? ds.key : []);
    const list = (c && c.rows) || [];
    const zone0 = zoneName((c && c.tz) || null);
    return (<div data-datapoint="changed" style={{ fontFamily: P.font }}>
      {header}{explain(err)}
      {!c && !err && <div data-datapoint="loading" style={{ fontSize: 12, color: P.sub, marginTop: 12 }}>Reading the change files of {date} from the hub…</div>}
      {c && <div style={panel}>
        <div data-datapoint-changed-summary style={{ fontSize: 13.5, lineHeight: 1.5, color: P.text, borderLeft: `4px solid ${list.length ? P.waiting : P.complete}`, padding: "8px 14px", background: list.length ? P.warningBg : P.successBg, borderRadius: 3 }}>
          <b>{c.name} · {c.scope === "record" ? `records of ${date} corrected by later files` : `the change files of ${date}`}.</b>{" "}
          {c.reason ? c.reason : `${fmtVal(c.counts.read)} change row${c.counts.read === 1 ? "" : "s"} read${c.counts.truncated ? " (the first; narrow the date to see the rest)" : ""}: ${fmtVal(list.length)} moved a value, ${fmtVal(c.counts.unchanged)} re-sent what the hub already held.`}
        </div>
        {list.length > 0 && <table style={{ borderCollapse: "collapse", width: "100%", marginTop: 8 }}><thead><tr>{kcols.map((k) => <th key={k} style={th}>{COL_WORD(k)}</th>)}<th style={th}>record of</th><th style={th}>what moved</th><th style={th}>carried by</th><th style={th}>known at ({zone0})</th><th style={th} /></tr></thead>
          <tbody>{list.map((r, i) => <tr key={i} data-datapoint-changed-row>
            {kcols.map((k) => <td key={k} style={{ ...td, fontFamily: MONO }}>{fmtVal(r.key[k])}</td>)}
            <td style={{ ...td, fontFamily: MONO }}>{r.record_date || "·"}{r.prior ? <div style={{ fontSize: 10.5, color: P.sub }}>against the {r.prior.kind === "delivery" ? "delivery" : `change of ${r.prior.file_date}`}</div> : <div style={{ fontSize: 10.5, color: P.sub }}>no earlier version found</div>}</td>
            <td style={td}>{r.changes.map((ch) => <div key={ch.column} style={{ fontFamily: MONO, whiteSpace: "nowrap" }}><span style={{ color: P.sub }}>{COL_WORD(ch.column)}</span> {fmtVal(ch.from)} <span style={{ color: P.failed, fontWeight: 700 }}>→ {fmtVal(ch.to)}</span></div>)}
              {r.adjustment && r.adjustment.differs && <div data-datapoint-adjustment style={{ fontFamily: MONO, fontSize: 11, color: P.sub }}>stated by the file: {COL_WORD(r.adjustment.type)} {fmtVal(r.adjustment.from)} → {fmtVal(r.adjustment.to)}</div>}</td>
            <td style={{ ...td, fontSize: 11 }}>{r.file && r.file.name ? r.file.name : "·"}{r.file && r.file.row != null ? ` · row ${fmtVal(r.file.row)}` : ""}{r.changed_on ? <div style={{ color: P.sub }}>source says changed {r.changed_on}</div> : null}</td>
            <td style={{ ...td, fontFamily: MONO, whiteSpace: "nowrap" }}>{r.known_at ? whenSaid(utcToZone(r.known_at, (c && c.tz) || null)) : "·"}</td>
            <td style={td}><button type="button" onClick={() => onPick && onPick({ ds: ds.id, k: keyText(r.key, kcols), end: r.record_date || date, dm: "record" })} style={btn(false)}>open</button></td>
          </tr>)}</tbody></table>}
        {c.sources && c.sources.some((x) => !x.ok) && <div style={{ fontSize: 11, color: P.failed, marginTop: 6 }}>Not read: {c.sources.filter((x) => !x.ok).map((x) => `${x.table} (${x.reason})`).join("; ")}</div>}
      </div>}
    </div>);
  }

  // ---------------------------------------------------------------- the key across every date
  const histPanel = haveKey && (history || histErr) && (() => {
    if (histErr) return explain(histErr);
    const h = history;
    const all = h.dates || [];
    const m = (h.measures && h.measures[0]) || null;
    const shown = showAllDates || all.length <= 8 ? all : all.slice(0, 8);
    const sm = h.summary || {};
    return (<div data-datapoint="history" style={panel}>
      <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: P.text }}>{h.name} · {Object.entries(h.key).map(([k, val]) => `${COL_WORD(k)} ${val}`).join(" · ")} · across dates</div>
        <span data-datapoint-history-summary style={{ fontSize: 11.5, color: P.sub }}>{all.length ? `seen on ${fmtVal(sm.dates)} date${sm.dates === 1 ? "" : "s"} (${sm.first} to ${sm.last}) · ${fmtVal(sm.corrected)} corrected after delivery · ${fmtVal(sm.now_differs)} where stage 2 differs from the latest file` : "the hub holds no row for this key on any date"}</span>
      </div>
      {all.length > 0 && <table style={{ borderCollapse: "collapse", width: "100%", marginTop: 6 }}><thead><tr><th style={th}>business date</th><th style={th}>delivered</th><th style={{ ...th, textAlign: "right" }}>versions</th><th style={{ ...th, textAlign: "right" }}>corrections</th><th style={th}>{m ? COL_WORD(m) : "value"} · original → latest</th><th style={th}>stage 2 now</th><th style={th}>latest known</th><th style={th} /></tr></thead>
        <tbody>{shown.map((x) => {
          const on = x.business_date === date;
          const tone0 = x.now_differs ? P.failed : x.corrections ? P.waiting : x.delivered ? P.complete : P.idle;
          return (<tr key={x.business_date} data-datapoint-date={x.business_date} aria-pressed={on} onClick={() => onPick && onPick({ ds: ds.id, k: keyTextIn, end: x.business_date })} style={{ background: on ? P.panel2 : "transparent", cursor: "pointer" }}>
            <td style={{ ...td, fontFamily: MONO, fontWeight: on ? 700 : 400 }}><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 9, background: tone0, marginRight: 6, verticalAlign: "middle" }} />{x.business_date}</td>
            <td style={td}>{x.delivered ? "yes" : <span style={{ color: P.waiting }}>change feed only</span>}</td>
            <td style={{ ...td, fontFamily: MONO, textAlign: "right" }}>{fmtVal(x.versions)}</td>
            <td style={{ ...td, fontFamily: MONO, textAlign: "right", color: x.corrections ? P.waiting : P.sub, fontWeight: x.corrections ? 700 : 400 }}>{fmtVal(x.corrections)}</td>
            <td style={{ ...td, fontFamily: MONO }}>{m ? <>{fmtVal(x.original ? x.original[m] : null)}{x.latest && x.original && x.latest[m] !== x.original[m] ? <span style={{ color: P.waiting, fontWeight: 700 }}>{" → " + fmtVal(x.latest[m])}</span> : null}</> : "·"}</td>
            <td style={{ ...td, fontFamily: MONO, color: x.now_differs ? P.failed : P.text, fontWeight: x.now_differs ? 700 : 400 }}>{x.now && m ? fmtVal(x.now[m]) + (x.now_differs ? " ≠" : "") : <span style={{ color: P.sub }}>no row</span>}</td>
            <td style={{ ...td, fontFamily: MONO, whiteSpace: "nowrap" }}>{x.latest_known_at ? whenSaid(utcToZone(x.latest_known_at, h.tz || null)) : "·"}</td>
            <td style={td}>{on ? <span style={{ fontSize: 11, color: P.sub }}>shown below</span> : <span style={{ fontSize: 11, color: P.loading, textDecoration: "underline" }}>open</span>}</td>
          </tr>);
        })}</tbody></table>}
      {all.length > 8 && <button type="button" data-datapoint-history-more onClick={() => setShowAllDates(!showAllDates)} style={{ ...btn(false), marginTop: 6 }}>{showAllDates ? "fewer dates" : `all ${all.length} dates`}</button>}
      {all.length > 0 && !onDate && <div data-datapoint-notice="hint" style={{ fontSize: 12, color: P.sub, marginTop: 8 }}>No row for this key on {date}. Pick a date above; the latest is {sm.last}.</div>}
    </div>);
  })();

  if (!haveKey) return <>{header}{hint && notice("hint", hint)}{explain(err)}{results}{!rows && !err && ds && <div style={{ fontSize: 12, color: P.sub, marginTop: 12 }}>Type a key, or an account and instrument, and press Look up. Pipeline time travel is one switch away: Pipelines, above.</div>}</>;
  if (err) return <>{header}{histPanel}{explain(err)}</>;
  if (!result) return <>{header}{histPanel}{!(history && !onDate) && <div data-datapoint="loading" style={{ fontSize: 12, color: P.sub, marginTop: 12 }}>Reading every version of this record from the hub…</div>}</>;

  // ---------------------------------------------------------------- the story
  const vs = result.versions || [];
  const ms = moments(result, tz);
  const idx = at == null ? Math.max(0, vs.length - 1) : at;
  const v = standing(result, idx);
  const now = result.now;
  const diff = nowDiffers(result, idx);
  const bad = (now && now.differs_from_latest) || vs.some((x) => x.kind === "re-delivery");
  const story = sentence(result, tz);
  const bandTone = bad ? P.failed : vs.some((x) => x.kind === "correction" || x.late) ? P.waiting : P.complete;
  const bandBg = bad ? P.dangerBg : vs.some((x) => x.kind === "correction" || x.late) ? P.warningBg : P.successBg;
  const changes = changeRows(result, tz);
  const grid = twoClocks({ ...(more || {}), [result.business_date]: result }, m0, tz);
  const night = (x) => onOpenNight && onOpenNight({ pipeline: result.pipeline, date: x.row_business_date, as_of: x.known_at });

  return (
    <div data-datapoint="versions" style={{ fontFamily: P.font }}>
      {header}
      {histPanel}
      <div style={panel}>
        <div data-datapoint-sentence style={{ fontSize: 13.5, lineHeight: 1.5, color: P.text, borderLeft: `4px solid ${bandTone}`, padding: "8px 14px", background: bandBg, borderRadius: 3 }}>
          <b>{result.name} · {Object.entries(result.key).map(([k, val]) => `${COL_WORD(k)} ${val}`).join(" · ")} · {result.business_date}.</b> {story}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11.5, color: P.sub, whiteSpace: "nowrap" }}>{vs.length} version{vs.length === 1 ? "" : "s"} · stand at</span>
          <input data-datapoint-slider type="range" min={0} max={Math.max(0, vs.length - 1)} value={idx} disabled={vs.length < 2} onChange={(e) => setAt(Number(e.target.value))} aria-label="version" style={{ flex: "1 1 200px" }} />
          <span style={{ fontFamily: MONO, fontSize: 12, color: P.text, whiteSpace: "nowrap" }}>{v ? `v${v.n} · ${whenSaid(utcToZone(v.known_at, tz))}` : ""} <span style={{ color: P.sub }}>{zone}{at == null ? " · latest" : ""}</span></span>
          {at != null && <button type="button" onClick={() => setAt(null)} style={btn(false)}>Latest</button>}
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
          {ms.map((m) => <button key={m.i} type="button" data-datapoint-version={m.i} aria-pressed={m.i === idx} onClick={() => setAt(m.i)} style={{ font: "inherit", fontSize: 11, padding: "3px 9px", borderRadius: 999, border: `1px solid ${m.i === idx ? P.navy : P.border}`, background: m.i === idx ? P.navy : P.panel, color: m.i === idx ? "#fff" : P.text, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}>
            <span style={{ width: 9, height: 9, borderRadius: 9, background: P[m.tone] || P.idle, display: "inline-block", border: m.i === idx ? "1px solid #fff" : "none" }} />{m.label} · {whenSaid(m.at)}{m.exact ? "" : " (load time unknown)"}
          </button>)}
        </div>
      </div>

      {v && <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 12 }}>
        <div data-datapoint-card="then" style={{ ...panel, marginTop: 0, borderLeft: `4px solid ${tone(v)}` }}>
          <div style={{ fontSize: 10.5, color: P.sub, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4 }}>As known at {whenSaid(utcToZone(v.known_at, tz))} {zone} · v{v.n} · {versionWord(v)}</div>
          <div style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "3px 12px", marginTop: 8, fontFamily: MONO, fontSize: 12 }}>
            {result.measures.map((m, i) => <React.Fragment key={m}><span style={{ color: P.sub }}>{COL_WORD(m)}</span><span style={{ fontWeight: i === 0 ? 700 : 400, fontSize: i === 0 ? 15 : 12 }}>{fmtVal(v.values[m])}</span></React.Fragment>)}
            {result.context.map((c) => <React.Fragment key={c}><span style={{ color: P.sub }}>{COL_WORD(c)}</span><span style={{ color: P.sub }}>{fmtVal(v.context[c])}</span></React.Fragment>)}
          </div>
          <div style={{ fontSize: 11, color: P.sub, marginTop: 8 }}>From <b>{v.feed || v.table}</b>{v.file && v.file.name ? ` · ${v.file.name}` : ""}{v.file && v.file.row != null ? ` · row ${fmtVal(v.file.row)}` : ""}{v.file && v.file.registry_id != null ? ` · registry ${v.file.registry_id}` : ""} · file of {v.row_business_date}
            {onOpenNight && result.pipeline && <> · <span role="link" tabIndex={0} data-datapoint-night onClick={() => night(v)} style={{ color: P.loading, cursor: "pointer", textDecoration: "underline" }}>see that night in pipeline time travel</span></>}</div>
        </div>
        <div data-datapoint-card="now" style={{ ...panel, marginTop: 0, borderLeft: `4px solid ${diff.length ? P.failed : P.complete}` }}>
          <div style={{ fontSize: 10.5, color: P.sub, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4 }}>Now · {now ? now.table : "stage 2 not configured"}{now && now.differs_from_latest ? " · differs from the latest file" : ""}</div>
          {now && now.values ? <div style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "3px 12px", marginTop: 8, fontFamily: MONO, fontSize: 12 }}>
            {result.measures.map((m, i) => <React.Fragment key={m}><span style={{ color: P.sub }}>{COL_WORD(m)}</span><span data-datapoint-now={m} style={{ fontWeight: i === 0 ? 700 : 400, fontSize: i === 0 ? 15 : 12, color: diff.includes(m) ? P.failed : P.text }}>{fmtVal(now.values[m])}{diff.includes(m) ? " ≠" : ""}</span></React.Fragment>)}
            {result.context.map((c) => <React.Fragment key={c}><span style={{ color: P.sub }}>{COL_WORD(c)}</span><span style={{ color: P.sub }}>{fmtVal(now.context[c])}</span></React.Fragment>)}
          </div> : <div style={{ fontSize: 12, color: P.sub, marginTop: 8 }}>{now ? now.reason || "no row" : "configure now.table in the datasets file"}</div>}
          <div style={{ fontSize: 11, color: P.sub, marginTop: 8 }}>{diff.length ? `${diff.length} column${diff.length === 1 ? "" : "s"} differ${diff.length === 1 ? "s" : ""} from the version you stand at: ${diff.map(COL_WORD).join(", ")}.` : "The same as the version you stand at."}</div>
        </div>
      </div>}

      <div data-datapoint="changes" style={panel}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: P.text }}>What changed, and which file carried it</div>
        {changes.length ? <table style={{ borderCollapse: "collapse", width: "100%", marginTop: 6 }}><thead><tr><th style={th}>version</th><th style={th}>known at ({zone})</th><th style={th}>column</th><th style={th}>from</th><th style={th}>to</th><th style={th}>carried by</th><th style={th}>file of</th></tr></thead>
          <tbody>{changes.map((c, i) => <tr key={i} data-datapoint-change><td style={td}><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 9, background: tone(vs[c.n - 1]), marginRight: 6 }} />v{c.n} · {c.word}</td><td style={{ ...td, fontFamily: MONO }}>{whenSaid(c.at)}</td><td style={{ ...td, fontFamily: MONO }}>{c.column}{c.stated ? <span style={{ fontFamily: "inherit", color: P.sub, marginLeft: 6 }} title="The change file states this correction itself (adjustment type, old and new value)">stated by the file</span> : null}</td><td style={{ ...td, fontFamily: MONO }}>{fmtVal(c.from)}</td><td style={{ ...td, fontFamily: MONO, fontWeight: 700 }}>{fmtVal(c.to)}</td><td style={td}>{c.feed}{c.file ? ` · ${c.file}` : ""}{c.row != null ? ` row ${fmtVal(c.row)}` : ""}</td><td style={{ ...td, fontFamily: MONO }}>{c.business_date}</td></tr>)}</tbody></table>
          : <div style={{ fontSize: 12, color: P.sub, marginTop: 6 }}>{vs.length > 1 ? "Later files carried this key again but no measure moved." : "One version only: nothing has changed since the original delivery."}</div>}
      </div>

      <div data-datapoint="ledger" style={panel}>
        <div style={{ fontSize: 12.5, fontWeight: 700, color: P.text }}>Version ledger · every row the files delivered for this key</div>
        <table style={{ borderCollapse: "collapse", width: "100%", marginTop: 6 }}><thead><tr><th style={th}>v</th><th style={th}>what</th><th style={th}>known at ({zone})</th><th style={th}>file of</th><th style={th}>feed · file · row</th><th style={th}>status</th>{result.measures.slice(0, 4).map((m) => <th key={m} style={{ ...th, textAlign: "right" }}>{COL_WORD(m)}</th>)}</tr></thead>
          <tbody>{vs.map((x) => <tr key={x.n} data-datapoint-ledger={x.n} style={{ background: x.n - 1 === idx ? P.panel2 : "transparent" }}><td style={{ ...td, fontFamily: MONO }}>{x.n}</td><td style={td}><span style={{ display: "inline-block", width: 9, height: 9, borderRadius: 9, background: tone(x), marginRight: 6 }} />{versionWord(x)}</td><td style={{ ...td, fontFamily: MONO }}>{whenSaid(utcToZone(x.known_at, tz))}{x.known_at_exact === false ? " ?" : ""}</td><td style={{ ...td, fontFamily: MONO }}>{x.row_business_date}</td><td style={td}>{x.feed || x.table}{x.file && x.file.name ? ` · ${x.file.name}` : ""}{x.file && x.file.row != null ? ` · row ${fmtVal(x.file.row)}` : ""}</td><td style={td}>{x.file && x.file.status}{x.adjustment && x.adjustment.type ? <div style={{ color: P.sub, fontSize: 11 }} data-datapoint-adjustment>states: {x.adjustment.type.toLowerCase().replace(/_/g, " ")} {fmtVal(x.adjustment.from)} → {fmtVal(x.adjustment.to)}</div> : null}</td>{result.measures.slice(0, 4).map((m) => <td key={m} style={{ ...td, fontFamily: MONO, textAlign: "right", fontWeight: x.changes.some((c) => c.column === m) ? 700 : 400 }}>{fmtVal(x.values[m])}</td>)}</tr>)}</tbody></table>
        {result.sources && result.sources.some((s) => !s.ok) && <div style={{ fontSize: 11, color: P.failed, marginTop: 6 }}>Not read: {result.sources.filter((s) => !s.ok).map((s) => `${s.table} (${s.reason})`).join("; ")}.</div>}
      </div>

      <div data-datapoint="clocks" style={panel}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: P.text }}>Two clocks</div>
          <span style={{ fontSize: 11.5, color: P.sub }}>columns are business dates, rows are the days the hub knew something; read down a column to see a value change after the fact</span>
          <select data-datapoint-measure value={m0 || ""} onChange={(e) => setMeasure(e.target.value)} style={{ ...input, minWidth: 160 }}>{result.measures.map((m) => <option key={m} value={m}>{COL_WORD(m)}</option>)}</select>
          {!more && <button type="button" data-datapoint-widen onClick={widen} style={btn(false)}>Also show the 4 prior business dates</button>}
          {more && !Object.keys(more).length && <span style={{ fontSize: 11.5, color: P.sub }}>reading the prior dates…</span>}
        </div>
        <table style={{ borderCollapse: "collapse", marginTop: 8 }}><thead><tr><th style={th}>known on ↓ · business date →</th>{grid.dates.map((d) => <th key={d} style={{ ...th, textAlign: "center" }}>{d}</th>)}</tr></thead>
          <tbody>{grid.rows.map((r) => <tr key={r.day} data-datapoint-clock-row={r.day}><td style={{ ...td, fontFamily: MONO, color: P.sub }}>{r.day}</td>{r.cells.map((c, j) => <td key={j} style={{ ...td, textAlign: "center" }}>{c ? <span data-changed={c.changed ? "1" : "0"} style={{ display: "inline-block", minWidth: 64, padding: "3px 8px", borderRadius: 3, fontFamily: MONO, background: c.changed ? P.dangerBg : c.first ? P.successBg : P.panel2, color: c.changed ? P.failed : P.text, fontWeight: c.changed ? 700 : 400 }}>{fmtVal(c.value)}</span> : <span style={{ color: P.muted }}>·</span>}</td>)}</tr>)}</tbody></table>
        <div style={{ fontSize: 11, color: P.sub, marginTop: 6 }}>Green: first known. Red: changed from the day before, the day the hub learned the past had changed. Times on the {zone} clock.</div>
      </div>
    </div>);
}
