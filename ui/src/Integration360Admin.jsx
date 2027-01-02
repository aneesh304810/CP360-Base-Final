import React, { useEffect, useState } from "react";
import { integration360Api, I360_API_BASE } from "./integration360Api.js";

// Integration 360 - Admin: every connector the Integration 360 service has (its store, the control, stage 2 and
// target Oracle connections, Airflow's database and API, dbt artifacts, Splunk, the event archive, the gateway,
// the landing folder, the schema registry, the ingest token, alerts), its state after the last test, the fields
// to enter an address, a user id and a password, a Test button and Save & apply. Saving needs the service's
// admin token (I360_ADMIN_TOKEN); it is kept in this browser session only and never shown. Values are read
// back masked; a connector that is off or failing carries the instructions to connect it.

const NAVY = "#10193b", TEAL = "#0e8f7e", RED = "#cc3344", AMBER = "#e0a13d", MUTE = "#5c7c94", BLUE = "#1168bd", MONO = "ui-monospace, Menlo, monospace";
const theme = (t) => ({ border: t.border || "#d9dee3", sub: t.sub || "#4a5560", text: t.text || "#1a1a1a", panel: t.panel || "#fff", bg: t.bg || "#f4f6f8" });

// How to connect each source, in the words an operator needs: what to get, from whom, and where it goes.
export const HOW_TO_CONNECT = {
  store: ["The service's own database. SQLite on a path for a laptop; for shared state the Integration 360 hub schema on Oracle as the store owner.",
    "Form: oracle+oracledb://<store_owner>:<password>@<host>:<port>/<service>. The DBA runs sql/i360_store_schema.sql first; the tables create themselves on first start."],
  oracle: ["The control connection (stage 1): FILE_SCHEMA_CONFIG, FILE_REGISTRY, BBH_BUSINESS_DATE_CONTROL, the RAW_* tables and the channel registries, read-only.",
    "Ask the DBA for a read-only user with SELECT on those tables. Enter host:port/service or the whole oracle+oracledb:// URL; the control and RAW owners go in the two owner fields."],
  staging: ["Stage 2: the STG_* views (held rows and why) and the INT_* tables (rows merged per date). Leave empty if stage 2 lives on the control database.",
    "Same read-only pattern as the control connection; the stage 2 owner goes in the owner field."],
  target: ["Stage 3: the marts, counted as rows updated since the business date by the loading user.",
    "Read-only user on the target database; the mart owner and the loading user id (UPD_USER) go in the two optional fields."],
  airflow_db: ["Airflow's metadata database: dag_run and task_instance straight from PostgreSQL. The cheapest source of runs and tasks.",
    "In the OpenShift console, Airflow project, Workloads > Secrets, open the metadata secret and read `connection`; change the scheme to postgresql+psycopg. From a laptop use oc port-forward to the airflow-db service and localhost as the host. Ask the platform team for a read-only role rather than Airflow's own account."],
  airflow: ["Airflow's REST API: only needed for the one error line of a failed task when the metadata database is connected.",
    "The webserver's in-cluster URL (http://<service>.<project>.svc:8080/api/v1) with a user and password or a bearer token."],
  dbt: ["dbt run results from an artifacts volume, when one is mounted. With ephemeral task pods the results are in the logs instead and the listener reads them.",
    "A folder holding <dag_id>/target/run_results.json, or <dag_id>/<stage>/target/ as the transformation DAG writes one target per stage (build_stg, build_int, build_imds); in OpenShift the artifacts PVC mounted read-only at /mnt/dbt-artifacts."],
  splunk: ["Pull the task pods' log stream from Splunk when the log forwarder cannot be given a second output.",
    "Search head URL, a token and the index; optional sourcetypes and extra search terms."],
  archive: ["The collector's file sink: NDJSON files the service ingests each pull and can replay in full.",
    "A folder path the service can read; in OpenShift a PVC mounted read-only."],
  gateway: ["The CP API gateway's call log when it is reachable over HTTP rather than as the GATEWAY_LOG table.",
    "The admin endpoint URL and a token; leave empty to read the table over the control connection."],
  landing: ["The landing folder, read-only: file names and trailer counts, and files nobody's configuration claims.",
    "A path the service can read; in OpenShift the landing PVC mounted read-only at /mnt/landing."],
  registry: ["Interface contracts, from the SCHEMA_REGISTRY table or config/schema_registry.yml in the repository.",
    "Leave the file setting as the repository default unless the hub keeps the registry as a table."],
  ingest: ["What the pipelines use to push to the service: an HMAC secret or a bearer token shared with the log forwarder and the Airflow callbacks.",
    "Generate a token (openssl rand -hex 32), enter it here and put the same value in the forwarder's Secret and on the Airflow deployment."],
  alerts: ["Where red verdicts, gaps and drift are posted: the log by default, or a webhook.", "A webhook URL, or leave empty to keep alerts in the log and on this page."],
  admin: ["The admin token that lets this page save and apply connector values.", "Set I360_ADMIN_TOKEN on the service and enter it in the token box above; without it this page is read-only."],
};

const Chip = ({ bg, fg, children }) => <span style={{ display: "inline-block", fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 999, background: bg, color: fg }}>{children}</span>;
const stateChip = (st) => st === "ok" ? <Chip bg="#e6f4f2" fg={TEAL}>connected</Chip> : st === "failed" ? <Chip bg="#fbeeee" fg={RED}>failed</Chip> : st === "checking" ? <Chip bg="#fdf1d8" fg="#b8800f">checking…</Chip> : <Chip bg="#eef2f6" fg={MUTE}>not configured</Chip>;

export default function Integration360Admin({ t, initial }) {
  const th = theme(t);
  const [config, setConfig] = useState(initial?.config || null);
  const [status, setStatus] = useState(initial?.status || null);
  const [unreachable, setUnreachable] = useState(initial?.unreachable || false);
  const [mountError, setMountError] = useState(initial?.mountError || null);   // the API answered, but Integration 360 did not start inside it
  const [token, setToken] = useState(() => { try { return (typeof window !== "undefined" && window.sessionStorage.getItem("i360_admin_token")) || ""; } catch { return ""; } });
  const [edits, setEdits] = useState({});
  const [busy, setBusy] = useState({});
  const [msg, setMsg] = useState({});
  const [checking, setChecking] = useState(!initial);   // the connector checks are still running on the API
  useEffect(() => {
    if (initial) return;
    // the config answers at once; the status runs every connector's check (Oracle connects, Airflow, the gateway) and takes seconds,
    // so the cards are drawn first and the states fill in when the checks arrive
    integration360Api.adminConfig()
      .then((c) => { setConfig(c); setUnreachable(false); setMountError(null); })
      .catch(() => { setUnreachable(true); integration360Api.health().then((h) => { if (h && h.mounted === false) setMountError(h.error || "unknown"); }).catch((e) => { const m = /\{.*\}/.exec(String(e && e.message || "")); try { const j = m ? JSON.parse(m[0]) : null; if (j && j.mounted === false) setMountError(j.error || "unknown"); } catch { /* not the mount error */ } }); });
    integration360Api.adminStatus()
      .then((s) => setStatus(s))
      .catch(() => setStatus({ connectors: [], error: "the connector checks did not answer; press Test on a card to check it alone" }))
      .finally(() => setChecking(false));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const keepToken = (v) => { setToken(v); try { if (typeof window !== "undefined") window.sessionStorage.setItem("i360_admin_token", v); } catch { /* private window */ } };
  const byKey = Object.fromEntries(((status && status.connectors) || []).map((c) => [c.key, c]));
  const connectors = (config && config.connectors) || [];
  const counts = connectors.reduce((a, c) => { const st = (byKey[c.key] || {}).state || "off"; a[st] = (a[st] || 0) + 1; return a; }, {});

  const test = (key) => {
    setBusy((b) => ({ ...b, [key]: true }));
    integration360Api.adminTest(key, token).then((r) => { setStatus((s) => ({ connectors: ((s && s.connectors) || []).filter((x) => x.key !== key).concat([{ key, ...r }]) })); setMsg((m) => ({ ...m, [key]: r.detail })); })
      .catch((e) => setMsg((m) => ({ ...m, [key]: String(e.message).startsWith("401") || String(e.message).startsWith("403") ? "the admin token is missing or wrong" : "the service did not answer" })))
      .finally(() => setBusy((b) => ({ ...b, [key]: false })));
  };
  const save = (c) => {
    const values = Object.fromEntries(c.fields.filter((f) => edits[f.env] !== undefined).map((f) => [f.env, edits[f.env]]));
    if (!Object.keys(values).length) return setMsg((m) => ({ ...m, [c.key]: "nothing changed" }));
    setBusy((b) => ({ ...b, [c.key]: true }));
    integration360Api.adminSave(values, token).then(() => integration360Api.adminConfig()).then((cfg) => { setConfig(cfg); setEdits((e) => { const n = { ...e }; Object.keys(values).forEach((k) => delete n[k]); return n; }); test(c.key); })
      .catch((e) => { setMsg((m) => ({ ...m, [c.key]: String(e.message).startsWith("401") || String(e.message).startsWith("403") ? "the admin token is missing or wrong; saving needs I360_ADMIN_TOKEN on the service" : "the service did not answer" })); setBusy((b) => ({ ...b, [c.key]: false })); });
  };

  const panel = { background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "12px 14px" };
  return (
    <div data-i360-admin style={{ padding: "4px 0 24px", color: th.text, fontSize: 12.5 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <h2 style={{ margin: 0, fontSize: 18, color: NAVY }}>Integration 360 · Admin</h2>
        <span style={{ color: th.sub }}>connectors of the Integration 360 service: enter, test, apply</span>
        {config && checking && <span data-checking style={{ marginLeft: "auto", color: th.sub, fontSize: 11.5 }}>checking every connector… the cards below fill in as the checks answer</span>}
        {config && !checking && status && status.error && <span style={{ marginLeft: "auto", color: RED, fontSize: 11.5 }}>{status.error}</span>}
        {config && !checking && !(status && status.error) && <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>{counts.ok ? <Chip bg="#e6f4f2" fg={TEAL}>{counts.ok} connected</Chip> : null}{counts.failed ? <Chip bg="#fbeeee" fg={RED}>{counts.failed} failed</Chip> : null}{counts.off ? <Chip bg="#eef2f6" fg={MUTE}>{counts.off} not configured</Chip> : null}</span>}
      </div>

      {unreachable && mountError && (
        <div data-not-mounted style={{ ...panel, marginTop: 12, borderLeft: `4px solid ${RED}` }}>
          <b style={{ color: RED }}>The CP 360 API is up, but Integration 360 did not start inside it</b>
          <div style={{ marginTop: 6, color: th.sub }}>The API answered <code style={{ fontFamily: MONO }}>{I360_API_BASE}/integration360/health</code> with the reason: <code style={{ fontFamily: MONO, color: RED }}>{mountError}</code></div>
          <ol style={{ margin: "8px 0 0 18px", color: th.sub, lineHeight: 1.6 }}>
            <li>A missing module means the API's Python environment lacks a dependency the package needs: in the api folder run <code style={{ fontFamily: MONO }}>pip install -r requirements.txt</code> (sqlalchemy, httpx, PyYAML, sqlglot, psycopg) and restart the API.</li>
            <li>Then check the API log for "Integration 360 attached" and reload this page.</li>
          </ol>
        </div>)}
      {unreachable && !mountError && (
        <div data-unreachable style={{ ...panel, marginTop: 12, borderLeft: `4px solid ${RED}` }}>
          <b style={{ color: RED }}>The Integration 360 service is not reachable</b>
          <div style={{ marginTop: 6, color: th.sub }}>This page and the Run console read the service at <code style={{ fontFamily: MONO }}>{I360_API_BASE}/integration360</code>. Nothing answered there.</div>
          <ol style={{ margin: "8px 0 0 18px", color: th.sub, lineHeight: 1.6 }}>
            <li>Integration 360 runs inside the CP 360 API (api/integration360, mounted by app/routers_integration360.py). On a laptop start the API, <code style={{ fontFamily: MONO }}>uvicorn app.main:app --port 8000</code> from the api folder, and this UI's dev server proxies <code style={{ fontFamily: MONO }}>/api</code> to it.</li>
            <li>In OpenShift it is the cp-catalog-api deployment: check its log for "Integration 360 attached" and that the route serves <code style={{ fontFamily: MONO }}>/api/integration360/health</code> (docs/INTEGRATION360.md).</li>
            <li>Then reload this page: the connectors appear and each says how to connect it.</li>
          </ol>
        </div>)}

      {!config && !unreachable && <div data-loading style={{ ...panel, marginTop: 12, color: th.sub }}>Loading the connectors from the API…</div>}
      {config && (
        <div style={{ ...panel, marginTop: 12, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <label htmlFor="i360tok" style={{ fontWeight: 700 }}>Admin token</label>
          <input id="i360tok" type="password" value={token} onChange={(e) => keepToken(e.target.value)} placeholder={config.writable ? "I360_ADMIN_TOKEN, to test and save" : "the service has no I360_ADMIN_TOKEN: read-only"} style={{ flex: "1 1 260px", font: "inherit", padding: "7px 10px", border: `1px solid ${th.border}`, borderRadius: 6 }} />
          <span style={{ color: th.sub, fontSize: 11.5 }}>{config.writable ? "kept in this browser session only; values you save go to the service's secrets file and apply without a restart" : "set I360_ADMIN_TOKEN on the service (integration360 admin, or the Secret) to enable saving"}</span>
        </div>)}

      {config && connectors.map((c) => {
        const st = byKey[c.key] || {}; const state = st.state || (checking ? "checking" : "off"); const how = HOW_TO_CONNECT[c.key] || [];
        return (
          <div key={c.key} data-connector={c.key} style={{ ...panel, marginTop: 12, borderLeft: `4px solid ${state === "ok" ? TEAL : state === "failed" ? RED : th.border}` }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <b style={{ fontSize: 13.5 }}>{c.title}</b>{stateChip(state)}
              <span style={{ color: th.sub, fontSize: 11.5 }}>{st.detail || ""}</span>
              {st.checked_at && <span style={{ marginLeft: "auto", fontFamily: MONO, fontSize: 10.5, color: th.sub }}>checked {String(st.checked_at).replace("T", " ").slice(0, 16)}</span>}
            </div>
            <div style={{ color: th.sub, marginTop: 4 }}>{c.why}</div>
            {state !== "ok" && state !== "checking" && how.length > 0 && (
              <div data-how style={{ marginTop: 8, padding: "8px 12px", background: state === "failed" ? "#fdf3f3" : "#f6f8fb", borderRadius: 8, fontSize: 12 }}>
                <b style={{ color: state === "failed" ? RED : NAVY }}>{state === "failed" ? "Failing: check the values below and test again." : "Not connected yet. How to connect:"}</b>
                <div style={{ marginTop: 4 }}>{how[0]}</div><div style={{ marginTop: 2, color: th.sub }}>{how[1]}</div>
              </div>)}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 10, marginTop: 10 }}>
              {c.fields.map((f) => (
                <label key={f.env} style={{ display: "grid", gap: 3, fontSize: 11.5 }}>
                  <span style={{ fontWeight: 600 }}>{f.label} <span style={{ fontFamily: MONO, color: th.sub, fontWeight: 400 }}>{f.env}</span></span>
                  <input type={f.secret ? "password" : "text"} value={edits[f.env] !== undefined ? edits[f.env] : (f.secret ? "" : f.value || "")}
                    placeholder={f.secret ? (f.value ? "(set) type to replace, '-' to clear" : f.placeholder || "") : (f.placeholder || "")}
                    onChange={(e) => setEdits((x) => ({ ...x, [f.env]: e.target.value }))}
                    style={{ font: "inherit", fontFamily: MONO, fontSize: 12, padding: "7px 10px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: th.text }} />
                </label>))}
            </div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10 }}>
              <button type="button" disabled={!!busy[c.key]} onClick={() => test(c.key)} style={{ font: "inherit", fontWeight: 600, padding: "6px 14px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, cursor: "pointer", color: th.text }}>Test</button>
              <button type="button" disabled={!!busy[c.key] || !config.writable} onClick={() => save(c)} style={{ font: "inherit", fontWeight: 600, padding: "6px 14px", border: `1px solid ${NAVY}`, borderRadius: 6, background: config.writable ? NAVY : "#9fb0c3", color: "#fff", cursor: config.writable ? "pointer" : "not-allowed" }}>Save &amp; apply</button>
              {msg[c.key] && <span style={{ fontSize: 11.5, color: th.sub }}>{msg[c.key]}</span>}
            </div>
          </div>);
      })}
    </div>);
}
