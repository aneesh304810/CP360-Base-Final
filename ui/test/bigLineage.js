// A column graph the size of the deployed end-of-day positions lineage: 43 tables, about 830 column links,
// four stages, one failed column with its path. Used by the HubWires test and the preview render.
export function bigLineage() {
  const nodes = [], edges = [];
  const files = ["EOD_POSITIONS", "TAXLOTS", "ACCOUNTS", "ASSETS", "REFERENCE", "PORTFOLIOS", "CONTACTDETAILS", "ASSETINVCLAS", "FEEGROUP", "PARTIES", "TRANSACTIONHEADER", "TRANSACTIONDETAIL"];
  const cols = (n, k) => Array.from({ length: n }, (_, i) => `${k}_${i + 1}`.toUpperCase());
  const add = (stage, table, names) => { names.forEach((c) => nodes.push({ id: `${stage}:${table}:${c}`, stage, table, column: c, model: table, type: "text", status: "mapped" })); return names.map((c) => `${stage}:${table}:${c}`); };
  const link = (from, to, kind) => edges.push({ from, to, kind: kind || "direct", label: kind === "ren" ? "cast" : kind === "merge" ? "join" : "", transform: "" });
  files.forEach((f, fi) => {
    const n = 12 + (fi * 7) % 30;
    const src = add("SRC", f, cols(n, f.slice(0, 4)));
    const raw = add("STG1", `raw_${f.toLowerCase()}`, cols(n, f.slice(0, 4)));
    src.forEach((id, i) => link(id, raw[i], "direct"));
    const stg = add("STG2", `stg_${f.toLowerCase()}`, cols(n, f.slice(0, 4)).map((c) => c.toLowerCase()));
    raw.forEach((id, i) => link(id, stg[i], i % 3 === 0 ? "ren" : i % 5 === 0 ? "trim" : "direct"));
  });
  const ints = ["int_eod_positions", "int_taxlot", "int_account", "int_instrument"];
  ints.forEach((m, mi) => {
    const out = add("STG2", m, cols(18, m.slice(4, 7)).map((c) => c.toLowerCase()));
    const feed = nodes.filter((n) => n.stage === "STG2" && n.table.startsWith("stg_") && n.table.length % (mi + 2) === 0 || (n.stage === "STG2" && n.table === `stg_${files[mi].toLowerCase()}`));
    feed.slice(0, 18).forEach((n, i) => link(n.id, out[i % out.length], i % 4 === 0 ? "merge" : "direct"));
  });
  const marts = ["gld_positions", "gld_lot_positions", "gld_account_review"];
  marts.forEach((m, mi) => {
    const out = add("DWH", `IMDS ${m}`, cols(14, m.slice(4, 7)).map((c) => c.toUpperCase()));
    const src = nodes.filter((n) => n.stage === "STG2" && n.table === ints[mi]);
    src.slice(0, 14).forEach((n, i) => link(n.id, out[i], "phys"));
  });
  // the failed column: ACCOUNTS.ACCOUNT_BASE_CURRENCY → raw → stg → int_account → gld_account_review
  const focus = "STG2:stg_accounts:acco_2";
  const held = nodes.find((n) => n.id === focus); held.status = "held"; held.bad = 1240; held.reason = "DQ_CURRENCY_UNKNOWN";
  nodes.find((n) => n.id === "SRC:ACCOUNTS:ACCO_2").file = { status: "ABSENT" };
  return { available: true, nodes, edges, focus, business_date: "2026-12-29", manifest_hash: "9592ccdb" };
}
