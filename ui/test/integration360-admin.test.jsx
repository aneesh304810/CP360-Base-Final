// Integration 360 - Admin: every connector with its state and how to connect it; the Run console warns while no source reports.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Integration360Admin, { HOW_TO_CONNECT } from "../src/Integration360Admin.jsx";
import Integration360Console, { SourcesBanner } from "../src/Integration360Console.jsx";

let BAD = 0;
const ok = (c, m, got = "") => { console.log((c ? "ok   " : "FAIL ") + m + (c ? "" : `  -> ${String(got).slice(0, 220)}`)); if (!c) BAD += 1; };
const t = { border: "#d9dee3", sub: "#4a5560", text: "#1a1a1a", panel: "#fff", bg: "#f4f6f8" };

console.log("-- the admin page from the service's config and status");
const config = { writable: true, secrets_file: ".env", connectors: [
  { key: "store", title: "The service's own store", why: "where verdicts live", fields: [{ env: "I360_STORE_URL", label: "Store URL", secret: true, placeholder: "sqlite:///...", value: "set" }] },
  { key: "oracle", title: "Control connection (Oracle, read-only)", why: "FILE_REGISTRY and friends", fields: [{ env: "I360_ORACLE_DSN", label: "DSN", secret: false, placeholder: "<host>:<port>/<service>", value: "" }, { env: "I360_ORACLE_USER", label: "User id", secret: false, placeholder: "", value: "" }, { env: "I360_ORACLE_PASSWORD", label: "Password", secret: true, placeholder: "", value: "" }] },
  { key: "airflow_db", title: "Airflow metadata database", why: "dag_run and task_instance", fields: [{ env: "AIRFLOW_DB_URL", label: "Database URL", secret: true, placeholder: "postgresql+psycopg://...", value: "set" }] },
] };
const status = { connectors: [{ key: "store", state: "ok", detail: "store answers", checked_at: "2026-12-18T20:00:00" }, { key: "oracle", state: "off", detail: "not configured" }, { key: "airflow_db", state: "failed", detail: "OperationalError: failed to resolve host '<host>'" }] };
const html = renderToStaticMarkup(<Integration360Admin t={t} initial={{ config, status }} />);
ok(html.includes("Integration 360 · Admin") && html.includes("1 connected") && html.includes("1 failed") && html.includes("1 not configured"), "header counts the states", html.slice(0, 300));
ok(html.includes('data-connector="store"') && html.includes("connected") && html.includes("store answers"), "a connected connector shows its last check");
ok(html.includes('data-connector="oracle"') && html.includes("Not connected yet. How to connect:") && html.includes("Ask the DBA for a read-only user"), "an unconfigured connector carries the instructions to connect it");
ok(html.includes('data-connector="airflow_db"') && html.includes("Failing: check the values below") && html.includes("oc port-forward") && html.includes("&lt;host&gt;"), "a failing connector says so, keeps the redacted detail and tells where the URL comes from");
ok(html.includes("I360_ORACLE_DSN") && html.includes('type="password"') && !html.includes("hunter2"), "fields are drawn with their env names; secrets are password inputs");
ok(html.includes("Save &amp; apply") && html.includes("Admin token"), "save and the admin token box are present when the service is writable");
const ro = renderToStaticMarkup(<Integration360Admin t={t} initial={{ config: { ...config, writable: false }, status }} />);
ok(ro.includes("read-only") && ro.includes("set I360_ADMIN_TOKEN on the service"), "without an admin token the page says it is read-only and how to enable saving");
const down = renderToStaticMarkup(<Integration360Admin t={t} initial={{ unreachable: true }} />);
const nostat = renderToStaticMarkup(<Integration360Admin t={t} initial={{ config, status: null }} />);
ok(nostat.includes('data-connector="store"') && nostat.includes("not configured") && !nostat.includes("data-loading"), "with the config alone the cards render; a connector without a check reads not configured");
const nm = renderToStaticMarkup(<Integration360Admin t={t} initial={{ unreachable: true, mountError: "ModuleNotFoundError: No module named 'sqlalchemy'" }} />);
ok(nm.includes("data-not-mounted") && !nm.includes("data-unreachable") && nm.includes("did not start inside it") && nm.includes("No module named &#x27;sqlalchemy&#x27;") && nm.includes("pip install -r requirements.txt"), "when the API is up but the package failed to import, the page shows the reason and the install step");
ok(down.includes("data-unreachable") && down.includes("runs inside the CP 360 API") && down.includes("uvicorn app.main:app") && down.includes("/api/integration360/health") && down.includes("docs/INTEGRATION360.md"), "when the service is down the page says it lives in the CP 360 API and how to reach it");
ok(["store", "oracle", "staging", "target", "airflow_db", "airflow", "dbt", "splunk", "archive", "gateway", "landing", "registry", "ingest", "alerts", "admin"].every((k) => HOW_TO_CONNECT[k] && HOW_TO_CONNECT[k].length === 2), "every connector the service has carries two lines of instructions");
ok(!JSON.stringify(HOW_TO_CONNECT).match(/testbbh|apps\.ocp|https?:\/\/[a-z0-9.-]+\.(com|net)|@bbh|CPACC|PBDWHDBT|2483/), "the instructions name no host, owner or credential");

console.log("-- the Run console warns while nothing reports");
const b1 = renderToStaticMarkup(<SourcesBanner th={t} health={null} reporting={0} />);
ok(b1.includes("data-sources-banner") && b1.includes("not reachable") && b1.includes("Integration 360 - Admin"), "service down: a red banner pointing at the admin page");
const b2 = renderToStaticMarkup(<SourcesBanner th={t} health={{ ok: true, sources: { oracle_control: { available: false, reason: "I360_ORACLE_DSN not set" }, airflow: { available: true } } }} reporting={0} />);
ok(b2.includes("No pipeline has reported yet") && b2.includes("Connected: airflow") && b2.includes("oracle_control (I360_ORACLE_DSN not set)"), "service up, nothing reporting: the banner lists connected and missing sources with reasons");
ok(renderToStaticMarkup(<SourcesBanner th={t} health={{ sources: {} }} reporting={3} />) === "", "once pipelines report, no banner");
const dash = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27", query: {}, live: { dags: {} }, history: { dags: {} }, health: null }} />);
ok(dash.includes("data-sources-banner") && dash.includes("Needs attention"), "the dashboard carries the banner above its usual panels");
const dashLive = renderToStaticMarkup(<Integration360Console t={t} initial={{ today: "2026-11-27", query: {}, live: { dags: {} }, history: { dags: { swp_cash_processing: [{ business_date: "2026-11-27", run_key: "k", state: "success", status: "green", duration_s: 60, failing_checks: 0, warnings: 0, bad_rows: 0 }] } }, health: { sources: {} } }} />);
ok(!dashLive.includes("data-sources-banner") && dashLive.includes("LIVE · 1 of"), "with one pipeline reporting the banner is gone and the LIVE chip counts it");

if (BAD) { console.log(`${BAD} admin assertion(s) failed`); process.exit(1); }
console.log("integration360-admin assertions pass");
