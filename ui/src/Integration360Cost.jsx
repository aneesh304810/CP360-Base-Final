import React from "react";
import { fmtDay } from "./integration360History.js";

/**
 * The cost meter: what each business date cost to run on the hub, from the task minutes Airflow recorded and the rows the
 * registry loaded, priced by the rates in config/cost.yml; beside it, what the same minutes would cost on Databricks at the
 * rates in the same file. Pure drawing: the report comes in as a prop.
 */
const MONO = "ui-monospace, Menlo, monospace";
const NAVY = "#10193b", BLUE = "#1168bd", TEAL = "#0e8f7e", AMBER = "#e0a13d", ORANGE = "#e67e22";
const n = (v, d = 0) => (v == null || v === "" ? "" : Number(v).toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d }));
const money = (v, cur) => (v == null ? "" : `${cur === "USD" ? "$" : cur + " "}${Number(v).toLocaleString(undefined, { maximumFractionDigits: v < 10 ? 3 : 2, minimumFractionDigits: 2 })}`);
const mins = (m) => (m == null ? "" : m >= 60 ? `${Math.floor(m / 60)}h ${Math.round(m % 60)}m` : `${Math.round(m)} min`);

export default function Integration360Cost({ t = {}, report, days, onDays }) {
  const th = { text: t.text || NAVY, sub: t.sub || "#5c7c94", panel: t.panel || "#fff", border: t.border || "#d9dee3" };
  if (!report) return <div data-cost="loading" style={{ marginTop: 12, color: th.sub, fontSize: 12 }}>Adding up the minutes and the rows for the window…</div>;
  if (report.error) return <div data-cost="error" style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid #cc3344`, borderRadius: 10, padding: "10px 14px", fontSize: 12.5 }}><b style={{ color: th.text }}>The cost meter could not be read.</b> <span style={{ color: th.sub }}>{report.error}</span></div>;
  const T = report.totals || {}, R = report.rates || {}, cur = report.currency || "USD", dates = report.dates || [];
  const maxCost = Math.max(0.0001, ...dates.map((d) => Math.max(d.hub_cost || 0, d.databricks_cost || 0)));
  const ratio = T.hub_cost && T.databricks_cost ? T.databricks_cost / T.hub_cost : null;
  const tile = (l, v, s, tone) => <div style={{ background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px", minWidth: 0 }}><div style={{ fontSize: 10.5, fontWeight: 800, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4 }}>{l}</div><div style={{ fontFamily: MONO, fontSize: 20, fontWeight: 700, color: tone || th.text, marginTop: 2 }}>{v}</div>{s && <div style={{ fontSize: 11, color: th.sub, marginTop: 2 }}>{s}</div>}</div>;
  const dayBtn = (d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => onDays && onDays(d)} style={{ font: "inherit", fontSize: 11.5, fontWeight: days === d ? 700 : 500, padding: "4px 10px", border: 0, background: days === d ? NAVY : "transparent", color: days === d ? "#fff" : th.text, cursor: "pointer" }}>{d} days</button>;
  return (
    <div data-cost="ok">
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 12 }}>
        <b style={{ fontSize: 13, color: th.text }}>Cost per business date</b>
        <span style={{ fontSize: 11.5, color: th.sub }}>{T.dates || 0} dates with runs · {n(T.runs)} runs · {mins(T.task_min)} of task time · {n(T.rows_loaded)} rows loaded from {n(T.files_loaded)} files</span>
        <div style={{ marginLeft: "auto", display: "flex", border: `1px solid ${th.border}`, borderRadius: 8, overflow: "hidden" }}>{[7, 31, 90].map(dayBtn)}</div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0,1fr))", gap: 10, marginTop: 10 }}>
        {tile("On the hub", money(T.hub_cost, cur), `${money(T.hub_per_date, cur)} per date`, NAVY)}
        {tile("Same minutes on Databricks", money(T.databricks_cost, cur), `${money(T.databricks_per_date, cur)} per date`, BLUE)}
        {tile("Ratio", ratio ? `${ratio.toFixed(1)}×` : "", ratio ? (ratio > 1 ? "Databricks estimate over the hub" : "hub over the Databricks estimate") : "no runs in the window", ratio ? (ratio > 1 ? TEAL : ORANGE) : undefined)}
        {tile("Per million rows", money(T.hub_per_million_rows, cur), `Databricks ${money(T.databricks_per_million_rows, cur)}`)}
        {tile("Minutes", `${mins(T.ingestion_min)} · ${mins(T.transformation_min)}`, "ingestion · transformation")}
      </div>
      <div data-cost-note style={{ marginTop: 8, fontSize: 11.5, color: report.note && report.note.includes("placeholder") ? "#b8800f" : th.sub, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${report.note && report.note.includes("placeholder") ? AMBER : TEAL}`, borderRadius: 8, padding: "6px 12px" }}>
        {report.note}. Hub: {money(R.hub && R.hub.worker_minute, cur)} a worker minute{R.hub && R.hub.oracle_minute ? `, ${money(R.hub.oracle_minute, cur)} an Oracle minute` : ""}{R.hub && R.hub.platform_per_day ? `, ${money(R.hub.platform_per_day, cur)} platform a day` : ""}.
        Databricks: {R.databricks && R.databricks.dbu_per_hour} DBU/h at {money(R.databricks && R.databricks.dbu_price, cur)} plus {money(R.databricks && R.databricks.vm_per_hour, cur)}/h VM, {R.databricks && R.databricks.startup_minutes} start minutes a run, efficiency {R.databricks && R.databricks.efficiency}.
      </div>
      <div style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px 12px" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline" }}><b style={{ fontSize: 12.5, color: th.text }}>By date</b><span style={{ fontSize: 11, color: th.sub }}>two bars a date: the hub and the Databricks estimate for the same minutes</span>
          <span style={{ marginLeft: "auto", fontSize: 10.5, color: th.sub }}><span style={{ display: "inline-block", width: 9, height: 9, background: NAVY, marginRight: 4 }} />hub <span style={{ display: "inline-block", width: 9, height: 9, background: BLUE, margin: "0 4px 0 10px" }} />Databricks</span></div>
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, dates.length)}, minmax(0,1fr))`, gap: 4, alignItems: "end", height: 70, marginTop: 10 }}>
          {dates.map((d) => <span key={d.business_date} data-cost-date={d.business_date} title={`${d.business_date} · hub ${money(d.hub_cost, cur)} · Databricks ${money(d.databricks_cost, cur)} · ${mins(d.task_min)} · ${n(d.rows_loaded)} rows`} style={{ display: "flex", gap: 1, alignItems: "end", height: "100%" }}>
            <span style={{ flex: 1, height: `${Math.max(2, (d.hub_cost / maxCost) * 70)}px`, background: NAVY, borderRadius: "2px 2px 0 0" }} />
            <span style={{ flex: 1, height: `${Math.max(2, (d.databricks_cost / maxCost) * 70)}px`, background: BLUE, borderRadius: "2px 2px 0 0" }} />
          </span>)}
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, marginTop: 10 }}>
          <thead><tr style={{ color: th.sub, textAlign: "left" }}>{["Business date", "Runs", "Ingestion", "Transformation", "Task time", "Files", "Rows", "Hub", "Databricks", "Hub / M rows"].map((h) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}`, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
          <tbody>{dates.slice().reverse().map((d) => <tr key={d.business_date}>
            <td style={{ padding: "4px 8px", fontFamily: MONO }}>{fmtDay(d.business_date)} {d.business_date.slice(0, 4)}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO }}>{d.runs}{d.failed_runs ? <span style={{ color: "#cc3344" }}> · {d.failed_runs} failed</span> : null}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO }}>{mins(d.ingestion_min)}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO }}>{mins(d.transformation_min)}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO }}>{mins(d.task_min)}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO }}>{d.files_loaded}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO }}>{n(d.rows_loaded)}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO, color: NAVY, fontWeight: 700 }}>{money(d.hub_cost, cur)}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO, color: BLUE }}>{money(d.databricks_cost, cur)}</td>
            <td style={{ padding: "4px 8px", fontFamily: MONO }}>{money(d.hub_per_million_rows, cur)}</td>
          </tr>)}</tbody>
        </table>
        {!dates.length && <div style={{ fontSize: 11.5, color: th.sub, padding: "6px 0" }}>No run with a business date in the window. Collect first, or widen the window.</div>}
      </div>
      <div style={{ marginTop: 10, fontSize: 11, color: th.sub }}>What is measured: task minutes from the Airflow run records (ingestion DAGs and the transformation DAG apart), runs, and the rows the registry archived. What is assumed: the rates. Set them in <span style={{ fontFamily: MONO }}>config/cost.yml</span> from the platform chargeback and the cloud price list; the meter multiplies and never guesses.</div>
    </div>);
}
