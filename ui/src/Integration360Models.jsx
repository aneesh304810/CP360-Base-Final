import React from "react";

/**
 * The dbt models of a pipeline as the manifest describes them: by layer, with what the YAML documented, how each is built
 * (materialization, reads, joins, filters, grouping), its tests, and for the business date the rows held and tests failing on
 * it. One model opens in full: its documentation, its logic as a structure (never the SQL), and each column with its rule, its
 * source columns, its tests and the rows held on it. Pure drawing: the catalogue and the opened model come in as props.
 */
const MONO = "ui-monospace, Menlo, monospace";
const TEAL = "#0e8f7e", RED = "#cc3344", AMBER = "#e0a13d", NAVY = "#10193b";
const n = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString());

/** The layers as the Lineage tab draws them: the medallion name beside the hub's own, a tint, what the layer means. */
export const LAYERS = {
  SRC: { title: "Source files", c: "#c9a227", fg: "#8a6d1f", means: "as the vendor sends them" },
  STG1: { title: "Bronze · RAW", c: "#b5651d", fg: "#a0522d", means: "the loader fills · as delivered" },
  STG2: { title: "Silver · Stage 2", c: "#7f8c9a", fg: "#5b6b7a", means: "typed, checked, merged on keys" },
  DWH: { title: "Gold · Marts", c: "#d4a017", fg: "#8a6a00", means: "the published shape" },
};
const LAYER_ORDER = ["SRC", "STG1", "STG2", "DWH"];
/** Where a Silver model sits: its folder in the dbt project when the manifest says, else its name. */
export const sublayerOf = (m) => {
  if (m.stage !== "STG2") return "";
  const sub = String(m.sublayer || "").toLowerCase();
  if (sub === "staging" || sub === "intermediate") return sub;
  const path = String(m.path || "").toLowerCase();
  if (/\/staging\//.test(path)) return "staging";
  if (/\/intermediate\//.test(path)) return "intermediate";
  return /^(stg|stage)[_ ]/.test(String(m.name || "").toLowerCase()) ? "staging" : "intermediate";
};
const F = (m) => ["fail", "error", "failed"].includes(String((m.test && m.test.status) || ""));
/** The tone of a model for the date: red when a test fails, amber when rows are held or a test warns, green otherwise. */
export const toneOf = (m) => (m.failing ? "red" : m.held || m.warning ? "amber" : m.resource_type === "source" ? "grey" : "green");
const TONE_C = { red: "#cc3344", amber: "#b8800f", green: "#1f8f4e", grey: "#9aa5b1" };
/** Which layer opens first: the first with a failing test, else the first with rows held, else the first with models. */
export function firstLayer(models) {
  const has = (f) => LAYER_ORDER.find((st) => models.some((m) => m.stage === st && f(m)));
  return has((m) => m.failing) || has((m) => m.held) || has(() => true) || "STG2";
}

const MAT_WORD = { view: "view, rebuilt on each run", table: "table, rebuilt on each run", incremental: "incremental: the date's rows are merged in", ephemeral: "folded into the models that read it", source: "source table the loader fills", seed: "seed", snapshot: "snapshot" };

function Pill({ t, children, tone }) {
  const bg = tone === "red" ? "#fae0e2" : tone === "amber" ? "#fdf1d8" : tone === "teal" ? "#e6f4f2" : t.panel2 || "#f1f3f8";
  const fg = tone === "red" ? RED : tone === "amber" ? "#b8800f" : tone === "teal" ? TEAL : t.sub;
  return <span style={{ display: "inline-block", fontSize: 10.5, fontWeight: 700, padding: "1px 7px", borderRadius: 999, background: bg, color: fg, marginRight: 4 }}>{children}</span>;
}

function LayerTable({ th, rows, onOpen }) {
  return (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead><tr style={{ textAlign: "left", color: th.sub, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.4 }}>{["Model", "What it is", "How it is built", "Reads", "Columns", "Tests", "Held", "Failing"].map((h) => <th key={h} style={{ padding: "6px 10px", fontWeight: 700 }}>{h}</th>)}</tr></thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.uid} data-model-row={m.name} style={{ borderTop: `1px solid ${th.border}`, cursor: onOpen ? "pointer" : "default" }} onClick={() => onOpen && onOpen(m.name)}>
                  <td style={{ padding: "6px 10px", fontFamily: MONO, fontWeight: 600, color: th.text, whiteSpace: "nowrap" }}>{m.name}{m.unresolved && <div style={{ fontSize: 10, color: "#b8800f", fontFamily: "inherit", fontWeight: 500 }}>table level only</div>}</td>
                  <td style={{ padding: "6px 10px", color: m.description ? th.text : th.sub, maxWidth: 360 }}>{m.description || <i>not documented in the YAML</i>}</td>
                  <td style={{ padding: "6px 10px", color: th.text, whiteSpace: "nowrap" }}>
                    {m.materialized ? MAT_WORD[m.materialized] || m.materialized : "—"}{m.incremental_strategy ? ` (${m.incremental_strategy})` : ""}
                    <div style={{ fontSize: 10.5, color: th.sub }}>{[m.joins ? `${m.joins} join${m.joins > 1 ? "s" : ""}` : "", m.filters ? `${m.filters} filter${m.filters > 1 ? "s" : ""}` : "", m.aggregates && m.aggregates.length ? m.aggregates.join(", ").toLowerCase() : "", m.ctes ? `${m.ctes} step${m.ctes > 1 ? "s" : ""}` : "", m.unique_key && m.unique_key.length ? `key ${m.unique_key.join(", ")}` : ""].filter(Boolean).join(" · ")}</div>
                  </td>
                  <td style={{ padding: "6px 10px", fontFamily: MONO, fontSize: 11, color: th.sub }}>{(m.reads || []).join(", ") || "—"}</td>
                  <td style={{ padding: "6px 10px", color: th.text }}>{n(m.columns)}{m.documented_columns ? <span style={{ color: th.sub, fontSize: 10.5 }}> ({m.documented_columns} documented)</span> : null}</td>
                  <td style={{ padding: "6px 10px", color: th.text }}>{n(m.tests)}</td>
                  <td style={{ padding: "6px 10px", color: m.held ? RED : th.sub, fontWeight: m.held ? 700 : 400 }}>{m.held ? n(m.held) : "—"}</td>
                  <td style={{ padding: "6px 10px", color: m.failing ? RED : m.warning ? "#b8800f" : th.sub }}>{m.failing ? `${m.failing} failing` : m.warning ? `${m.warning} warning` : "—"}</td>
                </tr>))}
            </tbody>
          </table>);
}

const Eyebrow = ({ th, children, color }) => <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.8, textTransform: "uppercase", color: color || th.sub }}>{children}</div>;

/** The catalogue by layer: a tile per layer with the day's numbers, the models listed by layer and sub-layer on the left with a
 * health dot each, and on the right the chosen model in full, or the chosen layer's table. "One table" is the old long table. */
export function Catalogue({ t = {}, models, model, onOpen, onBack, onColumn, onLineage, view = "layers", onView, layer, onLayer }) {
  const th = { text: t.text || NAVY, sub: t.sub || "#5a6480", border: t.border || "#dfe3ec", panel: t.panel || "#fff", panel2: t.panel2 || "#f6f7fb" };
  const [find, setFind] = React.useState("");
  const [only, setOnly] = React.useState("");                 // "" | "failing" | "held"
  const [layerLocal, setLayerLocal] = React.useState(null);
  if (!models) return <div style={{ fontSize: 12, color: th.sub, padding: 12 }}>Reading the models…</div>;
  if (!models.available) return (
    <div data-models-none style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "12px 14px", fontSize: 12.5, color: th.text }}>
      <b>No dbt manifest has been read yet.</b> <span style={{ color: th.sub }}>{models.reason}</span>
      <div style={{ fontSize: 11.5, color: th.sub, marginTop: 6 }}>Mount the dbt artifacts on the Admin page, or run <span style={{ fontFamily: MONO }}>dbt compile</span> on the project and post its <span style={{ fontFamily: MONO }}>target/manifest.json</span> to the ingest endpoint. The models, their documentation and their logic come from that one file.</div>
    </div>);
  const all = models.models;
  const byStage = {}; all.forEach((m) => { (byStage[m.stage] = byStage[m.stage] || []).push(m); });
  const stages = LAYER_ORDER.filter((st) => (byStage[st] || []).length);
  const active = (layer && stages.includes(layer) ? layer : null) || (layerLocal && stages.includes(layerLocal) ? layerLocal : null) || (model && model.stage && stages.includes(model.stage) ? model.stage : null) || firstLayer(all);
  const pickLayer = (st) => { setLayerLocal(st); if (onLayer) onLayer(st); };
  const sum = (rows, k) => rows.reduce((a, m) => a + (Number(m[k]) || 0), 0);
  const f = find.trim().toLowerCase();
  const keep = (m) => (!f || m.name.toLowerCase().includes(f) || String(m.table || "").toLowerCase().includes(f)) && (only !== "failing" || m.failing) && (only !== "held" || m.held);
  const ghost = (on) => ({ font: "inherit", fontSize: 10.5, padding: "3px 9px", cursor: "pointer", border: `1px solid ${on ? th.text : th.border}`, borderRadius: 6, background: on ? th.text : th.panel, color: on ? "#fff" : th.text, fontWeight: on ? 700 : 500 });
  const head = (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8, fontSize: 11.5, color: th.sub }}>
      <Pill t={th} tone="teal">LIVE · dbt manifest {String(models.manifest_hash || "").slice(0, 8)}</Pill>
      <span>{all.length} models and sources</span>
      {models.business_date && <span>· the rows held and tests failing are for <b style={{ fontFamily: MONO, color: th.text }}>{models.business_date}</b></span>}
      <span data-models-view={view} style={{ marginLeft: "auto", display: "inline-flex", gap: 2 }}>
        {[["layers", "By layer"], ["table", "One table"]].map(([v, l]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => onView && onView(v)} style={ghost(view === v)}>{l}</button>)}
      </span>
    </div>);
  if (view === "table") return (
    <div data-models style={{ marginTop: 10 }}>
      {head}
      {stages.map((st) => (
        <div key={st} data-layer={st} style={{ background: th.panel, border: `1px solid ${th.border}`, borderTop: `3px solid ${LAYERS[st].c}`, borderRadius: 10, overflow: "hidden", marginBottom: 10 }}>
          <div style={{ padding: "8px 14px", borderBottom: `1px solid ${th.border}`, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4, color: LAYERS[st].fg, background: th.panel2 }}>{LAYERS[st].title} · {byStage[st].length} <span style={{ fontWeight: 400, textTransform: "none", letterSpacing: 0, color: th.sub }}>· {LAYERS[st].means}</span></div>
          <LayerTable th={th} rows={byStage[st]} onOpen={onOpen} />
        </div>))}
    </div>);
  const tiles = stages.map((st) => {
    const rows = byStage[st], views = rows.filter((m) => m.materialized === "view").length, inc = rows.filter((m) => m.materialized === "incremental").length, tests = sum(rows, "tests"), failing = sum(rows, "failing"), held = sum(rows, "held"), warning = sum(rows, "warning");
    const parts = st === "STG1" ? [`${rows.length} the loader fills`, tests ? `${n(tests)} tests` : "no tests: counts reconciled to the trailer"]
      : [st === "STG2" ? `${rows.filter((m) => sublayerOf(m) === "staging").length} staging · ${rows.filter((m) => sublayerOf(m) === "intermediate").length} intermediate` : `${views} views · ${inc} incremental`, `${n(tests)} tests`];
    return (
      <div key={st} role="button" tabIndex={0} data-layer-tile={st} aria-pressed={active === st} onClick={() => pickLayer(st)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") pickLayer(st); }}
        style={{ flex: 1, minWidth: 0, cursor: "pointer", background: th.panel, border: `1px solid ${th.border}`, borderTop: `4px solid ${LAYERS[st].c}`, borderRadius: 10, padding: "9px 12px", outline: active === st ? `2px solid ${th.text}` : "none", outlineOffset: -1 }}>
        <Eyebrow th={th} color={LAYERS[st].fg}>{LAYERS[st].title}</Eyebrow>
        <div style={{ fontSize: 20, fontWeight: 800, color: th.text, lineHeight: 1.2 }}>{rows.length} <span style={{ fontSize: 11, fontWeight: 600, color: th.sub }}>{st === "STG1" ? "tables" : "models"}</span></div>
        <div style={{ fontSize: 10.5, color: th.sub, marginTop: 2 }}>{parts.join(" · ")}{failing ? <> · <b style={{ color: RED }}>{failing} failing</b></> : null}{held ? <> · <b style={{ color: "#b8800f" }}>{n(held)} held</b></> : null}{warning && !failing && !held ? <> · <b style={{ color: "#b8800f" }}>{warning} warning</b></> : null}</div>
      </div>);
  });
  const row = (m) => {
    const on = model && model.name === m.name, tone = toneOf(m);
    const right = m.failing ? `${m.columns} · ${m.failing} failing` : m.held ? `${m.columns} · ${n(m.held)} held` : m.warning ? `${m.columns} · ${m.warning} warn` : `${m.columns} · ${m.tests} test${m.tests === 1 ? "" : "s"}`;
    return (
      <div key={m.uid} role="button" tabIndex={0} data-model={m.name} data-model-tone={tone} aria-pressed={!!on} onClick={() => onOpen && onOpen(m.name)} onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && onOpen) onOpen(m.name); }}
        style={{ display: "flex", alignItems: "center", gap: 7, padding: "3px 8px 3px 10px", borderRadius: 5, cursor: "pointer", background: on ? `${LAYERS[m.stage].c}22` : "transparent", fontWeight: on ? 700 : 400 }}>
        <span style={{ width: 7, height: 7, borderRadius: 7, background: TONE_C[tone], flex: "0 0 7px" }} />
        <span style={{ fontFamily: MONO, fontSize: 11.5, color: th.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{m.name}</span>
        <span style={{ fontFamily: MONO, fontSize: 10, color: tone === "red" ? RED : tone === "amber" ? "#b8800f" : th.sub, whiteSpace: "nowrap" }}>{right}</span>
      </div>);
  };
  const group = (st) => {
    const rows = byStage[st].filter(keep);
    const open = st === active;
    const subs = st === "STG2" ? [["staging", "Staging · views, rebuilt each run"], ["intermediate", "Intermediate · merges on keys"]] : [["", ""]];
    return (
      <div key={st} data-layer={st} data-layer-open={open ? "yes" : "no"} style={{ marginTop: 8 }}>
        <div role="button" tabIndex={0} onClick={() => pickLayer(st)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") pickLayer(st); }} style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "2px 8px", cursor: "pointer" }}>
          <Eyebrow th={th} color={LAYERS[st].fg}>{LAYERS[st].title}</Eyebrow><span style={{ fontSize: 10.5, color: th.sub }}>{rows.length}{f || only ? ` of ${byStage[st].length}` : ""} {open ? "▾" : "▸"}</span>
        </div>
        {open && subs.map(([k, label]) => { const list = k ? rows.filter((m) => sublayerOf(m) === k) : rows; if (!list.length) return null; return (
          <div key={k || st} data-sublayer={k || undefined}>
            {label && <div style={{ fontSize: 9, letterSpacing: 0.6, textTransform: "uppercase", color: "#8a98a6", margin: "4px 0 1px 10px" }}>{label} · {list.length}</div>}
            {list.map(row)}
          </div>); })}
        {open && !rows.length && <div style={{ fontSize: 11, color: th.sub, padding: "2px 10px" }}>none match</div>}
      </div>);
  };
  const detail = model && !model.error && model.columns ? model : null;
  return (
    <div data-models style={{ marginTop: 10 }}>
      {head}
      <div data-layer-tiles style={{ display: "flex", gap: 10 }}>{tiles}</div>
      <div style={{ display: "flex", gap: 0, marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, overflow: "hidden", alignItems: "stretch" }}>
        <aside data-models-list style={{ width: 300, flex: "0 0 300px", borderRight: `1px solid ${th.border}`, padding: "10px 8px", maxHeight: 720, overflow: "auto" }}>
          <div style={{ display: "flex", gap: 5 }}>
            <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="find a model…" aria-label="find a model" style={{ font: "inherit", fontSize: 11, padding: "4px 8px", border: `1px solid ${th.border}`, borderRadius: 6, flex: 1, minWidth: 0, background: th.panel, color: th.text }} />
            {[["failing", "failing"], ["held", "held"]].map(([k, l]) => <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly((v) => (v === k ? "" : k))} style={ghost(only === k)}>{l}</button>)}
          </div>
          {stages.map(group)}
          <div style={{ fontSize: 10.5, color: th.sub, marginTop: 10, padding: "0 8px" }}>A red model fails a test for the date; an amber one has rows held by its DQ flags or a warning. The filters show only those.</div>
        </aside>
        <div data-models-pane={detail ? "model" : "layer"} style={{ flex: 1, minWidth: 0, padding: "10px 14px", overflow: "auto" }}>
          {model && model.error && <div data-model-error style={{ fontSize: 12.5, color: th.text }}>{model.error}</div>}
          {model && !model.error && !detail && <div style={{ fontSize: 12, color: th.sub }}>Reading the model…</div>}
          {detail && <ModelDetail t={th} model={detail} onBack={onBack} onOpen={onOpen} onColumn={onColumn} onLineage={onLineage} inPane />}
          {!model && (
            <div data-layer-table={active}>
              <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}>
                <Eyebrow th={th} color={LAYERS[active].fg}>{LAYERS[active].title} · {byStage[active].length}</Eyebrow>
                <span style={{ fontSize: 11, color: th.sub }}>{LAYERS[active].means} · pick a model on the left to open it in full, or read the layer here</span>
              </div>
              <LayerTable th={th} rows={byStage[active].filter(keep)} onOpen={onOpen} />
            </div>)}
        </div>
      </div>
    </div>);
}

function Logic({ t, logic }) {
  if (!logic) return null;
  const th = t;
  const row = (label, body) => body ? <div style={{ display: "grid", gridTemplateColumns: "120px 1fr", gap: 8, padding: "4px 0", fontSize: 12 }}><span style={{ color: th.sub, fontWeight: 600 }}>{label}</span><span style={{ color: th.text }}>{body}</span></div> : null;
  const mono = (s) => <span style={{ fontFamily: MONO, fontSize: 11.5 }}>{s}</span>;
  return (
    <div data-model-logic style={{ marginTop: 8 }}>
      {row("Reads", logic.reads && logic.reads.length ? logic.reads.map((r, i) => <span key={i}>{mono(r.relation)}{r.alias ? <span style={{ color: th.sub }}> as {r.alias}</span> : null}{r.cte ? <span style={{ color: th.sub }}> (a step above)</span> : null}{i < logic.reads.length - 1 ? ", " : ""}</span>) : null)}
      {row("Joins", logic.joins && logic.joins.length ? <div>{logic.joins.map((j, i) => <div key={i}>{j.kind.trim() || "INNER"} join {mono(j.relation)}{j.alias ? <span style={{ color: th.sub }}> as {j.alias}</span> : null}{j.on ? <> on {mono(j.on)}</> : null}</div>)}</div> : null)}
      {row("Keeps rows where", logic.filters && logic.filters.length ? <div>{logic.filters.map((f, i) => <div key={i}>{mono(f)}</div>)}</div> : null)}
      {row("Grouped by", logic.group_by && logic.group_by.length ? mono(logic.group_by.join(", ")) : null)}
      {row("Aggregates", logic.aggregates && logic.aggregates.length ? logic.aggregates.join(", ").toLowerCase() : null)}
      {row("Having", logic.having && logic.having.length ? mono(logic.having.join(" and ")) : null)}
      {row("Window", logic.window ? `${logic.window} window function${logic.window > 1 ? "s" : ""}${logic.qualify ? `, keeping ${logic.qualify}` : ""}` : null)}
      {row("Set operations", logic.unions ? `${logic.unions} union${logic.unions > 1 ? "s" : ""}` : null)}
      {logic.distinct ? row("Distinct", "yes") : null}
      {logic.cte_detail && logic.cte_detail.length ? row("Steps", <div>{logic.cte_detail.map((c, i) => <div key={i} style={{ marginBottom: 2 }}>{i + 1}. {mono(c.name)}<span style={{ color: th.sub }}> reads {c.reads.length ? c.reads.join(", ") : "the step above"}{c.joins ? `, ${c.joins} join${c.joins > 1 ? "s" : ""}` : ""}{c.aggregates.length ? `, ${c.aggregates.join(", ").toLowerCase()}` : ""}{c.filters.length ? <>, keeps {c.filters.map((f, k) => <span key={k}>{mono(f)}{k < c.filters.length - 1 ? " and " : ""}</span>)}</> : ""}</span></div>)}</div>) : null}
      <div style={{ fontSize: 10.5, color: th.sub, marginTop: 6 }}>Read from the compiled SQL in the manifest as a structure; literal values are masked and the SQL itself is not kept.</div>
    </div>);
}

export function ModelDetail({ t = {}, model, onBack, onOpen, onColumn, onLineage, inPane }) {
  const th = { text: t.text || NAVY, sub: t.sub || "#5a6480", border: t.border || "#dfe3ec", panel: t.panel || "#fff", panel2: t.panel2 || "#f6f7fb" };
  if (!model) return <div style={{ fontSize: 12, color: th.sub, padding: 12 }}>Reading the model…</div>;
  if (model.error) return <div data-model-error style={{ marginTop: 10, fontSize: 12.5, color: th.text }}>{model.error}</div>;
  const doc = model.doc || {};
  const held = model.columns.reduce((a, c) => a + (c.held || 0), 0);
  const failing = model.columns.filter((c) => c.test && ["fail", "error", "failed"].includes(c.test.status)).length;
  return (
    <div data-model-detail style={{ marginTop: 10 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
        {onBack && <button type="button" onClick={onBack} style={{ font: "inherit", fontSize: 11.5, padding: "3px 10px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: th.text, cursor: "pointer" }}>{inPane ? "← the layer" : "← all models"}</button>}
        <span data-model-layer={model.stage} style={{ display: "inline-block", fontSize: 10.5, fontWeight: 800, letterSpacing: 0.6, textTransform: "uppercase", padding: "1px 8px", borderRadius: 999, background: `${(LAYERS[model.stage] || LAYERS.STG2).c}22`, color: (LAYERS[model.stage] || LAYERS.STG2).fg, marginRight: 4 }}>{(LAYERS[model.stage] || LAYERS.STG2).title}{model.stage === "STG2" ? ` · ${sublayerOf(model)}` : ""}</span>
        {onLineage && model.table && <button type="button" data-open-lineage onClick={() => onLineage(model.stage, model.table)} style={{ font: "inherit", fontSize: 11.5, padding: "3px 10px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: TEAL, cursor: "pointer", fontWeight: 700 }}>open in lineage ▸</button>}
        {(model.tags || []).map((x) => <Pill key={x} t={th}>{x}</Pill>)}
        {model.business_date && <span>business date <b style={{ fontFamily: MONO, color: th.text }}>{model.business_date}</b></span>}
      </div>
      <div style={{ background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "12px 14px", marginTop: 8 }}>
        <div style={{ fontSize: 16, fontWeight: 700, fontFamily: MONO, color: th.text }}>{model.name}</div>
        <div style={{ fontSize: 11.5, color: th.sub, fontFamily: MONO }}>{model.table}{doc.path ? ` · ${doc.path}` : ""}</div>
        <div style={{ fontSize: 13, color: doc.description ? th.text : th.sub, marginTop: 8 }}>{doc.description || <i>not documented in the YAML</i>}</div>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 10, fontSize: 12 }}>
          <span><span style={{ color: th.sub }}>built as </span><b>{MAT_WORD[doc.materialized || (model.resource_type === "source" ? "source" : "")] || doc.materialized || "—"}</b>{doc.incremental_strategy ? ` (${doc.incremental_strategy})` : ""}</span>
          {doc.unique_key && doc.unique_key.length ? <span><span style={{ color: th.sub }}>key </span><b style={{ fontFamily: MONO }}>{doc.unique_key.join(", ")}</b></span> : null}
          <span><span style={{ color: th.sub }}>reads </span>{(model.reads || []).length ? model.reads.map((r, i) => <button key={r} type="button" onClick={() => onOpen && onOpen(r)} style={{ font: "inherit", fontFamily: MONO, fontSize: 12, border: 0, background: "none", color: TEAL, cursor: "pointer", padding: 0 }}>{r}{i < model.reads.length - 1 ? ", " : ""}</button>) : "—"}</span>
          <span><span style={{ color: th.sub }}>read by </span>{(model.read_by || []).length ? model.read_by.map((r, i) => <button key={r} type="button" onClick={() => onOpen && onOpen(r)} style={{ font: "inherit", fontFamily: MONO, fontSize: 12, border: 0, background: "none", color: TEAL, cursor: "pointer", padding: 0 }}>{r}{i < model.read_by.length - 1 ? ", " : ""}</button>) : "nothing downstream"}</span>
          {held ? <span style={{ color: RED, fontWeight: 700 }}>{n(held)} rows held</span> : null}
          {failing ? <span style={{ color: RED, fontWeight: 700 }}>{failing} test{failing > 1 ? "s" : ""} failing</span> : null}
        </div>
        {model.required && model.required.length ? <div style={{ fontSize: 11.5, color: th.sub, marginTop: 8 }}>Required columns (the DQ macro holds a row when any is empty): <span style={{ fontFamily: MONO, color: th.text }}>{model.required.join(", ")}</span></div> : null}
        {model.model_tests && model.model_tests.length ? <div style={{ fontSize: 11.5, color: th.sub, marginTop: 4 }}>Model-level tests: {model.model_tests.map((x) => x.name).join(", ")}</div> : null}
        {model.unresolved ? <div style={{ fontSize: 11.5, color: "#b8800f", marginTop: 6 }}>Column rules could not be read: {model.unresolved}. The model is traced at table level.</div> : null}
        <Logic t={th} logic={model.logic} />
      </div>
      <div style={{ background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, overflow: "hidden", marginTop: 10 }}>
        <div style={{ padding: "8px 14px", borderBottom: `1px solid ${th.border}`, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4, color: th.sub, background: th.panel2 }}>Columns · {model.columns.length}</div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", minWidth: 760, borderCollapse: "collapse", fontSize: 12 }}>
            <thead><tr style={{ textAlign: "left", color: th.sub, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.4 }}>{["Column", "What it is", "Rule", "From", "Tests", "Held"].map((h) => <th key={h} style={{ padding: "6px 10px", fontWeight: 700 }}>{h}</th>)}</tr></thead>
            <tbody>
              {model.columns.map((c) => (
                <tr key={c.column} data-column={c.column} style={{ borderTop: `1px solid ${th.border}`, cursor: onColumn ? "pointer" : "default" }} onClick={() => onColumn && onColumn(c.column)}>
                  <td style={{ padding: "6px 10px", fontFamily: MONO, fontWeight: 600, color: th.text, whiteSpace: "nowrap" }}>{c.column}{c.required ? <Pill t={th} tone="amber">required</Pill> : null}{c.data_type ? <div style={{ fontSize: 10, color: th.sub, fontWeight: 400 }}>{c.data_type}</div> : null}</td>
                  <td style={{ padding: "6px 10px", color: c.description ? th.text : th.sub, maxWidth: 300 }}>{c.description || <i style={{ fontSize: 11 }}>—</i>}</td>
                  <td style={{ padding: "6px 10px", fontFamily: MONO, fontSize: 11.5, color: th.text, maxWidth: 360, wordBreak: "break-word" }}>{c.rule || (c.status === "documented only" ? <span style={{ color: th.sub, fontFamily: "inherit" }}>documented in the YAML, not in the catalog yet</span> : <span style={{ color: th.sub }}>—</span>)}</td>
                  <td style={{ padding: "6px 10px", fontFamily: MONO, fontSize: 11, color: th.sub }}>{(c.from || []).join(", ") || "—"}</td>
                  <td style={{ padding: "6px 10px", fontSize: 11.5, color: th.text }}>{(c.tests || []).map((x) => <span key={x.uid} style={{ marginRight: 6 }}>{x.kind}{c.test && c.test.status ? <span style={{ color: ["fail", "error", "failed"].includes(c.test.status) ? RED : c.test.status === "warn" ? "#b8800f" : TEAL }}> · {c.test.status}{c.test.failures ? ` (${n(c.test.failures)})` : ""}</span> : null}</span>)}{!(c.tests || []).length && <span style={{ color: th.sub }}>—</span>}</td>
                  <td style={{ padding: "6px 10px", color: c.held ? RED : th.sub, fontWeight: c.held ? 700 : 400 }}>{c.held ? <>{n(c.held)}{c.reason ? <div style={{ fontSize: 10, fontWeight: 400, color: th.sub }}>{c.reason}</div> : null}</> : "—"}</td>
                </tr>))}
            </tbody>
          </table>
        </div>
      </div>
    </div>);
}

export default function Integration360Models({ t, models, model, onOpen, onBack, onColumn, onLineage, view, onView, layer, onLayer }) {
  const m = model !== undefined && model !== null && !(model && model.closed) ? model : null;
  if (m && (view === "table" || !models || !models.available)) return <ModelDetail t={t} model={m} onBack={onBack} onOpen={onOpen} onColumn={onColumn} onLineage={onLineage} />;
  return <Catalogue t={t} models={models} model={m} onOpen={onOpen} onBack={onBack} onColumn={onColumn} onLineage={onLineage} view={view || "layers"} onView={onView} layer={layer} onLayer={onLayer} />;
}
