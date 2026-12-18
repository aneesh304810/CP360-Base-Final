import React from "react";

/**
 * The deployed DAG as Airflow runs it, from Integration 360's /dag endpoint: one column per level, a box per task coloured by
 * the state it reached in the run for the business date, a curve per dependency. Pure drawing: the data comes in as a prop.
 * Nothing here knows hosts, commands or SQL: the service sends task ids, operator names, states, a redacted doc and a dbt selector.
 */
const MONO = "ui-monospace, Menlo, monospace";
const TEAL = "#0e8f7e", RED = "#cc3344", AMBER = "#e0a13d", MUTE = "#c9d2dd";
export const stateTone = (s) => (s === "failed" || s === "upstream_failed" ? "red" : s === "success" ? "green" : s === "running" || s === "queued" || s === "up_for_retry" || s === "deferred" ? "amber" : "none");
const FILL = { green: TEAL, red: RED, amber: AMBER, none: MUTE };

export function dagLayout(d, opts = {}) {
  const W = opts.w || 164, H = opts.h || 46, GX = opts.gx || 64, GY = opts.gy || 14;
  const tasks = d.tasks || [], cols = [];
  tasks.forEach((t) => { (cols[t.level || 0] = cols[t.level || 0] || []).push(t); });
  const levels = Math.max(1, cols.length), rows = Math.max(1, ...cols.map((c) => (c || []).length));
  const width = levels * W + (levels - 1) * GX + 16, height = rows * H + (rows - 1) * GY + 16, pos = {};
  cols.forEach((c, i) => { const n = (c || []).length, top = (height - (n * H + (n - 1) * GY)) / 2; (c || []).forEach((t, j) => { pos[t.task_id] = { x: 8 + i * (W + GX), y: top + j * (H + GY) }; }); });
  return { W, H, width, height, pos };
}

export default function LiveDag({ t = {}, dag, title, compact = false }) {
  if (!dag || !dag.available) return null;
  const th = { text: t.text || "#10193b", sub: t.sub || "#5c7c94", panel: t.panel || "#fff", border: t.border || "#d9dee3" };
  const { W, H, width, height, pos } = dagLayout(dag, compact ? { w: 150, h: 40, gx: 48, gy: 10 } : {});
  const tasks = dag.tasks || [];
  const failed = tasks.filter((x) => stateTone(x.state) === "red").length, notRun = tasks.filter((x) => !x.state).length;
  const src = dag.source === "serialized_dag" ? "serialised DAG in Airflow's metadata database" : "Airflow REST API task list";
  return (
    <div data-live-dag={dag.dag_id} style={{ marginTop: 8 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
        {title && <b style={{ fontSize: 12.5, color: th.text }}>{title}</b>}
        <span style={{ background: "#e6f4f2", color: TEAL, fontWeight: 800, fontSize: 9.5, padding: "1px 7px", borderRadius: 7, letterSpacing: 0.3 }}>LIVE</span>
        <span>{tasks.length} tasks · {src}{dag.schedule ? ` · schedule ${dag.schedule}` : ""}{dag.run && dag.run.business_date ? ` · states from ${dag.run.business_date}` : ""}</span>
        {failed > 0 && <span style={{ color: RED, fontWeight: 700 }}>{failed} failed</span>}
        {notRun > 0 && dag.run && <span>{notRun} did not run</span>}
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${dag.dag_id}: ${tasks.length} tasks`} style={{ width: "100%", maxWidth: width, height: "auto", display: "block", margin: "6px 0 2px" }}>
        {(dag.edges || []).map(([a, b], i) => { const A = pos[a], B = pos[b]; if (!A || !B) return null; const x1 = A.x + W, y1 = A.y + H / 2, x2 = B.x, y2 = B.y + H / 2, mx = (x1 + x2) / 2;
          return <path key={i} d={`M${x1} ${y1} C${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`} fill="none" stroke={th.border} strokeWidth={1.6} />; })}
        {tasks.map((x) => { const q = pos[x.task_id]; const tone = stateTone(x.state); const c = FILL[tone];
          const label = x.task_id.length > 22 ? `${x.task_id.slice(0, 21)}…` : x.task_id;
          const sub = `${String(x.task_type || "").replace(/Operator$/, "")}${x.mapped ? ` ×${x.instances}` : ""}${x.state ? ` · ${x.state}` : dag.run ? " · not run" : ""}`;
          return (
            <g key={x.task_id} data-task={x.task_id} data-state={x.state || "none"}>
              <title>{`${x.task_id} · ${x.task_type}${x.state ? ` · ${x.state}` : ""}${x.tries ? ` · try ${x.tries}` : ""}${x.error_code ? ` · ${x.error_code}` : ""}${x.selector ? ` · dbt ${x.selector}` : ""}${(x.models || []).length ? ` · ${x.models.length} model(s)` : ""}${x.doc ? `\n${x.doc}` : ""}`}</title>
              <rect x={q.x} y={q.y} width={W} height={H} rx={8} fill={th.panel} stroke={c} strokeWidth={2} />
              <rect x={q.x} y={q.y} width={5} height={H} rx={2} fill={c} />
              <text x={q.x + 12} y={q.y + (compact ? 17 : 19)} fontSize={11} fontWeight={700} fontFamily={MONO} fill={th.text}>{label}</text>
              <text x={q.x + 12} y={q.y + (compact ? 31 : 35)} fontSize={9.5} fill={th.sub}>{sub}</text>
            </g>);
        })}
      </svg>
      {!compact && (
        <table data-dag-tasks style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, marginTop: 6 }}>
          <thead><tr style={{ color: th.sub, textAlign: "left" }}>{["Task", "Operator", "State", "Tries", "Error code", "dbt selector", "Models built"].map((h) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}` }}>{h}</th>)}</tr></thead>
          <tbody>{tasks.map((x) => { const tone = stateTone(x.state); return (
            <tr key={x.task_id}>
              <td style={{ padding: "4px 8px", fontFamily: MONO, color: th.text }}>{x.task_id}</td>
              <td style={{ padding: "4px 8px", fontFamily: MONO, color: th.sub }}>{x.task_type}</td>
              <td style={{ padding: "4px 8px" }}><span style={{ fontSize: 10.5, fontWeight: 700, padding: "1px 7px", borderRadius: 6, background: tone === "red" ? "#fae0e2" : tone === "amber" ? "#fdf1d8" : tone === "green" ? "#e6f4f2" : "#eef2f6", color: tone === "red" ? RED : tone === "amber" ? "#b8800f" : tone === "green" ? TEAL : th.sub }}>{x.state || (dag.run ? "not run" : "")}</span></td>
              <td style={{ padding: "4px 8px", fontFamily: MONO }}>{x.tries == null ? "" : x.tries}</td>
              <td style={{ padding: "4px 8px", fontFamily: MONO, color: x.error_code ? RED : th.text }}>{x.error_code || ""}</td>
              <td style={{ padding: "4px 8px", fontFamily: MONO }}>{x.selector || ""}</td>
              <td style={{ padding: "4px 8px", fontFamily: MONO }}>{(x.models || []).join(", ")}{x.selector && !(x.models || []).length ? <span style={{ color: th.sub }}> (no manifest read yet)</span> : null}</td>
            </tr>); })}</tbody>
        </table>)}
      {dag.doc && <div style={{ fontSize: 11.5, color: th.sub, marginTop: 6, lineHeight: 1.45 }}>{dag.doc}</div>}
    </div>);
}

/** The derivation of a column, upstream from `focus` through the lineage graph's edges: one line per step that carries an expression. */
export function derivationOf(graph, focus, limit = 8) {
  if (!graph || !focus || !graph.edges) return [];
  const byId = Object.fromEntries((graph.nodes || []).map((n) => [n.id, n]));
  const out = [], seen = new Set();
  let frontier = [focus];
  while (frontier.length && out.length < limit) {
    const next = [];
    for (const id of frontier) {
      for (const e of graph.edges.filter((x) => x.to === id)) {
        if (seen.has(`${e.from}>${e.to}`)) continue;
        seen.add(`${e.from}>${e.to}`);
        const to = byId[e.to] || {}, from = byId[e.from] || {};
        if (e.expression || e.transform) out.push({ to: `${to.table || ""}.${to.column || ""}`, from: `${from.table || ""}.${from.column || ""}`, stage: to.stage, expression: e.expression || "", transform: e.transform || "", kind: e.kind, label: e.label || "" });
        next.push(e.from);
      }
    }
    frontier = next;
  }
  return out;
}
