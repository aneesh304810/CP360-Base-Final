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

const MAT_WORD = { view: "view, rebuilt on each run", table: "table, rebuilt on each run", incremental: "incremental: the date's rows are merged in", ephemeral: "folded into the models that read it", source: "source table the loader fills", seed: "seed", snapshot: "snapshot" };

function Pill({ t, children, tone }) {
  const bg = tone === "red" ? "#fae0e2" : tone === "amber" ? "#fdf1d8" : tone === "teal" ? "#e6f4f2" : t.panel2 || "#f1f3f8";
  const fg = tone === "red" ? RED : tone === "amber" ? "#b8800f" : tone === "teal" ? TEAL : t.sub;
  return <span style={{ display: "inline-block", fontSize: 10.5, fontWeight: 700, padding: "1px 7px", borderRadius: 999, background: bg, color: fg, marginRight: 4 }}>{children}</span>;
}

export function Catalogue({ t = {}, models, onOpen }) {
  const th = { text: t.text || NAVY, sub: t.sub || "#5a6480", border: t.border || "#dfe3ec", panel: t.panel || "#fff", panel2: t.panel2 || "#f6f7fb" };
  if (!models) return <div style={{ fontSize: 12, color: th.sub, padding: 12 }}>Reading the models…</div>;
  if (!models.available) return (
    <div data-models-none style={{ marginTop: 10, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "12px 14px", fontSize: 12.5, color: th.text }}>
      <b>No dbt manifest has been read yet.</b> <span style={{ color: th.sub }}>{models.reason}</span>
      <div style={{ fontSize: 11.5, color: th.sub, marginTop: 6 }}>Mount the dbt artifacts on the Admin page, or run <span style={{ fontFamily: MONO }}>dbt compile</span> on the project and post its <span style={{ fontFamily: MONO }}>target/manifest.json</span> to the ingest endpoint. The models, their documentation and their logic come from that one file.</div>
    </div>);
  const byLayer = {};
  models.models.forEach((m) => { (byLayer[m.layer] = byLayer[m.layer] || []).push(m); });
  return (
    <div data-models style={{ marginTop: 10 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8, fontSize: 11.5, color: th.sub }}>
        <Pill t={th} tone="teal">LIVE · dbt manifest {String(models.manifest_hash || "").slice(0, 8)}</Pill>
        <span>{models.models.length} models and sources</span>
        {models.business_date && <span>· the rows held and tests failing are for <b style={{ fontFamily: MONO, color: th.text }}>{models.business_date}</b></span>}
      </div>
      {models.layers.filter((l) => l.models > 0).map((l) => (
        <div key={l.stage} data-layer={l.stage} style={{ background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, overflow: "hidden", marginBottom: 10 }}>
          <div style={{ padding: "8px 14px", borderBottom: `1px solid ${th.border}`, fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: 0.4, color: th.sub, background: th.panel2 }}>{l.layer} · {l.models}</div>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
            <thead><tr style={{ textAlign: "left", color: th.sub, fontSize: 10, textTransform: "uppercase", letterSpacing: 0.4 }}>{["Model", "What it is", "How it is built", "Reads", "Columns", "Tests", "Held", "Failing"].map((h) => <th key={h} style={{ padding: "6px 10px", fontWeight: 700 }}>{h}</th>)}</tr></thead>
            <tbody>
              {(byLayer[l.layer] || []).map((m) => (
                <tr key={m.uid} data-model={m.name} style={{ borderTop: `1px solid ${th.border}`, cursor: onOpen ? "pointer" : "default" }} onClick={() => onOpen && onOpen(m.name)}>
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
          </table>
        </div>))}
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

export function ModelDetail({ t = {}, model, onBack, onOpen, onColumn }) {
  const th = { text: t.text || NAVY, sub: t.sub || "#5a6480", border: t.border || "#dfe3ec", panel: t.panel || "#fff", panel2: t.panel2 || "#f6f7fb" };
  if (!model) return <div style={{ fontSize: 12, color: th.sub, padding: 12 }}>Reading the model…</div>;
  if (model.error) return <div data-model-error style={{ marginTop: 10, fontSize: 12.5, color: th.text }}>{model.error}</div>;
  const doc = model.doc || {};
  const held = model.columns.reduce((a, c) => a + (c.held || 0), 0);
  const failing = model.columns.filter((c) => c.test && ["fail", "error", "failed"].includes(c.test.status)).length;
  return (
    <div data-model-detail style={{ marginTop: 10 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
        {onBack && <button type="button" onClick={onBack} style={{ font: "inherit", fontSize: 11.5, padding: "3px 10px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: th.text, cursor: "pointer" }}>← all models</button>}
        <Pill t={th} tone="teal">{model.stage === "SRC" ? "file" : model.stage === "STG1" ? "RAW" : model.stage === "DWH" ? "marts" : "staging and intermediate"}</Pill>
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

export default function Integration360Models({ t, models, model, onOpen, onBack, onColumn }) {
  return model !== undefined && model !== null && !(model && model.closed) ? <ModelDetail t={t} model={model} onBack={onBack} onOpen={onOpen} onColumn={onColumn} /> : <Catalogue t={t} models={models} onOpen={onOpen} />;
}
