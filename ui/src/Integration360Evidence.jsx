import React from "react";

/**
 * The control evidence for one business date: what was expected, what arrived and when, whether the control totals held,
 * what ran, what the tests said, what was held back, how the date was closed, what was corrected, who looked at restricted
 * values, and what the operators wrote. Every section names its source. Prints as a page; the service also serves it as a document.
 */
const MONO = "ui-monospace, Menlo, monospace";
const NAVY = "#10193b", TEAL = "#0e8f7e", RED = "#cc3344", AMBER = "#e0a13d";
const n = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString());
const hm = (iso) => (iso ? String(iso).replace("T", " ").slice(0, 16) : "");
const TOTAL_TONE = { held: TEAL, mismatch: RED, refused: RED, "not loaded": AMBER, absent: AMBER };
const STATUS_TONE = { green: TEAL, amber: "#b8800f", red: RED };

function Section({ th, title, sub, source, children, attr }) {
  return (
    <div {...(attr ? { [attr]: "" } : {})} style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px 12px", breakInside: "avoid" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}>
        <b style={{ fontSize: 12.5, color: th.text }}>{title}</b>
        {sub && <span style={{ fontSize: 11, color: th.sub }}>{sub}</span>}
        {source && <span style={{ marginLeft: "auto", fontSize: 10, color: th.sub, fontFamily: MONO }}>source: {source}</span>}
      </div>
      {children}
    </div>);
}
function Table({ th, cols, rows, empty, keyOf }) {
  if (!rows || !rows.length) return <div style={{ fontSize: 11.5, color: th.sub, padding: "4px 0" }}>{empty}</div>;
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
      <thead><tr style={{ color: th.sub, textAlign: "left" }}>{cols.map(([h]) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}`, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={keyOf ? keyOf(r, i) : i}>{cols.map(([h, f, style]) => <td key={h} style={{ padding: "4px 8px", verticalAlign: "top", borderBottom: `1px solid ${th.border}22`, ...(style ? style(r) : {}) }}>{f(r)}</td>)}</tr>)}</tbody>
    </table>);
}

export default function Integration360Evidence({ t = {}, evidence, mdUrl, onPrint }) {
  const th = { text: t.text || NAVY, sub: t.sub || "#5c7c94", panel: t.panel || "#fff", border: t.border || "#d9dee3" };
  if (!evidence) return <div data-evidence="loading" style={{ marginTop: 12, color: th.sub, fontSize: 12 }}>Assembling the evidence for the date…</div>;
  if (evidence.error) return <div data-evidence="error" style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${RED}`, borderRadius: 10, padding: "10px 14px", fontSize: 12.5 }}><b style={{ color: th.text }}>The evidence could not be assembled.</b> <span style={{ color: th.sub }}>{evidence.error}</span></div>;
  const S = evidence.summary || {}, ct = S.control_totals || {}, tc = (evidence.tests && evidence.tests.counts) || {}, src = evidence.sources || {};
  const chip = (label, v, tone) => <span style={{ display: "inline-flex", gap: 5, alignItems: "baseline", fontSize: 11.5, color: th.sub }}><b style={{ fontFamily: MONO, color: tone || th.text }}>{v}</b>{label}</span>;
  const ghost = { font: "inherit", fontSize: 11.5, padding: "5px 11px", border: `1px solid ${th.border}`, borderRadius: 6, background: th.panel, color: th.text, cursor: "pointer", textDecoration: "none" };
  const dc = evidence.date_control;
  return (
    <div data-evidence="ok" data-evidence-status={evidence.status}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 12 }}>
        <b style={{ fontSize: 13, color: th.text }}>Control evidence · {evidence.business_date}</b>
        <span style={{ fontSize: 11, fontWeight: 800, color: "#fff", background: STATUS_TONE[evidence.status] || th.sub, borderRadius: 4, padding: "1px 8px", textTransform: "uppercase" }}>{evidence.status}</span>
        <span style={{ fontSize: 11, color: th.sub }}>generated {hm(evidence.generated_at)} by Integration 360</span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
          {mdUrl && <a href={mdUrl} download={`control-evidence-${evidence.business_date}.md`} style={ghost}>⤓ document</a>}
          <button type="button" onClick={() => (onPrint ? onPrint() : (typeof window !== "undefined" && window.print && window.print()))} style={ghost}>print</button>
        </span>
      </div>
      <div data-evidence-summary style={{ display: "flex", gap: 18, flexWrap: "wrap", marginTop: 8, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px" }}>
        {chip("files expected", S.expected)}{chip("received", S.received)}{chip("control totals held", ct.held, TEAL)}{chip("mismatch", ct.mismatch, ct.mismatch ? RED : undefined)}{chip("refused", ct.refused, ct.refused ? RED : undefined)}
        {chip("not loaded", ct["not loaded"], ct["not loaded"] ? "#b8800f" : undefined)}{chip("absent", ct.absent, ct.absent ? "#b8800f" : undefined)}
        {chip("runs", S.runs)}{chip("failed", S.failed_runs, S.failed_runs ? RED : undefined)}{chip("tests failing", tc.fail, tc.fail ? RED : undefined)}{chip("warning", tc.warn, tc.warn ? "#b8800f" : undefined)}
        {chip("rows held", n(S.held_rows), S.held_rows ? RED : undefined)}{chip("corrections", S.corrections)}{chip("restricted lookups", S.lookups)}
      </div>

      <Section th={th} title="Deliveries" sub="expected from the pipelines, received per the registry, control total judged per file" source={src.deliveries} attr="data-evidence-deliveries">
        <Table th={th} rows={evidence.deliveries} keyOf={(r) => r.interface} empty="No file expected or received."
          cols={[["Interface", (r) => <span style={{ fontFamily: MONO, fontWeight: 700 }}>{r.interface}</span>], ["Status", (r) => r.status, (r) => ({ color: r.status === "ARCHIVED" ? TEAL : r.status === "ABSENT" ? "#b8800f" : RED, fontWeight: 700 })],
            ["File", (r) => <span style={{ fontFamily: MONO, fontSize: 10.5 }}>{r.src_file_name || ""}</span>], ["Received", (r) => hm(r.received_at)], ["Loaded", (r) => hm(r.loaded_at)], ["Archived", (r) => hm(r.archived_at)],
            ["File rows", (r) => n(r.file_rows)], ["Trailer", (r) => n(r.trailer_rows)], ["RAW rows", (r) => n(r.raw_rows)],
            ["Control total", (r) => r.control_total, (r) => ({ color: TOTAL_TONE[r.control_total] || th.text, fontWeight: 700 })], ["Retries", (r) => r.retries || ""], ["Error", (r) => <span style={{ fontFamily: MONO, color: RED }}>{r.error_code || ""}</span>]]} />
      </Section>

      <Section th={th} title="Runs" sub="every run of the night for this business date" source={src.runs} attr="data-evidence-runs">
        <Table th={th} rows={evidence.runs} keyOf={(r) => `${r.dag_id}:${r.run_id}`} empty="No run recorded for the date."
          cols={[["DAG", (r) => <span style={{ fontFamily: MONO }}>{r.dag_id}</span>], ["Run", (r) => <span style={{ fontFamily: MONO, fontSize: 10.5 }}>{r.run_id}</span>], ["State", (r) => r.state, (r) => ({ color: r.state === "failed" ? RED : r.state === "success" ? TEAL : th.text, fontWeight: 700 })],
            ["Started", (r) => hm(r.started_at)], ["Ended", (r) => hm(r.ended_at)], ["Duration", (r) => (r.duration_s != null ? `${Math.round(r.duration_s / 60)} min` : "")], ["Tasks", (r) => r.tasks], ["Stopped at", (r) => <span style={{ fontFamily: MONO, color: RED }}>{r.failed_task || ""}{r.error_code ? ` · ${r.error_code}` : ""}</span>]]} />
      </Section>

      <Section th={th} title="Tests" sub={`pass ${tc.pass || 0} · fail ${tc.fail || 0} · warn ${tc.warn || 0} · error ${tc.error || 0}`} source={src.tests} attr="data-evidence-tests">
        <Table th={th} rows={evidence.tests && evidence.tests.failing} empty="No failing or warning test."
          cols={[["Model", (r) => <span style={{ fontFamily: MONO }}>{r.model || ""}</span>], ["Test", (r) => <span style={{ fontFamily: MONO }}>{r.test || ""}</span>], ["Column", (r) => <span style={{ fontFamily: MONO }}>{r.column || ""}</span>], ["Status", (r) => r.status, (r) => ({ color: r.status === "fail" || r.status === "error" ? RED : "#b8800f", fontWeight: 700 })], ["Failures", (r) => n(r.failures)]]} />
      </Section>

      <Section th={th} title="Pipelines" sub="the verdict per pipeline, as computed for the date" source={src.pipelines} attr="data-evidence-pipelines">
        <Table th={th} rows={evidence.pipelines} keyOf={(r) => r.pipeline_id} empty="No verdict for the date yet: collect first."
          cols={[["Pipeline", (r) => <b>{r.name}</b>], ["Status", (r) => r.status, (r) => ({ color: STATUS_TONE[r.status] || th.text, fontWeight: 800, textTransform: "uppercase" })], ["Complete", (r) => r.completeness], ["On time", (r) => r.timeliness], ["Correct", (r) => r.correctness],
            ["Closed", (r) => r.closed || ""], ["Held rows", (r) => n(r.held_rows), (r) => ({ color: r.held_rows ? RED : th.text })], ["Reason", (r) => <span style={{ color: th.sub }}>{r.reason || ""}</span>], ["Computed", (r) => hm(r.computed_at)]]} />
      </Section>

      <Section th={th} title="Date control" sub="how the hub gated and closed the date" source={src.date_control} attr="data-evidence-datecontrol">
        {dc ? <div style={{ fontSize: 11.5, color: th.text, display: "flex", gap: 16, flexWrap: "wrap" }}>
          <span>status <b style={{ fontFamily: MONO }}>{dc.status}</b></span>{dc.expected_feeds != null && <span data-evidence-feeds>feeds loaded <b style={{ fontFamily: MONO }}>{dc.loaded_feeds} of {dc.expected_feeds}</b></span>}{dc.missing_feeds && <span>missing <b style={{ fontFamily: MONO }}>{dc.missing_feeds}</b></span>}{dc.blocked_feeds && <span>blocked <b style={{ fontFamily: MONO }}>{dc.blocked_feeds}</b></span>}{dc.sla_cutoff && <span>SLA cut-off <b style={{ fontFamily: MONO }}>{hm(dc.sla_cutoff)}</b></span>}<span>triggered <b style={{ fontFamily: MONO }}>{hm(dc.triggered_at) || "not yet"}</b></span>
          {dc.failed_at ? <span>failed <b style={{ fontFamily: MONO }}>{hm(dc.failed_at)}</b></span> : <span>completed <b style={{ fontFamily: MONO }}>{hm(dc.completed_at) || "not yet"}</b></span>}{dc.ingestion_run_id && <span>ingestion run <span style={{ fontFamily: MONO }}>{dc.ingestion_run_id}</span></span>}<span>transformation run <span style={{ fontFamily: MONO }}>{dc.transformation_run_id || ""}</span></span>
        </div> : <div style={{ fontSize: 11.5, color: th.sub }}>No date control row for the date, or the table was not readable, when this was generated.</div>}
      </Section>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Section th={th} title="Corrections" sub="files that changed state after first being seen" source={src.corrections} attr="data-evidence-corrections">
          {(evidence.corrections || []).length ? <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11.5 }}>{evidence.corrections.map((c, i) => <li key={i}><span style={{ fontFamily: MONO }}>{c.kind} {c.file || ""}</span>: {c.before || ""} → {c.after || ""} <span style={{ color: th.sub }}>({hm(c.detected_at)})</span></li>)}</ul> : <div style={{ fontSize: 11.5, color: th.sub }}>None recorded.</div>}
        </Section>
        <Section th={th} title="Operator notes" sub="root cause and action written on the date" source={src.notes} attr="data-evidence-notes">
          {(evidence.notes || []).length ? <ul style={{ margin: 0, paddingLeft: 18, fontSize: 11.5 }}>{evidence.notes.map((x, i) => <li key={i}><span style={{ fontFamily: MONO }}>{x.pipeline}</span>: {x.root_cause || ""}{x.action ? <> · action: {x.action}</> : null} <span style={{ color: th.sub }}>({x.author || "unknown"}, {hm(x.at)})</span></li>)}</ul> : <div style={{ fontSize: 11.5, color: th.sub }}>None.</div>}
        </Section>
      </div>

      <Section th={th} title="Access to restricted values" sub="every data-point lookup on this date is audited; values are never stored" source={src.access} attr="data-evidence-access">
        <div style={{ fontSize: 11.5, color: th.text }}>{(evidence.access || {}).lookups || 0} lookup(s) by {((evidence.access || {}).users || []).length} user(s){((evidence.access || {}).datasets || []).length ? <> on <span style={{ fontFamily: MONO }}>{evidence.access.datasets.join(", ")}</span></> : null}; {(evidence.access || {}).denied || 0} refused.</div>
      </Section>
      <div style={{ marginTop: 10, fontSize: 10.5, color: th.sub }}>Assembled from the hub's registry, the Airflow run records, the dbt results and the verdicts at the time shown; each section names its source so the line can be checked at the source.</div>
    </div>);
}
