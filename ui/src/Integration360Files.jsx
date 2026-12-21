import React from "react";
import { fmtDay } from "./integration360History.js";

/**
 * File ingestion over a window of the registry, from Integration 360's /files/summary: daily health, expected against
 * received, the error trends, the files most often failing, recurring failures, retries, late files, reconciliation
 * mismatches and the places where the configuration and the outcomes disagree. Pure drawing: the summary comes in as a prop.
 */
const MONO = "ui-monospace, Menlo, monospace";
const TEAL = "#0e8f7e", RED = "#cc3344", AMBER = "#e0a13d", NAVY = "#10193b";
const n = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString());
const pct = (v) => (v == null ? "" : `${v}%`);

function Table({ th, cols, rows, keyOf, attr, empty }) {
  if (!rows || !rows.length) return <div style={{ fontSize: 11.5, color: th.sub, padding: "4px 0" }}>{empty}</div>;
  return (
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5 }}>
      <thead><tr style={{ color: th.sub, textAlign: "left" }}>{cols.map(([h]) => <th key={h} style={{ fontWeight: 700, padding: "4px 8px", borderBottom: `1px solid ${th.border}`, whiteSpace: "nowrap" }}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((r, i) => <tr key={keyOf ? keyOf(r, i) : i} {...(attr ? { [attr[0]]: attr[1](r) } : {})}>{cols.map(([h, f, style]) => <td key={h} style={{ padding: "4px 8px", verticalAlign: "top", ...(typeof style === "function" ? style(r) : style || {}) }}>{f(r)}</td>)}</tr>)}</tbody>
    </table>);
}

function Section({ th, title, sub, count, tone, children, attr }) {
  return (
    <div {...(attr ? { [attr]: "" } : {})} style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px 12px", borderLeft: tone ? `4px solid ${tone}` : `1px solid ${th.border}` }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}>
        <b style={{ fontSize: 12.5, color: th.text }}>{title}</b>
        {count != null && <span style={{ fontFamily: MONO, fontSize: 11, fontWeight: 700, color: count ? (tone || th.text) : th.sub }}>{count}</span>}
        {sub && <span style={{ fontSize: 11, color: th.sub }}>{sub}</span>}
      </div>
      {children}
    </div>);
}

export default function Integration360Files({ t = {}, summary, days, onDays }) {
  const th = { text: t.text || NAVY, sub: t.sub || "#5c7c94", panel: t.panel || "#fff", border: t.border || "#d9dee3" };
  if (!summary) return <div data-files-summary="loading" style={{ marginTop: 12, color: th.sub, fontSize: 12 }}>Reading the file registry for the window…</div>;
  if (summary.error) return <div data-files-summary="error" style={{ marginTop: 12, background: th.panel, border: `1px solid ${th.border}`, borderLeft: `4px solid ${RED}`, borderRadius: 10, padding: "10px 14px", fontSize: 12.5 }}><b style={{ color: RED }}>The file registry could not be read.</b> <span style={{ color: th.sub }}>{summary.error}</span></div>;
  const T = summary.totals || {}, W = summary.window || {};
  const dates = summary.by_date || [];
  const maxTotal = Math.max(1, ...dates.map((d) => d.total || 0));
  const tile = (l, v, s, tone) => <div style={{ background: th.panel, border: `1px solid ${th.border}`, borderRadius: 10, padding: "10px 14px", minWidth: 0 }}><div style={{ fontSize: 10.5, fontWeight: 800, color: th.sub, textTransform: "uppercase", letterSpacing: 0.4 }}>{l}</div><div style={{ fontSize: 20, fontWeight: 800, color: tone || th.text, fontFamily: MONO }}>{v}</div><div style={{ fontSize: 10.5, color: th.sub }}>{s}</div></div>;
  const missingDates = (summary.missing || []).filter((m) => m.files && m.files.length), emptyDates = (summary.missing || []).filter((m) => !m.files || !m.files.length);
  return (
    <div data-files-summary="ok" style={{ marginTop: 12 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 11.5, color: th.sub }}>
        <b style={{ fontSize: 13, color: th.text }}>File ingestion</b>
        <span>{W.from} to {W.to} · {W.business_days} business days · {W.dates_seen} with files · read now from the file registry</span>
        {onDays && <span style={{ marginLeft: "auto", display: "flex", border: `1px solid ${th.border}`, borderRadius: 8, overflow: "hidden" }}>{[14, 31, 62, 93].map((d) => <button key={d} type="button" aria-pressed={days === d} onClick={() => onDays(d)} style={{ font: "inherit", fontSize: 11.5, fontWeight: days === d ? 700 : 500, padding: "4px 10px", border: 0, background: days === d ? NAVY : th.panel, color: days === d ? "#fff" : th.text, cursor: "pointer" }}>{d} days</button>)}</span>}
      </div>
      <div data-files-tiles style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0,1fr))", gap: 10, marginTop: 10 }}>
        {tile("Files", n(T.records), `${n(T.observed)} of ${n(T.configured)} configured types seen`)}
        {tile("Archived", n(T.archived), "loaded and reconciled", TEAL)}
        {tile("Quarantined or failed", n(T.failed), pct(T.success_pct) ? `success rate ${pct(T.success_pct)}` : "", T.failed ? RED : TEAL)}
        {tile("In progress", n(T.in_progress), "received, validated or loading", T.in_progress ? "#b8800f" : th.text)}
        {tile("With retries", n(T.with_retries), `highest ${n(T.max_retry)}`, T.max_retry >= (summary.rules || {}).retry_threshold ? "#b8800f" : th.text)}
        {tile("Dates missing files", n(missingDates.length + emptyDates.length), `${emptyDates.length} with none at all`, missingDates.length + emptyDates.length ? "#b8800f" : TEAL)}
      </div>

      <Section th={th} title="Daily health" sub="archived against quarantined per business date; the bar is the day's file count, the red part what failed" attr="data-files-daily">
        <div style={{ display: "grid", gridTemplateColumns: `repeat(${Math.max(1, dates.length)}, minmax(0,1fr))`, gap: 3, alignItems: "end", height: 64, marginTop: 4 }}>
          {dates.map((d) => { const h = Math.max(3, Math.round((d.total || 0) / maxTotal * 64)), fh = Math.round(h * ((d.failed || 0) / Math.max(1, d.total || 0)));
            return <span key={d.business_date} title={`${d.business_date} · ${d.archived} archived · ${d.failed} failed · ${d.in_progress} in progress${d.success_pct != null ? ` · ${d.success_pct}%` : ""}`} style={{ display: "block", height: `${h}px`, background: `linear-gradient(to top, ${RED} ${fh}px, ${TEAL} ${fh}px)`, borderRadius: "2px 2px 0 0", opacity: d.expected == null ? 0.55 : 1 }} />; })}
        </div>
        <Table th={th} rows={dates.slice().reverse()} keyOf={(d) => d.business_date} attr={["data-files-date", (d) => d.business_date]}
          cols={[["Business date", (d) => <span style={{ fontFamily: MONO }}>{d.business_date}</span>], ["Files", (d) => n(d.total), { fontFamily: MONO }], ["Expected", (d) => (d.expected == null ? "not a business day" : n(d.expected)), (d) => ({ fontFamily: MONO, color: d.expected == null ? th.sub : th.text })],
            ["Archived", (d) => n(d.archived), { fontFamily: MONO, color: TEAL }], ["Failed", (d) => n(d.failed), (d) => ({ fontFamily: MONO, color: d.failed ? RED : th.sub })], ["In progress", (d) => n(d.in_progress), { fontFamily: MONO }],
            ["Zero-row archives", (d) => n(d.zero_rows), { fontFamily: MONO }], ["Success", (d) => pct(d.success_pct), (d) => ({ fontFamily: MONO, fontWeight: 700, color: d.success_pct == null ? th.sub : d.success_pct < 100 ? RED : TEAL })],
            ["Latency median / max", (d) => (d.latency_median_min == null ? "" : `${d.latency_median_min} / ${d.latency_max_min} min`), { fontFamily: MONO }]]}
          empty="no registry rows in the window" />
      </Section>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Section th={th} title="Why files fail" sub="error codes over the window" count={summary.by_error && summary.by_error.length ? `${summary.by_error.length} codes` : "0"} tone={summary.by_error && summary.by_error.length ? RED : undefined} attr="data-files-errors">
          <Table th={th} rows={summary.by_error} cols={[["Code", (e) => <span style={{ fontFamily: MONO, color: RED }}>{e.code}</span>], ["Failures", (e) => n(e.count), { fontFamily: MONO }], ["Share", (e) => pct(e.pct), { fontFamily: MONO }], ["File types hit", (e) => n(e.files), { fontFamily: MONO }]]} empty="no failure in the window" />
        </Section>
        <Section th={th} title="Recurring failures" sub={`the same file with the same code ${(summary.rules || {}).recurring_min || 3} times or more`} count={(summary.recurring || []).length} tone={(summary.recurring || []).length ? RED : undefined} attr="data-files-recurring">
          <Table th={th} rows={summary.recurring} cols={[["File", (r) => <span style={{ fontFamily: MONO }}>{r.file_name}</span>], ["Code", (r) => <span style={{ fontFamily: MONO, color: RED }}>{r.code}</span>], ["Times", (r) => n(r.count), { fontFamily: MONO }]]} empty="none: no file fails the same way repeatedly" />
        </Section>
      </div>

      <Section th={th} title="Configuration and outcomes disagree" sub="an empty file rejected although FILE_SCHEMA_CONFIG now allows zero rows for it" count={(summary.inconsistencies || []).length} tone={(summary.inconsistencies || []).length ? AMBER : undefined} attr="data-files-inconsistencies">
        <Table th={th} rows={summary.inconsistencies} cols={[["Business date", (x) => <span style={{ fontFamily: MONO }}>{x.business_date}</span>], ["File", (x) => <span style={{ fontFamily: MONO }}>{x.file_name}</span>], ["Code", (x) => <span style={{ fontFamily: MONO, color: RED }}>{x.code}</span>], ["What it means", (x) => x.detail, { color: th.sub }]]} empty="none: every rejection matches the configuration as it stands" />
      </Section>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <Section th={th} title="Retries" sub={`registry rows retried ${(summary.rules || {}).retry_threshold || 3} times or more`} count={(summary.retries || []).length} tone={(summary.retries || []).length ? AMBER : undefined} attr="data-files-retries">
          <Table th={th} rows={summary.retries} cols={[["Business date", (x) => <span style={{ fontFamily: MONO }}>{x.business_date}</span>], ["File", (x) => <span style={{ fontFamily: MONO }}>{x.file_name}</span>], ["Retries", (x) => n(x.retry_count), { fontFamily: MONO, fontWeight: 700 }], ["Ended", (x) => x.status], ["Code", (x) => <span style={{ fontFamily: MONO, color: RED }}>{x.error_code || ""}</span>]]} empty="none above the threshold" />
        </Section>
        <Section th={th} title="Received late" sub={`files received more than ${(summary.rules || {}).lag_days ?? 2} days after their business date`} count={(summary.lagged || []).length} tone={(summary.lagged || []).length ? AMBER : undefined} attr="data-files-lagged">
          <Table th={th} rows={summary.lagged} cols={[["Business date", (x) => <span style={{ fontFamily: MONO }}>{x.business_date}</span>], ["File", (x) => <span style={{ fontFamily: MONO }}>{x.file_name}</span>], ["Received", (x) => <span style={{ fontFamily: MONO }}>{x.received}</span>], ["Days late", (x) => n(x.days_late), { fontFamily: MONO, fontWeight: 700 }], ["Ended", (x) => x.status]]} empty="none: every file was processed within the window" />
        </Section>
      </div>

      <Section th={th} title="Expected against received" sub="configured daily files absent on a business day; weekends and holidays are never expected" count={missingDates.length + emptyDates.length} tone={missingDates.length + emptyDates.length ? AMBER : undefined} attr="data-files-missing">
        <Table th={th} rows={summary.missing} keyOf={(m) => m.business_date} cols={[["Business date", (m) => <span style={{ fontFamily: MONO }}>{m.business_date} · {fmtDay(m.business_date)}</span>], ["Missing", (m) => `${n(m.missing)} of ${n(m.of)}`, { fontFamily: MONO, fontWeight: 700 }], ["Files", (m) => (m.files && m.files.length ? <span style={{ fontFamily: MONO, fontSize: 11 }}>{m.files.join(", ")}</span> : <span style={{ color: th.sub }}>{m.note || ""}</span>)]]} empty="every configured file arrived on every business day of the window" />
      </Section>

      <Section th={th} title="Files" sub="every file type seen in the window, the most failing first" attr="data-files-by-file">
        <Table th={th} rows={summary.by_file} keyOf={(f) => f.file_name} attr={["data-file", (f) => f.file_name]}
          cols={[["File", (f) => <span style={{ fontFamily: MONO }}>{f.file_name}{f.configured ? "" : <span style={{ color: RED }}> · not configured</span>}</span>], ["RAW table", (f) => <span style={{ fontFamily: MONO, color: th.sub }}>{f.target_raw_table || ""}</span>], ["Zero rows allowed", (f) => (f.allow_zero_rows ? "yes" : "no"), (f) => ({ color: f.allow_zero_rows ? th.text : th.sub })],
            ["Files", (f) => n(f.total), { fontFamily: MONO }], ["Archived", (f) => n(f.archived), { fontFamily: MONO, color: TEAL }], ["Failed", (f) => n(f.failed), (f) => ({ fontFamily: MONO, color: f.failed ? RED : th.sub })], ["Zero-row archives", (f) => n(f.zero_rows), { fontFamily: MONO }],
            ["Rows loaded", (f) => n(f.rows_loaded), { fontFamily: MONO }], ["Most common error", (f) => (f.top_error ? <span style={{ fontFamily: MONO, color: RED }}>{f.top_error} ×{f.top_error_count}</span> : ""), {}], ["Last seen", (f) => <span style={{ fontFamily: MONO }}>{f.last_seen}</span>]]}
          empty="no file in the window" />
        {summary.coverage && (summary.coverage.configured_not_seen.length > 0 || summary.coverage.seen_not_configured.length > 0) && (
          <div data-files-coverage style={{ fontSize: 11.5, color: th.sub, marginTop: 8 }}>
            {summary.coverage.configured_not_seen.length > 0 && <div>Configured but never seen in the window: <span style={{ fontFamily: MONO, color: th.text }}>{summary.coverage.configured_not_seen.join(", ")}</span></div>}
            {summary.coverage.seen_not_configured.length > 0 && <div>Seen but not in FILE_SCHEMA_CONFIG: <span style={{ fontFamily: MONO, color: RED }}>{summary.coverage.seen_not_configured.join(", ")}</span></div>}
          </div>)}
      </Section>

      {(summary.recon_mismatch || []).length > 0 && (
        <Section th={th} title="Row counts disagree" sub="archived files whose file, trailer and RAW counts are not all the same" count={summary.recon_mismatch.length} tone={RED} attr="data-files-recon">
          <Table th={th} rows={summary.recon_mismatch} cols={[["Business date", (x) => <span style={{ fontFamily: MONO }}>{x.business_date}</span>], ["File", (x) => <span style={{ fontFamily: MONO }}>{x.file_name}</span>], ["File rows", (x) => n(x.file_rows), { fontFamily: MONO }], ["Trailer", (x) => n(x.trailer_rows), { fontFamily: MONO }], ["RAW", (x) => n(x.raw_rows), { fontFamily: MONO, color: RED }]]} />
        </Section>)}
    </div>);
}
