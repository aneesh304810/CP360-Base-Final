// Slide 1: where we are with CP Integration Hub. Four tracks, each with what is complete and what is still
// being built, read from one place. No host, path, schema owner or credential belongs here.
import React from "react";

const NAVY = "#10193b", TEAL = "#0e8f7e", BLUE = "#1168bd", AMBER = "#b8800f", PURPLE = "#6d3ac0";
const DONE = "#1f8f4e", DONE_BG = "#e6f4ec", PROG = AMBER, PROG_BG = "#fdf3e0";

export const STATUS = {
  asOf: "end of December 2026",
  tracks: [
    { id: "infra", name: "Infrastructure", status: "complete", c: BLUE, items: [
      ["Developer space", "ODH with VS Code and a pre-built image: the database connections, Airflow, dbt and the tools already in it, so a developer builds a pipeline without an infrastructure setup of their own.", "complete"],
      ["Runtime, RD and QC", "The CP Integration Hub runtime on OpenShift: the RD region complete, the QC region complete.", "complete"],
      ["Kubernetes setup", "Pods scale from 0.5 to 4 CPU and 2 GB; Kubernetes executors for serial and parallel tasks, autoscaling and task management; the Airflow and dbt runtime image; auto deployment integrated with GitHub.", "complete"],
    ] },
    { id: "devops", name: "DevOps", status: "complete", c: TEAL, items: [
      ["CI/CD image pipeline", "Builds the Airflow and dbt images, scans them for vulnerabilities and fixes what it finds before they ship.", "complete"],
      ["Guardrails and gates", "Every guardrail and every gate in the pipeline: code, tests, security, image and configuration.", "complete"],
      ["Database as code", "The schema is a Liquibase changelog in the repository: validated, applied and tagged by the same job, then checked against the dbt contracts.", "complete"],
      ["Developer space to OpenShift", "A push from the developer space to GitHub runs all the guardrails, goes to approval and deploys to OpenShift automatically.", "complete"],
    ] },
    { id: "hub", name: "Integration Hub", status: "mixed", c: PURPLE, items: [
      ["File-based inbound", "Over the last 30 days the 44 files SEI sends each day were consumed, transformed and populated to IMDS.", "complete"],
      ["API-based", "The CP API gateway: calls authenticated, checked against the contract and answered.", "complete"],
      ["Outbound files", "Any producer's data leaving the bank by file or API, with a status back.", "progress"],
      ["Events-based, SDC", "One message per change from SDC, in order, as it happens.", "progress"],
    ] },
    { id: "i360", name: "Integration 360", status: "progress", c: AMBER, items: [
      ["Observability, monitoring and error handling", "The Run console reads the registry, Airflow and dbt for every business date; error handling and quarantine records follow.", "progress"],
    ] },
  ],
};

export const STATUS_SLIDE = { key: "status", chapter: "status", kicker: "System integration · CP Integration Hub", title: "Where we are",
  line: "The infrastructure and the delivery pipeline are complete, the inbound file and API channels are live, and the outbound and event channels and Integration 360 are being built. As of the end of December 2026." };

const Pill = ({ s }) => (
  <span data-status={s} style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: .8, padding: "2px 8px", borderRadius: 10, whiteSpace: "nowrap",
    background: s === "complete" ? DONE_BG : PROG_BG, color: s === "complete" ? DONE : PROG, border: `1px solid ${s === "complete" ? DONE : PROG}55` }}>
    {s === "complete" ? "✔ COMPLETED" : "◐ IN PROGRESS"}</span>);

/** The four tracks as one line, each with its share of complete items. */
export function StatusTrack() {
  const n = STATUS.tracks.length, w = 1000 / n;
  return (
    <svg viewBox="0 0 1000 86" width="100%" style={{ display: "block" }} role="img" aria-label="Four tracks: infrastructure, DevOps, the integration hub and Integration 360, each marked complete or in progress">
      <path d={`M${w / 2} 30 H ${1000 - w / 2}`} stroke="#c9d3dd" strokeWidth="3" fill="none" />
      {STATUS.tracks.map((tr, k) => {
        const done = tr.items.filter((i) => i[2] === "complete").length, cx = w * k + w / 2, all = done === tr.items.length;
        const c = all ? DONE : PROG;
        return (
          <g key={tr.id}>
            <circle cx={cx} cy={30} r={15} fill={all ? DONE : "#fff"} stroke={c} strokeWidth="3" />
            {all ? <path d={`M${cx - 6} 30 l4 4 l8 -9`} stroke="#fff" strokeWidth="2.5" fill="none" />
                 : <path d={`M${cx} 18 A 12 12 0 0 1 ${cx} 42 Z`} fill={PROG} opacity="0.9" />}
            <text x={cx} y={62} fontSize="12" fontWeight="800" fill={NAVY} textAnchor="middle" fontFamily="inherit">{tr.name}</text>
            <text x={cx} y={77} fontSize="9.5" fill={c} fontWeight="700" textAnchor="middle" fontFamily="inherit">{all ? "completed" : `${done} of ${tr.items.length} complete`}</text>
          </g>);
      })}
    </svg>);
}

export function StatusDeck({ t }) {
  const border = t.border || "#d9dee3", sub = t.sub || "#4a5560", text = t.text || "#1a1a1a", panel = t.panel || "#fff";
  const all = STATUS.tracks.flatMap((tr) => tr.items), done = all.filter((i) => i[2] === "complete").length;
  return (
    <div data-status-slide="">
      <div style={{ border: `1px solid ${border}`, borderRadius: 12, padding: "8px 12px 4px", background: "#fff", display: "grid", gridTemplateColumns: "1fr auto", gap: 12, alignItems: "center" }}>
        <StatusTrack />
        <div style={{ textAlign: "center", padding: "0 14px", borderLeft: `1px solid ${border}` }}>
          <div data-status-count style={{ fontSize: 30, fontWeight: 800, color: DONE, lineHeight: 1 }}>{done}<span style={{ fontSize: 14, color: sub, fontWeight: 600 }}> / {all.length}</span></div>
          <div style={{ fontSize: 10, color: sub, marginTop: 4 }}>items complete</div>
          <div style={{ fontSize: 10, color: PROG, fontWeight: 700 }}>{all.length - done} in progress</div>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 10, marginTop: 10 }}>
        {STATUS.tracks.map((tr) => (
          <div key={tr.id} data-status-track={tr.id} style={{ border: `1px solid ${border}`, borderTop: `4px solid ${tr.c}`, borderRadius: 10, background: panel, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
              <b style={{ fontSize: 13.5, color: text }}>{tr.name}</b>
              <Pill s={tr.status === "mixed" ? "progress" : tr.status} />
            </div>
            {tr.items.map(([h, b, s]) => (
              <div key={h} data-status-item={h} style={{ borderLeft: `3px solid ${s === "complete" ? DONE : PROG}`, paddingLeft: 8 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 6, alignItems: "baseline" }}>
                  <b style={{ fontSize: 11.5, color: text }}>{h}</b>
                  {tr.status === "mixed" && <Pill s={s} />}
                </div>
                <div style={{ fontSize: 10.5, color: sub, lineHeight: 1.45, marginTop: 2 }}>{b}</div>
              </div>))}
          </div>))}
      </div>
    </div>);
}
