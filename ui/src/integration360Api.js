import { whyOf } from "./WhyList.jsx";
// Integration 360: the live records Airflow, dbt and the checks post (api/app/
// routers_integration360.py), and how they overlay the illustrative pipelines.
// Self-contained: api.js is not edited.
// VITE_I360_API_BASE points the console at the standalone Integration 360 service (the dev server proxies /i360 to it);
// without it the console reads the CP 360 API's own /integration360 routes as before.
const API_BASE = import.meta.env.VITE_I360_API_BASE || import.meta.env.VITE_API_BASE || "/api";

async function _call(path, opts = {}) {
  const r = await fetch(`${API_BASE}${path}`, { headers: { "Content-Type": "application/json", ...(opts.headers || {}) }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  if (!r.ok) throw new Error(`${r.status} ${path}`);
  return r.json();
}

// like _call, with the service's reason on the error (status and detail), for screens that explain a refusal
async function _callD(path) {
  const r = await fetch(`${API_BASE}${path}`, { headers: { "Content-Type": "application/json" } });
  if (!r.ok) {
    let detail = "";
    try { detail = (await r.json()).detail || ""; } catch (e) { detail = ""; }
    throw Object.assign(new Error(`${r.status} ${detail || path}`), { status: r.status, detail });
  }
  return r.json();
}
const _terms = (o) => Object.entries(o || {}).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "").map(([k, v]) => `&${encodeURIComponent(k)}=${encodeURIComponent(String(v).trim())}`).join("");

export const I360_API_BASE = API_BASE;

const _auth = (token) => (token ? { Authorization: `Bearer ${token}` } : {});

export const integration360Api = {
  health: () => _call("/integration360/health"),
  // the connector admin: every connector's fields and masked values, the last check of each, test one, save and apply
  adminConfig: () => _call("/integration360/admin/config"),
  adminStatus: () => _call("/integration360/admin/status"),
  adminTest: (key, token) => _call(`/integration360/admin/test/${encodeURIComponent(key)}`, { method: "POST", headers: _auth(token) }),
  adminSave: (values, token) => _call("/integration360/admin/config", { method: "POST", headers: _auth(token), body: { values, persist: true } }),
  pipelines: (days = 14) => _call(`/integration360/pipelines?days=${days}`),
  runs: (dag) => _call(`/integration360/runs/${encodeURIComponent(dag)}`),
  history: (days = 31) => _call(`/integration360/history?days=${days}`),
  search: (q) => _call(`/integration360/search?q=${encodeURIComponent(q)}`),
  findings: (dag, q = {}) => _call(`/integration360/findings/${encodeURIComponent(dag)}${q.business_date ? `?business_date=${q.business_date}` : ""}`),
  badrows: (stg, raw, business_date, cols = []) => _call(`/integration360/badrows?stg=${encodeURIComponent(stg)}&raw=${encodeURIComponent(raw)}&business_date=${business_date}&cols=${encodeURIComponent(cols.join(","))}`),
  note: (n) => _call("/integration360/note", { method: "POST", body: n }),
  models: (dag, q = {}) => _call(`/integration360/lineage/${encodeURIComponent(dag)}/models${q.business_date ? `?date=${q.business_date}` : ""}`),
  model: (dag, name, q = {}) => _call(`/integration360/lineage/${encodeURIComponent(dag)}/model/${encodeURIComponent(name)}${q.business_date ? `?date=${q.business_date}` : ""}`),
  lineage: (dag, q = {}) => {
    const s = [["date", q.business_date], ["pipeline", q.pipeline], ["model", q.model]].filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");
    return _call(`/integration360/lineage/${encodeURIComponent(dag)}${s ? `?${s}` : ""}`);
  },
  corrections: (dag, business_date, days = 400) => _call(`/integration360/corrections?days=${days}${dag ? `&dag_id=${encodeURIComponent(dag)}` : ""}${business_date ? `&date=${business_date}` : ""}`),
  filesSummary: (days = 31, to) => _call(`/integration360/files/summary?days=${days}${to ? `&to=${to}` : ""}`),
  cost: (days = 31, to) => _call(`/integration360/cost?days=${days}${to ? `&to=${to}` : ""}`),
  evidence: (date) => _call(`/integration360/evidence?date=${date}`),
  evidenceUrl: (date) => `${API_BASE}/integration360/evidence?date=${date}&format=md`,
  exceptions: (business_date) => _call(`/integration360/exceptions?date=${business_date}`),
  timelines: (business_date, q = {}) => _call(`/integration360/timelines?date=${business_date}${q.as_of ? `&as_of=${encodeURIComponent(q.as_of)}` : ""}`),
  // data point time travel: the datasets (no values), a search by key or search columns (keys only), and one key's versions
  datapointDatasets: () => _callD("/integration360/datapoint/datasets"),
  datapointSearch: (dataset, terms, business_date) => _callD(`/integration360/datapoint/search?dataset=${encodeURIComponent(dataset)}${business_date ? `&business_date=${business_date}` : ""}${_terms(terms)}`),
  datapointVersions: (dataset, key, business_date) => _callD(`/integration360/datapoint/versions?dataset=${encodeURIComponent(dataset)}&business_date=${business_date}${_terms(key)}`),
  // one key across every date it was seen on; the records a change file moved on a date (scope delivered) or the records of the date corrected later (scope record)
  datapointHistory: (dataset, key) => _callD(`/integration360/datapoint/history?dataset=${encodeURIComponent(dataset)}${_terms(key)}`),
  datapointChanged: (dataset, business_date, scope = "delivered") => _callD(`/integration360/datapoint/changed?dataset=${encodeURIComponent(dataset)}&business_date=${business_date}&scope=${scope}`),
  timelinesRange: (to, days = 5) => _call(`/integration360/timelines/range?to=${to}&days=${days}`),
  calendar: (from, to) => _call(`/integration360/calendar?from=${from}&to=${to}`),
  timeline: (dag, business_date, q = {}, opts = {}) => _call(`/integration360/timeline/${encodeURIComponent(dag)}?date=${business_date}${q.as_of ? `&as_of=${encodeURIComponent(q.as_of)}` : ""}${q.compare ? `&compare=${encodeURIComponent(q.compare)}` : ""}`, opts),
  rules: (business_date, dag) => _call(`/integration360/rules?date=${business_date}${dag ? `&dag_id=${encodeURIComponent(dag)}` : ""}`),
  reconSummary: (from, to) => _callD(`/integration360/recon/summary?from=${from}&to=${to}`),
  recon: (business_date, dag) => _call(`/integration360/recon?date=${business_date}${dag ? `&dag_id=${encodeURIComponent(dag)}` : ""}`),
  collection: (limit = 10) => _call(`/integration360/collection?limit=${limit}`),
  live: (dag, business_date) => _call(`/integration360/live/${encodeURIComponent(dag)}?date=${business_date}`),
  dag: (dag, q = {}) => _call(`/integration360/dag/${encodeURIComponent(dag)}${q.business_date ? `?date=${q.business_date}` : ""}`),
  trace: (dag, node, q = {}) => _call(`/integration360/lineage/${encodeURIComponent(dag)}/trace?node=${encodeURIComponent(node)}${q.business_date ? `&date=${q.business_date}` : ""}`),
};

/** The live status word for a dag summary (as /pipelines returns it), or null. */
/** The pipelines with the DAG ids the service really runs them on: the deployed ingestion DAG and the transformation DAG replace the
 * designed names once the service has answered, so every call for a run, a DAG drawing or a timeline names the real DAG. */
export function withLiveDags(pipelines, live) {
  const pipes = (live && live.pipelines) || {};
  return pipelines.map((p) => { const lp = pipes[p.id]; return lp ? { ...p, dag_id: lp.dag_id || p.dag_id, transformation_dag_id: lp.transformation_dag_id || null, designed_dag_id: p.dag_id, interfaces: (lp.interfaces && lp.interfaces.length ? lp.interfaces : p.interfaces) || [] } : p; });
}
export const liveStatus = (d) => (d && d.status) || null;

/** The pipelines with live records laid over: status, last run, failed tasks and failing checks. Pure, for tests. */
export function mergeLive(pipelines, live) {
  const dags = (live && live.dags) || {}, pipes = (live && live.pipelines) || {};
  return pipelines.map((p) => {
    const d = pipes[p.id] || (p.dag_id ? dags[p.dag_id] : null);
    if (!d) return { ...p, live: null };
    return { ...p, live: { status: d.status, run: d.run, failedTasks: d.failed_tasks || [], failing: d.failing || [], warnings: d.warnings || [], tasksTotal: d.tasks_total, testsTotal: d.tests_total } };
  });
}

/** The deployed DAGs' task names on the designed steps: [task, step in the flow, task in the designed strip]. First match wins,
 *  so intake_from_source is never read as an int model nor promote_staging_to_landing as a staging one. */
const TASK_PLACE = [
  [/^(intake|promote)_/, /^Landing/, /^wait_for_files/],
  [/^(discover_|read_config)/, /^Landing/, /^read_config/],
  [/^(process_file|load_file)/, /^Validate/, /^load_file/],
  [/^(final_control|evaluate_completeness|completeness)/, /^RAW/, /^completeness/],
  [/^(build|dbt)_(stg|staging)/, /^Staging/, /^dbt_stg/],
  [/^(build|dbt)_int/, /^Intermediate/, /^dbt_int/],
  [/^(build|dbt)_(imds|mart|dim|fact)/, /^(IMDS|PBDW|Mart)/, /^dbt_(imds|mart)/],
  [/^(generate_docs|record_transform|date_close)/, /^Consumers/, /^date_close/],
];
/** Where a task sits on the page: {flow, dagTask}, each -1 when the design has no such step. A designed task's own name wins. */
export function placeTask(task, view) {
  const id = String(task || ""), at = (list, re) => (list || []).findIndex(([n]) => re.test(n));
  const hit = TASK_PLACE.find(([re]) => re.test(id));
  const own = id ? (view.dag || []).findIndex(([n]) => n.startsWith(id)) : -1;
  return { flow: hit ? at(view.flow, hit[1]) : -1, dagTask: own >= 0 ? own : hit ? at(view.dag, hit[2]) : -1 };
}

/** What the collected runs confirm when Airflow cannot be read now: {flow, dag} sets of step indexes. Each step stands on the
 *  task that does its work; final_control_boundary only logs and generate_docs builds no data, so neither confirms anything. */
const PROOF = [[/^discover_/, /^Landing/, /^read_config/], [/^(intake|promote)_/, /^Landing/, /^wait_for_files/], [/^process_file/, /^(Validate|RAW)/, /^load_file/],
  [/^build_stg/, /^Staging/, /^dbt_stg/], [/^build_int/, /^Intermediate/, /^dbt_int/], [/^build_(imds|mart)/, /^(IMDS|PBDW|Mart)/, /^dbt_(imds|mart)/], [/^record_transformed/, null, /^date_close/]];
export function confirmedSteps(stages, view, filesIn) {
  const flow = new Set(), dag = new Set(), mark = (set, list, re) => (list || []).forEach(([n], i) => { if (re && re.test(n)) set.add(i); });
  (stages || []).flatMap((s) => s.done || []).forEach((task) => PROOF.forEach(([t, f, d]) => { if (t.test(task)) { mark(flow, view.flow, f); mark(dag, view.dag, d); } }));
  if (filesIn) { mark(flow, view.flow, /^(Landing|Validate|RAW)/); if (dag.size) mark(dag, view.dag, /^completeness/); }
  return { flow, dag };
}

/** A live finding as the page's case shape, so the same record and bad-records panels draw it. */
/** The case for a date whose verdict is red or amber but no dbt finding or failed task says why: the verdict's own reason,
 *  placed on the step and the task the reason names, so the page never says "nothing wrong" under an amber light. */
export function caseFromVerdict(v, p, view) {
  const why = whyOf(v), steps = Array.isArray(v.why) ? [...new Set(why.map((w) => w.todo).filter(Boolean))] : [];
  const reason = String(v.reason || ""), R = reason.toLowerCase(), ft = String(v.failed_task || "");
  const fi = (re) => Math.max(0, (view.flow || []).findIndex(([n]) => re.test(n)));
  const di = (re) => Math.max(0, (view.dag || []).findIndex(([n]) => re.test(n)));
  const last = Math.max(0, (view.flow || []).length - 1), lastTask = Math.max(0, (view.dag || []).length - 1);
  let flow = 0, dagTask = di(/wait|sensor|intake/i), what = "", todo = "";
  // blocks: the steps after the marked one wait on it. Rows held or not merged do not stop the run, and a late date has no step to mark at all.
  let blocks = true, late = false;
  if (ft) {
    ({ flow, dagTask } = placeTask(ft, view));
    blocks = flow >= 0;
    what = `task ${ft} failed`; todo = "The task's tries and its error line are in the DAG above; the full log is in Airflow.";
  } else if (/quarantined/.test(R)) { flow = fi(/Validate/i); dagTask = di(/load/i); what = "a file was quarantined"; todo = "The registry row in the Files panel carries the error code and the detail. Correct the file and place it back in landing; the loader replays it."; }
  else if (/failed:|load failed|raw count/.test(R)) { flow = fi(/RAW/i); dagTask = di(/load/i); what = "a load failed"; todo = "The registry row says what the loader hit. RAW rows for the date are checked before a retry so nothing is loaded twice."; }
  else if (/not arrived|waiting for|not complete|missing/.test(R)) { flow = 0; dagTask = di(/wait|sensor|intake/i); what = "files are not in"; todo = "The date stays open until the file lands. Check the landing folder and the feed's delivery window; the sensor re-arms on the next schedule."; }
  else if (/held|rejected by the provider/.test(R)) { flow = fi(/Staging/i); dagTask = di(/stg/i); blocks = false; what = "rows were held"; todo = "The held rows carry their reason in the staging DQ flags; the Reconcile tab lists them by reason, and they replay when the missing context arrives."; }
  else if (/check.*failing/.test(R)) { flow = fi(/Intermediate/i); dagTask = di(/int/i); what = "a check failed"; todo = "The failing check is a dbt test; its rows are kept when store_failures is on."; }
  else if (/not merged|nothing merged|nothing landed/.test(R)) { const land = !/merged/.test(R); flow = land ? fi(/IMDS|Mart/i) : fi(/Intermediate/i); dagTask = land ? di(/imds|mart/i) : di(/int/i); blocks = false; what = land ? "nothing reached the target" : "rows did not reach stage 2"; todo = "Compare the table the reason names with its staging model for the date; the merge key and the model's filter decide what is kept."; }
  else if (/after the deadline|past the deadline/.test(R)) {
    late = v.completeness === "complete"; blocks = !late; flow = late ? -1 : last; dagTask = late ? -1 : lastTask;
    what = late ? "everything arrived, but after the cutoff" : "the date closed late";
    todo = `${late ? "Nothing is waiting. " : ""}Compare the arrival time of the last file with the cutoff; the SLA is set per pipeline.`;
  }
  else if (/gap|stalled/.test(R)) { flow = 0; dagTask = 0; what = "the stream has a gap"; todo = "A sequence gap or a stalled listener: the events panel names the box and the lag."; }
  // whether the date closed is the verdict's answer (date_closed on a history row, whose own `closed` is the run's end time); none given is said so, never shown as open
  const closed = String(("date_closed" in v ? v.date_closed : v.closed) || "").toLowerCase(), isClosed = closed === "closed" || /^\d/.test(closed);
  const red = v.status === "red", up = (x) => String(x || "").toUpperCase() || "UNKNOWN";
  return {
    id: `verdict-${v.business_date || ""}`, live: true, engine: "verdict", kind: "Pipeline verdict", severity: red ? "high" : "medium", status: red ? "failed" : "warning",
    pipeline: p.name, dag: ((v.stages || [])[0] || {}).dag_id || p.dag_id, why: Array.isArray(v.why) ? why : [], rule: v.error_code || (ft ? `task ${ft}` : (reason.split(/[:;·]/)[0] || (red ? "failed" : "needs a look")).trim()),
    expectation: "complete · on time · clean", observed: `${v.completeness || "unknown"} · ${v.timeliness || "unknown"} · ${v.correctness || "unknown"}`, threshold: isClosed ? `date closed${closed === "closed" ? "" : ` ${closed}`}` : closed === "open" ? "date still open" : "",
    bad: v.held_rows || 0, total: 0, message: late ? "Everything arrived, but the last of it finished after the cutoff. Nothing is waiting." : reason || `Integration 360 judged this date ${red ? "red" : "amber"}: ${what || "see the panels on this page"}.`, cause: "",
    sample: [{ completeness: up(v.completeness), timeliness: up(v.timeliness), correctness: up(v.correctness), closed: closed ? closed.toUpperCase() : "NOT REPORTED" }],
    flow, dagTask, task: ft, blocks, late, column: "", registry: v.run_key ? `run ${v.run_key}` : v.business_date ? `business date ${v.business_date}` : "",
    i360: `Integration 360 judged this date ${red ? "RED" : "AMBER"}${what ? ` because ${what}` : ""}. ${steps.length ? steps.join(" ") : todo}`.trim(), records: null,
  };
}

export function caseFromFinding(f, p, view) {
  const placed = f.task_id ? placeTask(f.task_id, view) : null;      // a failed task: on its own step, or on none; a check: guessed from its kind
  const kind = { dbt_test: "Transformation tests", dbt_model: "Transformation tests", dbt_freshness: "Monitoring", great_expectations: "Validation", soda: "Monitoring", loader: "Validation", airflow: "Orchestration" }[f.rule_kind] || "Validation";
  const stepGuess = f.rule_kind === "dbt_freshness" || f.rule_kind === "loader" ? 1 : f.rule_kind && f.rule_kind.startsWith("dbt") ? Math.max(0, (view.flow || []).findIndex(([n]) => /Intermediate/.test(n))) : 3;
  const colId = f.column_name ? (view.graph.nodes.find((n) => n.column.toLowerCase() === String(f.column_name).toLowerCase() && (!f.model_name || n.table.toLowerCase() === String(f.model_name).toLowerCase())) || view.graph.nodes.find((n) => n.column.toLowerCase() === String(f.column_name).toLowerCase()) || {}).id : null;
  const rows = Array.isArray(f.bad_rows) ? f.bad_rows : [];
  const cols = rows.length ? Object.keys(rows[0]) : [];
  return {
    id: f.test_key || f.task_key, live: true, engine: f.rule_kind || "airflow", kind, severity: f.severity === "warn" || f.status === "warn" ? "medium" : "high", status: f.status === "warn" ? "warning" : "failed",
    pipeline: p.name, dag: p.dag_id, rule: f.test_name || f.error_code || f.task_id || "", expectation: f.expected || "", observed: f.observed || (f.failures != null ? `${f.failures} failing rows` : f.error_detail || ""), threshold: f.threshold || "",
    bad: f.failures || 0, total: f.total_rows || 0, message: f.message || f.error_detail || "", cause: "", sample: rows.length ? rows.slice(0, 3) : [{ record: f.model_name || f.task_id || "", status: f.status || f.state || "" }],
    flow: placed ? placed.flow : stepGuess, dagTask: placed ? placed.dagTask : Math.min(stepGuess + 1, (view.dag || []).length - 1), task: f.task_id || "", blocks: !placed || placed.flow >= 0, column: colId || view.graph.focus, registry: f.run_key ? `run ${f.run_key}` : "", i360: `${f.rule_kind || "airflow"} reported this on ${f.business_date || "the latest run"}.`,
    records: rows.length ? { table: f.model_name || "", registry: f.run_key || "", total: f.total_rows || rows.length, bad: cols.filter((c) => c.toLowerCase() === String(f.column_name || "").toLowerCase()), columns: cols, rows: rows.map((r) => cols.map((c) => r[c])) }
      : { none: f.rule_kind === "dbt_freshness" ? "No rows: the source was not fresh." : "The check did not carry its rows. Turn store_failures on, or post bad_rows with the check." },
  };
}
