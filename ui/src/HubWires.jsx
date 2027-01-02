import React, { useEffect, useMemo, useRef, useState } from "react";

// HubWires: "where in the data", drawn the way the Lineage page's source
// canvas draws a feed: one box per table with a row per column, laid out left
// to right by how the data flows, a wire per column link coloured by what
// happens on it, and the mapping of the picked column underneath, hop by
// hop. The failed column is red and its path is lit; everything else dims.
// Input is the pipeline's column graph (nodes with stage, table, column,
// type; edges with kind, label, transform), so every pipeline draws the same.

const MONO = "'Roboto Mono', ui-monospace, Menlo, monospace";
const HEAD = 30, ROW = 20, GAPY = 16, PAD = 16, NW = 214, COLGAP = 120;
export const OPS = {
  direct: { label: "DIRECT", c: "#9aa7b2", transformed: false },
  trim: { label: "TRIM / CASE", c: "#00a3a3", transformed: true },
  ren: { label: "CAST / RENAME", c: "#e67e22", transformed: true },
  merge: { label: "JOIN / DERIVE", c: "#c1113a", transformed: true },
  phys: { label: "PUBLISH", c: "#6d3ac0", transformed: false },
  bridged: { label: "BRIDGED", c: "#5f87a7", transformed: false },
};

/** The lanes of the picture: a layer each, in the order the data flows. Silver is two lanes, the staging views and the
 * intermediate merges, because that is where the work happens. A table's lane comes from its model's folder in the dbt
 * project (the node's `sublayer`), else from its name. The tint and the words are the medallion names beside the hub's own. */
export const LANES = [
  { key: "SRC", word: "Source files", code: "", c: "#c9a227", fg: "#8a6d1f", means: "as the vendor sends them · nothing changed" },
  { key: "STG1", word: "Bronze", code: "RAW", c: "#b5651d", fg: "#a0522d", means: "the loader fills · as delivered · plus the audit columns" },
  { key: "STG2a", word: "Silver", code: "Stage 2 · staging", c: "#7f8c9a", fg: "#5b6b7a", means: "typed and checked · DQ flags · this date only" },
  { key: "STG2b", word: "Silver", code: "Stage 2 · intermediate", c: "#7f8c9a", fg: "#5b6b7a", means: "merged on keys · joins and derivations" },
  { key: "DWH", word: "Gold", code: "Marts", c: "#d4a017", fg: "#8a6a00", means: "the published shape · what consumers read" },
];
const LANE_AT = Object.fromEntries(LANES.map((l, i) => [l.key, i]));
export function laneOf(n) {
  if (n.stage !== "STG2") return n.stage in LANE_AT ? n.stage : "STG2b";
  const sub = String(n.sublayer || "").toLowerCase();
  if (sub === "staging") return "STG2a";
  if (sub === "intermediate" || sub === "marts") return "STG2b";
  const name = String(n.model_name || n.table || "").toLowerCase();
  return /^(stg|stage|raw)[_ ]/.test(name) ? "STG2a" : "STG2b";
}
export const laneOfTable = (graph, key) => { const n = graph.nodes.find((x) => `${x.stage}:${x.table}` === key); return n ? laneOf(n) : "STG2b"; };
/** The lane's words for this graph: the channel's own stage labels beside the medallion name. */
export function laneWords(lane, labels) {
  const L = LANES[LANE_AT[lane]], lb = labels || {};
  if (lane === "SRC") return { title: (lb.SRC && lb.SRC !== "File" ? lb.SRC : "Source files").toUpperCase(), means: L.means };
  const code = lane === "STG1" ? (lb.STG1 || L.code) : lane === "DWH" ? (lb.DWH || L.code) : `${lb.STG2 && lb.STG2 !== "Conformed" ? lb.STG2 : "Stage 2"} · ${lane === "STG2a" ? "staging" : "intermediate"}`;
  return { title: `${L.word} · ${code}`.toUpperCase(), means: L.means };
}
const LANE_HEAD = 46, LANE_FOOT = 24, LANE_GAP = 14;

/** Tables by depth: a table sits one column right of the furthest table that feeds it. `show(node)` says which column rows
 * are drawn; a table whose rows are not all shown ends in a "+N columns" row, and the wires of the hidden columns land there. */
export function wireLayout(graph, show) {
  const byId = Object.fromEntries(graph.nodes.map((n) => [n.id, n]));
  const tables = [...new Set(graph.nodes.map((n) => `${n.stage}:${n.table}`))];
  const feeds = {}; tables.forEach((t) => { feeds[t] = new Set(); });
  graph.edges.forEach((e) => { const a = byId[e.from], b = byId[e.to]; if (!a || !b) return; const ta = `${a.stage}:${a.table}`, tb = `${b.stage}:${b.table}`; if (ta !== tb) feeds[tb].add(ta); });
  const depth = {}; const seen = new Set();
  const dep = (t) => { if (depth[t] !== undefined) return depth[t]; if (seen.has(t)) return 0; seen.add(t); const d = [...feeds[t]].reduce((m, f) => Math.max(m, dep(f) + 1), 0); depth[t] = d; return d; };
  tables.forEach(dep);
  tables.forEach((t) => {
    if (feeds[t].size || t.startsWith("SRC:")) return;
    const consumers = tables.filter((o) => feeds[o].has(t)).map((o) => depth[o]);
    if (consumers.length) depth[t] = Math.max(0, Math.min(...consumers) - 1);
  });
  // columns: by lane, then by depth inside the lane; a lane with no table is not drawn
  const laneOfT = {}; tables.forEach((t) => { const n = graph.nodes.find((x) => `${x.stage}:${x.table}` === t); laneOfT[t] = n ? laneOf(n) : "STG2b"; });
  const colKeys = [...new Set(tables.map((t) => `${LANE_AT[laneOfT[t]]}:${depth[t]}`))].sort((a, b) => { const [la, da] = a.split(":").map(Number), [lb, db] = b.split(":").map(Number); return la - lb || da - db; });
  const colAt = Object.fromEntries(colKeys.map((k, i) => [k, i]));
  const levels = []; tables.forEach((t) => { const i = colAt[`${LANE_AT[laneOfT[t]]}:${depth[t]}`]; (levels[i] = levels[i] || []).push(t); });
  const boxes = {}; let H = 0;
  const allRows = {}; tables.forEach((t) => { allRows[t] = graph.nodes.filter((n) => `${n.stage}:${n.table}` === t); });
  const plan = {}; tables.forEach((t) => { const rows = show ? allRows[t].filter(show) : allRows[t]; const hidden = allRows[t].length - rows.length; plan[t] = { rows, hidden, h: HEAD + rows.length * ROW + (hidden && rows.length ? ROW : 0) }; });
  const colHeights = levels.map((lv) => lv.reduce((a, t) => a + plan[t].h, 0) + Math.max(0, lv.length - 1) * GAPY);
  H = Math.max(...colHeights, 80) + PAD * 2 + LANE_HEAD + LANE_FOOT;
  levels.forEach((lv, li) => {
    let y = LANE_HEAD + PAD + (H - LANE_HEAD - LANE_FOOT - PAD * 2 - colHeights[li]) / 2;
    lv.forEach((t) => {
      const { rows, hidden, h } = plan[t];
      boxes[t] = { x: PAD + li * (NW + COLGAP), y, w: NW, h, rows, hidden, all: allRows[t].length, stage: t.split(":")[0], table: t.split(":").slice(1).join(":"), key: t };
      y += h + GAPY;
    });
  });
  const pos = {}, level = {};
  Object.values(boxes).forEach((b) => {
    b.lane = laneOfT[b.key];
    b.rows.forEach((n, i) => { pos[n.id] = { x: b.x, y: b.y + HEAD + i * ROW + ROW / 2, w: b.w }; level[n.id] = depth[b.key]; });
    if (b.hidden) {
      const fold = { x: b.x, y: b.rows.length ? b.y + HEAD + b.rows.length * ROW + ROW / 2 : b.y + HEAD / 2 + 1, w: b.w, folded: b.key };
      allRows[b.key].forEach((n) => { if (!pos[n.id]) { pos[n.id] = fold; level[n.id] = depth[b.key]; } });
    }
  });
  // the lanes: each spans the columns its tables occupy, with half the column gap on either side
  const lanes = LANES.map((l) => {
    const cols = colKeys.map((k, i) => [k, i]).filter(([k]) => Number(k.split(":")[0]) === LANE_AT[l.key]).map(([, i]) => i);
    if (!cols.length) return null;
    const x0 = PAD + cols[0] * (NW + COLGAP) - (COLGAP - LANE_GAP) / 2, x1 = PAD + cols[cols.length - 1] * (NW + COLGAP) + NW + (COLGAP - LANE_GAP) / 2;
    return { key: l.key, x: x0, w: x1 - x0, c: l.c, fg: l.fg, tables: tables.filter((t) => laneOfT[t] === l.key).length, cols: cols.length };
  }).filter(Boolean);
  if (lanes.length) { lanes[0].x = 4; lanes[0].w += PAD - 4 - (COLGAP - LANE_GAP) / 2; const last = lanes[lanes.length - 1]; last.w = PAD * 2 + levels.length * NW + (levels.length - 1) * COLGAP - 4 - last.x; }
  return { boxes: Object.values(boxes), pos, level, levels: levels.length, lanes, W: PAD * 2 + levels.length * NW + (levels.length - 1) * COLGAP, H };
}

/** The drill-down into one table: its columns, and only the columns of other tables wired straight to them. */
export function drillInto(graph, key) {
  const byId = Object.fromEntries(graph.nodes.map((n) => [n.id, n]));
  const own = new Set(graph.nodes.filter((n) => `${n.stage}:${n.table}` === key).map((n) => n.id));
  const edges = graph.edges.filter((e) => byId[e.from] && byId[e.to] && (own.has(e.from) || own.has(e.to)));
  const ids = new Set(own); edges.forEach((e) => { ids.add(e.from); ids.add(e.to); });
  return { ...graph, nodes: graph.nodes.filter((n) => ids.has(n.id)), edges };
}

/** Which columns a big graph shows before anyone opens a table: the ones with something to say (held, failing, warning,
 * drifted, a file problem), the picked column and its path. A small graph shows everything. */
export const FOLD_ABOVE = 80;
export function defaultShown(graph, focus) {
  if (graph.nodes.length <= FOLD_ABOVE) return null;
  const tr = tracePath(graph, focus);
  const keep = new Set();
  graph.nodes.forEach((n) => {
    const st = n.status || "";
    if (n.bad || n.drift || (n.test && n.test.status) || (n.file && n.file.status && n.file.status !== "ARCHIVED") || (st && st !== "mapped") || n.id === focus || (tr && tr.ns.has(n.id))) keep.add(n.id);
  });
  return keep;
}

/** The lineage of one table: every column upstream or downstream of any of its columns, and the wires among them.
 * Picking ACCOUNTS gives the file, its RAW and staging tables, the intermediate models it feeds and the marts they land in,
 * and nothing else. */
export function chainOf(graph, key) {
  const byId = Object.fromEntries(graph.nodes.map((n) => [n.id, n]));
  const own = graph.nodes.filter((n) => `${n.stage}:${n.table}` === key).map((n) => n.id);
  const up = new Set(own), down = new Set(own);
  let grew = true;
  while (grew) { grew = false; graph.edges.forEach((e) => { if (!byId[e.from] || !byId[e.to]) return; if (up.has(e.to) && !up.has(e.from)) { up.add(e.from); grew = true; } if (down.has(e.from) && !down.has(e.to)) { down.add(e.to); grew = true; } }); }
  const ids = new Set([...up, ...down]);
  return { ...graph, nodes: graph.nodes.filter((n) => ids.has(n.id)), edges: graph.edges.filter((e) => ids.has(e.from) && ids.has(e.to)) };
}

/** The graph's own key for a STAGE:TABLE asked for from elsewhere (upper or lower case), or null when the graph does not hold that table. */
export function tableKey(graph, key) {
  if (!key) return null;
  if (key === "all") return key;
  const n = ((graph && graph.nodes) || []).find((x) => `${x.stage}:${x.table}`.toLowerCase() === String(key).toLowerCase());
  return n ? `${n.stage}:${n.table}` : null;
}

/** The main tables to pick from on a big graph: the source tables (the files) and the targets (the marts), each with
 * what its chain holds and whether anything in it is wrong. */
export function subjects(graph, focus) {
  const keys = [...new Set(graph.nodes.map((n) => `${n.stage}:${n.table}`))];
  const stageOf = (k) => k.split(":")[0];
  const srcs = keys.filter((k) => stageOf(k) === "SRC"), tgts = keys.filter((k) => stageOf(k) === "DWH"), mids = keys.filter((k) => stageOf(k) !== "SRC" && stageOf(k) !== "DWH");
  const one = (k, role) => {
    const c = chainOf(graph, k);
    const tables = new Set(c.nodes.map((n) => `${n.stage}:${n.table}`));
    const bad = c.nodes.filter((n) => n.bad || n.drift || (n.test && n.test.status && n.test.status !== "pass") || (n.file && n.file.status && n.file.status !== "ARCHIVED") || (n.status && n.status !== "mapped"));
    return { key: k, role, stage: stageOf(k), table: k.split(":").slice(1).join(":"), columns: graph.nodes.filter((n) => `${n.stage}:${n.table}` === k).length,
             tables: tables.size, chainColumns: c.nodes.length, links: c.edges.length, bad: bad.length, failed: !!(focus && c.nodes.some((n) => n.id === focus)) };
  };
  return { sources: srcs.map((k) => one(k, "source")), models: mids.map((k) => one(k, "model")), targets: tgts.map((k) => one(k, "target")) };
}

/** Which tables open at first sight on a big graph. The tables with something to say (a failed or held column, a file
 * problem, the traced path) always open in full: they are what the reader came for. Then, level by level, the smaller
 * tables open while the picture still fits the screen at a readable zoom. The rest stay one line each until someone
 * opens them. `budget` is the canvas height in pixels; READABLE is the smallest zoom the picture may be fitted to. */
export const READABLE = 0.6;
export function fitOpen(graph, focus, budget = 560) {
  const L = wireLayout(graph);
  const notable = defaultShown(graph, focus) || new Set();
  const byLevel = {};
  L.boxes.forEach((b) => { const lv = b.rows.length ? L.level[b.rows[0].id] || 0 : 0; (byLevel[lv] = byLevel[lv] || []).push(b); });
  const open = new Set();
  const room = Math.max(120, budget / READABLE - PAD * 2);
  Object.values(byLevel).forEach((boxes) => {
    const says = (b) => b.rows.some((n) => notable.has(n.id));
    let total = boxes.reduce((a, b) => a + (says(b) ? b.h : HEAD), 0) + Math.max(0, boxes.length - 1) * GAPY;
    boxes.filter(says).forEach((b) => open.add(b.key));
    boxes.filter((b) => !says(b)).sort((x, y) => x.all - y.all).forEach((b) => {
      const delta = b.h - HEAD;
      if (total + delta <= room) { open.add(b.key); total += delta; }
    });
  });
  return open;
}

/** Everything upstream and downstream of a column, and the edges along the way. */
export function tracePath(graph, id) {
  if (!id) return null;
  const up = new Set([id]), down = new Set([id]);
  let grew = true;
  while (grew) { grew = false; graph.edges.forEach((e) => { if (up.has(e.to) && !up.has(e.from)) { up.add(e.from); grew = true; } if (down.has(e.from) && !down.has(e.to)) { down.add(e.to); grew = true; } }); }
  const ns = new Set([...up, ...down]);
  const es = graph.edges.filter((e) => (up.has(e.from) && up.has(e.to)) || (down.has(e.from) && down.has(e.to)));
  return { ns, es, up, down };
}

/** The hops from the source to the target through the picked column, in order. */
export function hopsFor(graph, id) {
  const tr = tracePath(graph, id); if (!tr) return [];
  const byId = Object.fromEntries(graph.nodes.map((n) => [n.id, n]));
  const L = wireLayout(graph);
  const order = (e) => (L.level[e.to] || 0) * 100 + (L.level[e.from] || 0) * 10 + (byId[e.from].table === byId[e.to].table ? 1 : 0);
  return tr.es.slice().sort((x, y) => order(x) - order(y)).map((e) => ({ from: byId[e.from], to: byId[e.to], op: OPS[e.kind] || OPS.direct, kind: e.kind, label: e.label || "", transform: e.transform || "", onPath: true, through: e.to === id || e.from === id }));
}

export function wiresCsv(graph) {
  const byId = Object.fromEntries(graph.nodes.map((n) => [n.id, n]));
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["from_table", "from_column", "to_table", "to_column", "operation", "label", "rule"];
  return [head.join(",")].concat(graph.edges.map((e) => { const a = byId[e.from] || {}, b = byId[e.to] || {}; return [a.table, a.column, b.table, b.column, (OPS[e.kind] || OPS.direct).label, e.label, e.transform].map(esc).join(","); })).join("\n");
}

export default function HubWires({ t, graph, failed, title, subjectInit, foldInit }) {
  const border = t.border || "#d9dee3", sub = t.sub || "#4a5560", text = t.text || "#1a1a1a", panel = t.panel || "#fff", bg = t.bg || "#f4f6f8", muted = t.textMuted || "#7a8690";
  const [pick, setPick] = useState(failed || graph.focus || null);
  const [onlyX, setOnlyX] = useState(false);
  const focus = pick || failed || graph.focus;
  const big = graph.nodes.length > FOLD_ABOVE;
  const byId = useMemo(() => Object.fromEntries(graph.nodes.map((n) => [n.id, n])), [graph]);
  const [open, setOpen] = useState(null);                         // null: as many tables as fit the screen; "all"; or a Set of table keys
  const [budget, setBudget] = useState(560);
  const [find, setFind] = useState("");
  const [zoom, setZoom] = useState(1);
  const [full, setFull] = useState(false);
  const box = useRef(null);
  const boxH = () => { const el = box.current; if (!el) return 560; const r = el.getBoundingClientRect(); return Math.max(300, r.height || 560); };
  const [drill, setDrill] = useState(null);                       // a table key: the picture narrows to it and what is wired to it
  // a big graph is never shown whole by default: the reader picks a main table and sees its lineage; "everything" is a click away
  const subj = useMemo(() => (big ? subjects(graph, focus) : { sources: [], models: [], targets: [] }), [graph, big, focus]);
  const [sideFind, setSideFind] = useState("");
  const [folded, setFolded] = useState(() => new Set(foldInit || []));   // lanes folded shut: the sidebar group closes and the lane's tables go to one line each, from either header
  const toggleLane = (key) => setFolded((f) => { const next = new Set(f); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const [subject, setSubject] = useState(() => {
    if (!big) return "all";
    const asked = tableKey(graph, subjectInit);                    // a deep link or a test says where to start; a table this graph does not hold is never drawn as an empty picture
    if (asked) return asked;
    const hit = [...subj.sources, ...subj.targets].find((x) => x.failed);
    return hit ? hit.key : null;                                  // the failed column's chain, else the picker
  });
  const base = useMemo(() => (big && subject && subject !== "all" ? chainOf(graph, subject) : graph), [graph, big, subject]);
  const G = useMemo(() => (big && drill ? drillInto(base, drill) : base), [base, big, drill]);
  const allTables = useMemo(() => new Set(base.nodes.map((n) => `${n.stage}:${n.table}`)), [base]);
  const bigBase = base.nodes.length > FOLD_ABOVE;
  const openSet = useMemo(() => (open === "all" ? allTables : open || (bigBase ? fitOpen(base, focus, budget) : allTables)), [open, allTables, bigBase, base, focus, budget]);
  const toggleTable = (key) => setOpen((o) => { const next = new Set(o === "all" ? allTables : o || openSet); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const shown = useMemo(() => {
    const everything = !bigBase || open === "all" || drill;
    if (everything && !folded.size) return null;
    const keep = new Set();
    const f = find.trim().toLowerCase();
    base.nodes.forEach((n) => { if (folded.has(laneOf(n))) return; if (everything || openSet.has(`${n.stage}:${n.table}`) || (f && `${n.table}.${n.column}`.toLowerCase().includes(f))) keep.add(n.id); });
    return keep;
  }, [base, focus, bigBase, open, openSet, find, drill, folded]);
  const L = useMemo(() => wireLayout(G, shown ? (n) => shown.has(n.id) : undefined), [G, shown]);
  const drillTo = (key) => { setDrill(key); setFind(""); };
  const drilled = drill ? { key: drill, table: drill.split(":").slice(1).join(":"), cols: graph.nodes.filter((n) => `${n.stage}:${n.table}` === drill).length,
    feeding: new Set(G.edges.filter((e) => `${byId[e.to].stage}:${byId[e.to].table}` === drill).map((e) => `${byId[e.from].stage}:${byId[e.from].table}`)).size,
    fed: new Set(G.edges.filter((e) => `${byId[e.from].stage}:${byId[e.from].table}` === drill).map((e) => `${byId[e.to].stage}:${byId[e.to].table}`)).size } : null;
  const fit = () => { const el = box.current; if (!el) return; const r = el.getBoundingClientRect(); setZoom(Math.max(0.2, Math.min(1, (r.width - 16) / L.W, (boxH() - 16) / L.H))); };
  const fitWidth = () => { const el = box.current; if (!el) return; const r = el.getBoundingClientRect(); setZoom(Math.max(0.25, Math.min(1, (r.width - 16) / L.W))); };
  // first sight: the whole picture when that keeps the text readable (zoom of a half or more), else the width, and scroll
  const READ_ZOOM = 0.8;
  const fitFirst = () => { const el = box.current; if (!el) return; const r = el.getBoundingClientRect(); const all = Math.min(1, (r.width - 16) / L.W, (boxH() - 16) / L.H); setZoom(all >= READ_ZOOM ? all : Math.max(READ_ZOOM, Math.min(1, (r.width - 16) / L.W))); };
  useEffect(() => { fitFirst(); }, [L.W, L.H, full]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setBudget(boxH()); }, [full]); // eslint-disable-line react-hooks/exhaustive-deps  the screen decides how many tables open
  useEffect(() => {
    if (!full) return undefined;
    const onKey = (e) => { if (e.key === "Escape") setFull(false); };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [full]);
  const tr = useMemo(() => tracePath(graph, focus), [graph, focus]);
  const hops = useMemo(() => hopsFor(graph, focus), [graph, focus]);
  const failedNode = failed ? byId[failed] : null;
  const total = G.edges.length, transformed = G.edges.filter((e) => (OPS[e.kind] || OPS.direct).transformed).length;
  const exportCsv = () => { try { const blob = new Blob([wiresCsv(graph)], { type: "text/csv" }); const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "where_in_the_data.csv"; a.click(); } catch { /* no DOM download */ } };
  const ghost = { font: "inherit", fontSize: 10.5, padding: "3px 9px", cursor: "pointer", border: `1px solid ${border}`, borderRadius: 3, background: panel, color: t.accent || "#0f4775" };
  const eyebrow = { fontSize: 9.5, fontWeight: 800, letterSpacing: .6, textTransform: "uppercase", color: muted };
  const wirePath = (a, b) => {
    if (a.x === b.x) { const x = a.x + a.w - 4; return `M${x},${a.y} C${x + 26},${a.y} ${x + 26},${b.y} ${x},${b.y}`; }   // same table: an arc on its right
    const x1 = a.x + a.w, x2 = b.x, mx = (x1 + x2) / 2; return `M${x1},${a.y} C${mx},${a.y} ${mx},${b.y} ${x2},${b.y}`;
  };
  const onPath = (id) => !tr || tr.ns.has(id);
  const label = (n) => `${n.table}.${n.column}`;
  // wires: one per link where either end is a drawn column; the links between two folded ends bundle into one per table pair
  const { bundles, single } = useMemo(() => {
    const bund = {}, sing = [];
    G.edges.forEach((e, i) => {
      const a = L.pos[e.from], b = L.pos[e.to]; if (!a || !b) return;
      if (a.folded && b.folded) {
        if (a.folded === b.folded) return;                              // inside one folded table: nothing to draw
        const k = `${a.folded}|${b.folded}`;
        (bund[k] = bund[k] || { a, b, items: [], transformed: false }).items.push(e);
        if ((OPS[e.kind] || OPS.direct).transformed) bund[k].transformed = true;
      } else sing.push({ e, i });
    });
    return { bundles: Object.values(bund), single: sing };
  }, [G, L]);

  return (
    <div data-wires={focus || ""} data-full={full ? "1" : undefined} style={full ? { position: "fixed", inset: 8, zIndex: 60, display: "flex", flexDirection: "column", border: `1px solid ${border}`, borderRadius: 8, background: panel, overflow: "hidden", boxShadow: "0 8px 40px rgba(0,0,0,.25)" } : { border: `1px solid ${border}`, borderRadius: 8, background: panel, overflow: "hidden" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "9px 12px", borderBottom: `1px solid ${border}` }}>
        <span style={eyebrow}>{title || "Where it lands"}</span>
        <span style={{ fontSize: 10.5, color: sub }}>{L.boxes.length} tables · {total} column links · <b style={{ color: transformed ? "#e67e22" : "#159943" }}>{transformed} transformed</b></span>
        {failedNode && <span data-failed={failed} style={{ fontSize: 10.5, fontWeight: 800, color: "#fff", background: "#c1113a", borderRadius: 3, padding: "1px 8px", fontFamily: MONO }}>✖ {failedNode.status === "absent" ? `${failedNode.table} has not arrived for this date` : `${label(failedNode)} failed here`}</span>}
        {focus && !failedNode && <span style={{ fontSize: 10.5, color: sub }}>tracing <span style={{ fontFamily: MONO }}>{byId[focus] ? label(byId[focus]) : focus}</span></span>}
        <button type="button" onClick={() => setOnlyX((v) => !v)} aria-pressed={onlyX} style={{ ...ghost, ...(onlyX ? { background: "#e67e22", borderColor: "#e67e22", color: "#fff" } : {}) }}>only transformed</button>
        <button type="button" onClick={exportCsv} style={ghost}>⤓ export CSV</button>
        {big && <>
          <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="find a column…" aria-label="find a column" style={{ font: "inherit", fontSize: 10.5, padding: "3px 8px", border: `1px solid ${border}`, borderRadius: 3, width: 150, background: panel, color: text }} />
          {!drill && <button type="button" onClick={() => setOpen((o) => (o === "all" ? null : "all"))} aria-pressed={open === "all"} style={ghost}>{open === "all" ? "fit to screen" : "open all"}</button>}
          {!drill && open && open !== "all" && <button type="button" onClick={() => setOpen(null)} style={ghost} title="back to the tables that fit the screen">reset</button>}
        </>}
        <span style={{ display: "inline-flex", gap: 2, marginLeft: big ? 0 : "auto" }}>
          <button type="button" onClick={() => setZoom((z) => Math.max(0.25, z / 1.2))} style={ghost} aria-label="zoom out">−</button>
          <button type="button" onClick={fit} style={ghost}>fit</button>
          <button type="button" onClick={() => setZoom((z) => Math.min(2, z * 1.2))} style={ghost} aria-label="zoom in">+</button>
          <button type="button" onClick={() => setFull((v) => !v)} aria-pressed={full} style={{ ...ghost, marginLeft: 4 }}>{full ? "exit full screen" : "full screen"}</button>
        </span>
        <span style={{ fontSize: 10, color: muted, marginLeft: big ? "auto" : 0 }}>{big ? "click a table name to open or collapse it · ⌕ drills into it · " : ""}click a column to trace it · wire colour is the operation</span>
      </div>
      <div style={{ display: "flex", alignItems: "stretch", ...(full ? { flex: 1, minHeight: 0 } : {}) }}>
      {big && <aside data-wires-sidebar style={{ width: 232, flex: "0 0 232px", borderRight: `1px solid ${border}`, background: panel, display: "flex", flexDirection: "column", ...(full ? { minHeight: 0 } : { maxHeight: 560 + 36 }) }}>
        <div style={{ padding: "8px 10px 6px", borderBottom: `1px solid ${border}` }}>
          <div style={{ ...eyebrow, marginBottom: 5 }}>Tables · pick one</div>
          <input value={sideFind} onChange={(e) => setSideFind(e.target.value)} placeholder="filter tables…" aria-label="filter tables" style={{ font: "inherit", fontSize: 10.5, padding: "3px 8px", border: `1px solid ${border}`, borderRadius: 3, width: "100%", boxSizing: "border-box", background: panel, color: text }} />
        </div>
        <div style={{ overflow: "auto", flex: 1, minHeight: 0, padding: "4px 0" }}>
          {LANES.map((ln) => {
            const list = [...subj.sources, ...subj.models, ...subj.targets].filter((x) => laneOfTable(graph, x.key) === ln.key);
            const f = sideFind.trim().toLowerCase();
            const rows = f ? list.filter((x) => x.table.toLowerCase().includes(f)) : list;
            if (!rows.length) return null;
            const w = laneWords(ln.key, graph.stage_labels);
            return (
              <div key={ln.key} data-lane-group={ln.key} data-lane-folded={folded.has(ln.key) ? "1" : undefined}>
                <div role="button" tabIndex={0} aria-expanded={!folded.has(ln.key)} onClick={() => toggleLane(ln.key)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggleLane(ln.key); }}
                  title={folded.has(ln.key) ? `open ${w.title}: list its tables and open them in the picture` : `fold ${w.title}: hide its tables here and draw them one line each in the picture`}
                  style={{ ...eyebrow, padding: "7px 10px 3px", fontSize: 9, color: ln.fg, display: "flex", justifyContent: "space-between", cursor: "pointer", userSelect: "none" }}>
                  <span>{folded.has(ln.key) ? "▸ " : "▾ "}{w.title}</span><span style={{ fontWeight: 400, letterSpacing: 0 }}>{rows.length}</span></div>
                {!folded.has(ln.key) && rows.map((x) => {
                  const on = subject === x.key;
                  return (
                    <div key={x.key} role="button" tabIndex={0} data-subject={x.key} data-subject-failed={x.failed ? "1" : undefined} aria-pressed={on}
                      onClick={() => { setSubject(x.key); setDrill(null); setOpen(null); setFind(""); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { setSubject(x.key); setDrill(null); setOpen(null); } }}
                      title={`${x.table}: ${x.columns} columns · its lineage spans ${x.tables} tables, ${x.chainColumns} columns, ${x.links} links${x.bad ? ` · ${x.bad} column${x.bad === 1 ? "" : "s"} with something wrong` : ""}`}
                      style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 10px 4px 8px", cursor: "pointer", borderLeft: `3px solid ${on ? ln.c : "transparent"}`, background: on ? `${ln.c}1a` : "transparent" }}>
                      <span style={{ width: 7, height: 7, borderRadius: 2, background: ln.c, flex: "0 0 7px" }} />
                      <span style={{ fontFamily: MONO, fontSize: 10.5, color: x.failed ? "#c1113a" : text, fontWeight: on || x.failed ? 700 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>{x.failed ? "✖ " : ""}{x.table}</span>
                      {x.bad && !x.failed ? <span style={{ fontSize: 9, fontWeight: 700, color: "#e67e22" }}>●{x.bad}</span> : null}
                      <span style={{ fontFamily: MONO, fontSize: 9, color: muted }}>{x.columns}</span>
                    </div>);
                })}
              </div>);
          })}
        </div>
        <div role="button" tabIndex={0} data-subject="all" aria-pressed={subject === "all"} onClick={() => { setSubject("all"); setDrill(null); setOpen(null); }}
          style={{ padding: "7px 10px", borderTop: `1px solid ${border}`, fontSize: 11, cursor: "pointer", color: subject === "all" ? "#fff" : (t.accent || "#0f4775"), background: subject === "all" ? text : panel, fontWeight: 700 }}>
          Everything · {wireLayout(graph).boxes.length} tables at once
        </div>
      </aside>}
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
      {big && subject && <div data-drill={drill || ""} style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 12px", borderBottom: `1px solid ${border}`, fontSize: 11, color: sub, background: bg }}>
        <span role="link" tabIndex={0} onClick={() => setDrill(null)} style={{ color: drill ? (t.accent || "#0f4775") : text, cursor: drill ? "pointer" : "default", fontWeight: drill ? 600 : 700 }}>{subject === "all" ? `All ${wireLayout(graph).boxes.length} tables` : `${subject.split(":").slice(1).join(":")}: ${new Set(base.nodes.map((n) => `${n.stage}:${n.table}`)).size} tables, ${base.nodes.length} columns`}</span>
        {drilled && <>
          <span style={{ color: muted }}>›</span>
          <span style={{ fontFamily: MONO, fontWeight: 700, color: text }}>{drilled.table}</span>
          <span>{drilled.cols} columns · fed by {drilled.feeding} table{drilled.feeding === 1 ? "" : "s"} · feeds {drilled.fed}</span>
          <button type="button" onClick={() => setDrill(null)} style={{ ...ghost, marginLeft: "auto" }}>← back to all tables</button>
        </>}
        {!drilled && <span style={{ color: muted }}>{subject === "all" ? "table level, by layer: the tables with something to say are open, the rest are one line each; click a name to expand or collapse it" : "from the file to where it lands, by layer, and nothing else; pick another table on the left, or everything"}</span>}
      </div>}

      {big && !subject && <div data-wires-pick style={{ background: bg, padding: "18px 16px", flex: full ? 1 : undefined, minHeight: 200, fontSize: 12.5, color: sub }}>
        <b style={{ color: text }}>Pick a table on the left to see its lineage.</b> A source file shows its RAW and staging tables, the models it feeds and the marts they land in. A model or a target shows everything that feeds it and everything it feeds. "Everything" draws all {wireLayout(graph).boxes.length} tables at once.
      </div>}
      {!(big && !subject) && <div ref={box} data-wires-canvas={bigBase ? "folded" : "open"} style={{ background: bg, padding: 8, overflow: "auto", ...(full ? { flex: 1, minHeight: 0 } : { height: big ? 560 : undefined, maxHeight: 560 }) }}>
        <svg viewBox={`0 0 ${L.W} ${L.H}`} width={Math.round(L.W * zoom)} height={Math.round(L.H * zoom)} style={{ display: "block" }} role="img" aria-label="column wires from source to target, by layer">
          {L.lanes.map((ln) => {
            const w = laneWords(ln.key, graph.stage_labels);
            const total = new Set(graph.nodes.filter((n) => laneOf(n) === ln.key).map((n) => `${n.stage}:${n.table}`)).size;
            const prev = L.lanes[L.lanes.indexOf(ln) - 1];
            const join = prev && (graph.stage_labels || {}).STG1 === "RAW" ? { STG1: "loader ▸", STG2a: "dbt staging ▸", STG2b: "dbt intermediate ▸", DWH: "dbt marts ▸" }[ln.key] : null;
            return (
              <g key={ln.key} data-lane={ln.key} data-lane-tables={ln.tables} data-lane-folded={folded.has(ln.key) ? "1" : undefined}>
                <rect x={ln.x} y={2} width={ln.w} height={L.H - 4} rx="10" fill={ln.c} opacity={folded.has(ln.key) ? 0.05 : 0.09} />
                <rect x={ln.x} y={2} width={ln.w} height="4" rx="2" fill={ln.c} />
                <g data-lane-head onClick={() => toggleLane(ln.key)} style={{ cursor: "pointer" }} role="button" tabIndex={0} aria-expanded={!folded.has(ln.key)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") toggleLane(ln.key); }}>
                  <rect x={ln.x} y={6} width={ln.w} height={LANE_HEAD - 8} fill="transparent" />
                  <text x={ln.x + 10} y={21} fontSize="10" fontWeight="800" letterSpacing="1" fill={ln.fg}>{folded.has(ln.key) ? "▸ " : "▾ "}{w.title}</text>
                  <text x={ln.x + ln.w - 10} y={21} fontSize="9.5" textAnchor="end" fill={ln.fg}>{folded.has(ln.key) ? "folded" : ln.tables === total ? `${ln.tables} table${ln.tables === 1 ? "" : "s"}` : `${ln.tables} of ${total}`}</text>
                  <text x={ln.x + 10} y={35} fontSize="8.5" fill={muted}>{w.means}</text>
                  <title>{`${w.title}: ${w.means}\n${folded.has(ln.key) ? "click to open the lane here and in the list" : "click to fold the lane: its tables go to one line each and the list closes"}`}</title>
                </g>
                {join && <text x={ln.x - LANE_GAP / 2} y={L.H - 8} fontSize="8.5" textAnchor="middle" fill={muted}>{join}</text>}
              </g>);
          })}
          {bundles.map((m, i) => {
            const a = m.a, b = m.b, n = m.items.length;
            const mx = (a.x + a.w + b.x) / 2, my = (a.y + b.y) / 2;
            const x = n > 1 ? Math.min(6, 1 + Math.log2(n + 1) * 1.2) : 1.2;
            return (
              <g key={`b${i}`} opacity={onlyX && !m.transformed ? 0.08 : tr ? 0.3 : 0.6}>
                <path d={wirePath(a, b)} fill="none" stroke={m.transformed ? "#e67e22" : "#9aa7b2"} strokeWidth={x} />
                {n > 1 && <text x={mx} y={my - 4} fontSize="8.5" textAnchor="middle" fill={muted} style={{ fontFamily: MONO }}>{n}</text>}
                <title>{`${n} column link${n === 1 ? "" : "s"} between folded columns · open a table to see them`}</title>
              </g>);
          })}
          {single.map(({ e, i }) => {
            const a = L.pos[e.from], b = L.pos[e.to];
            const op = OPS[e.kind] || OPS.direct;
            const lit = !tr || tr.es.includes(e);
            const dim = onlyX && !op.transformed;
            const red = failed && lit && tr && (tr.up.has(e.to) && tr.up.has(e.from));
            const c = red ? "#c1113a" : op.c;
            const same = a.x === b.x, mx = same ? a.x + a.w + 16 : (a.x + a.w + b.x) / 2, my = (a.y + b.y) / 2;
            return (
              <g key={i} opacity={dim ? 0.08 : lit ? 1 : 0.42}>
                <path d={wirePath(a, b)} fill="none" stroke={c} strokeWidth={lit ? (red ? 2.6 : 2) : 1.4} strokeDasharray={e.kind === "phys" ? "5 4" : undefined} />
                {op.transformed && <circle cx={mx} cy={my} r={lit ? 4 : 3} fill={c} stroke="#fff" strokeWidth="1.2" />}
                {lit && tr && e.label && <text x={mx} y={my - 7} fontSize="8.5" textAnchor="middle" fill={c} style={{ fontFamily: MONO, fontWeight: 600 }}>{e.label}</text>}
                <title>{`${byId[e.from]?.column} → ${byId[e.to]?.column} · ${op.label}${e.transform ? `\n${e.transform}` : ""}`}</title>
              </g>);
          })}
          {L.boxes.map((b) => (
            <g key={b.key} opacity={!tr || b.rows.some((n) => onPath(n.id)) ? 1 : 0.82} data-table={b.key} data-folded={b.hidden ? b.hidden : undefined}>
              <rect x={b.x} y={b.y} width={b.w} height={b.h} rx="5" fill={panel} stroke={LANES[LANE_AT[b.lane]].c} strokeWidth="1.2" />
              <rect x={b.x} y={b.y} width={b.w} height="3" rx="1.5" fill={LANES[LANE_AT[b.lane]].c} />
              <g onClick={() => big && !drill && toggleTable(b.key)} style={{ cursor: big && !drill ? "pointer" : "default" }} data-table-open={big && !drill ? (openSet.has(b.key) ? "yes" : "no") : undefined}>
                <rect x={b.x} y={b.y + 3} width={b.w - (big ? 22 : 0)} height={HEAD - 3} fill="transparent" />
                <text x={b.x + 9} y={b.y + 20} fontSize="11.5" fill={b.hidden && !b.rows.length && failed && failed.startsWith(b.key + ":") ? "#c1113a" : text} style={{ fontFamily: MONO, fontWeight: 700 }}>{b.hidden && !b.rows.length && failed && failed.startsWith(b.key + ":") ? "✖ " : ""}{b.table.length > 22 ? b.table.slice(0, 21) + "…" : b.table}<title>{`${b.table} · ${b.all} columns${big ? (drill === b.key ? " · click to go back" : " · click to drill in") : ""}`}</title></text>
                <text x={b.x + b.w - (big ? 26 : 8)} y={b.y + 20} fontSize="9.5" textAnchor="end" fill={sub} style={{ fontFamily: MONO }}>{b.hidden && !b.rows.length ? `${b.all} cols ▸` : big && !drill && !b.hidden ? `▾ ${b.all}` : b.all}</text>
              </g>
              {big && <g onClick={() => (drill === b.key ? setDrill(null) : drillTo(b.key))} style={{ cursor: "pointer" }} data-drill-table={b.key}>
                <rect x={b.x + b.w - 22} y={b.y + 3} width={21} height={HEAD - 3} fill="transparent" />
                <text x={b.x + b.w - 11} y={b.y + 20} fontSize="11" textAnchor="middle" fill={drill === b.key ? text : (t.accent || "#0f4775")} style={{ fontFamily: MONO }}>{drill === b.key ? "↩" : "⌕"}<title>{drill === b.key ? "back to all tables" : `drill into ${b.table}: its columns and what is wired to them`}</title></text>
              </g>}
              {b.hidden > 0 && b.rows.length > 0 && (() => { const y = b.y + HEAD + b.rows.length * ROW; return (
                <g onClick={() => toggleTable(b.key)} style={{ cursor: "pointer" }} data-fold={b.key}>
                  <rect x={b.x + 1} y={y} width={b.w - 2} height={ROW} fill="transparent" />
                  <line x1={b.x + 1} x2={b.x + b.w - 1} y1={y} y2={y} stroke={border} />
                  <text x={b.x + 10} y={y + 15} fontSize="10.5" fill={t.accent || "#0f4775"} style={{ fontFamily: MONO, fontWeight: 600 }}>+{b.hidden} column{b.hidden === 1 ? "" : "s"}{b.rows.length ? " more" : ""} ▸</text>
                </g>); })()}
              {b.rows.map((n, i) => {
                const y = b.y + HEAD + i * ROW, isF = n.id === failed, isP = n.id === focus, on = onPath(n.id);
                return (
                  <g key={n.id} onClick={() => setPick(n.id === pick ? null : n.id)} style={{ cursor: "pointer" }} data-col={n.id}>
                    <rect x={b.x + 1} y={y} width={b.w - 2} height={ROW} fill={isF ? "#fae0e2" : isP ? "#cae3ee" : on && tr ? `${LANES[LANE_AT[b.lane]].c}18` : "transparent"} stroke={isF ? "#c1113a" : "transparent"} strokeWidth={isF ? 1.4 : 0} />
                    <line x1={b.x + 1} x2={b.x + b.w - 1} y1={y} y2={y} stroke={border} />
                    <text x={b.x + 10} y={y + 15} fontSize="11.5" fill={isF ? "#c1113a" : on || !tr ? text : sub} style={{ fontFamily: MONO, fontWeight: isF || isP || (on && tr) ? 700 : 500 }}>{isF ? "✖ " : ""}{n.column.length > 19 ? n.column.slice(0, 18) + "…" : n.column}<title>{`${n.table}.${n.column}${n.type ? ` · ${n.type}${n.length ? `(${n.length})` : ""}` : ""}`}</title></text>
                    {n.type && <text x={b.x + b.w - 8} y={y + 15} fontSize="9" textAnchor="end" fill={sub} style={{ fontFamily: MONO }}>{n.type}{n.length ? `(${n.length})` : ""}</text>}
                  </g>);
              })}
            </g>))}
        </svg>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 10, color: muted, padding: "6px 4px 0" }}>
          {Object.entries(OPS).filter(([k]) => k !== "bridged").map(([k, v]) => <span key={k}><span style={{ display: "inline-block", width: 18, height: 3, background: v.c, verticalAlign: "middle", marginRight: 5, borderRadius: 2 }} />{v.label}</span>)}
          <span style={{ marginLeft: "auto" }}>a dot on a wire is an operation between source and target · a lane is a layer: the model's folder in the dbt project decides it</span>
        </div>
      </div>}
      </div></div>

      {/* the mapping of the picked column, hop by hop */}
      <div data-hops={hops.length} style={{ borderTop: `1px solid ${border}`, padding: "10px 12px", ...(full ? { maxHeight: 180, overflow: "auto" } : {}) }}>
        <div style={{ display: "flex", gap: 8, alignItems: "baseline", marginBottom: 6 }}>
          <span style={eyebrow}>{failedNode && focus === failed ? "The failed column, source to target" : "The picked column, source to target"}</span>
          <span style={{ fontSize: 10.5, color: sub }}>{hops.length} hop{hops.length === 1 ? "" : "s"} · {hops.filter((h) => h.op.transformed).length} with an operation</span>
        </div>
        {hops.length === 0 && <div style={{ fontSize: 11.5, color: muted }}>Click a column to see its path.</div>}
        {hops.map((h, i) => {
          const bad = failed && (h.to.id === failed || h.from.id === failed);
          return (
            <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 150px 1fr", gap: 10, alignItems: "center", padding: "5px 8px", borderRadius: 4, background: bad ? "#fae0e2" : "transparent", borderTop: i ? `1px solid ${bg}` : "none" }}>
              <span style={{ fontFamily: MONO, fontSize: 10.5, color: text }}>{h.from.table}.<b>{h.from.column}</b></span>
              <span style={{ textAlign: "center" }}>
                <span style={{ fontSize: 9.5, fontWeight: 800, color: "#fff", background: h.op.c, borderRadius: 3, padding: "1px 7px" }}>{h.op.label}</span>
                <div style={{ fontSize: 9.5, color: sub, fontFamily: MONO, marginTop: 2 }}>{h.label || (h.op.transformed ? "" : "0 operations")}</div>
              </span>
              <span style={{ fontFamily: MONO, fontSize: 10.5, color: bad ? "#c1113a" : text }}>→ {h.to.table}.<b>{h.to.column}</b>{bad && h.to.id === failed ? (h.to.status === "absent" ? "  ✖ not arrived" : "  ✖ failed here") : ""}
                {h.transform && <div style={{ fontFamily: "inherit", fontSize: 10.5, color: sub, fontWeight: 400 }}>{h.transform}</div>}</span>
            </div>);
        })}
      </div>
    </div>);
}
