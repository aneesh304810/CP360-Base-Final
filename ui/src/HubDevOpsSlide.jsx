// Slide 3: DevOps, from the developer space to OpenShift. How a developer builds a pipeline, pushes it to GitHub,
// what the guardrails and gates check, and how an approved change deploys itself; then the CP DevSecOps shared
// pipeline that runs those gates for every repository. No tool version, host or credential belongs here.
import React from "react";
import { SharedPicture, DirectPicture, DEVSECOPS } from "./HubDevSecOpsSlide.jsx";
import { GATE_FLOW, FLOW_TRACKS } from "./devopsData.js";
import { GateFlowFig } from "./DevOpsOverview.jsx";

const NAVY = "#10193b", TEAL = "#0e8f7e", BLUE = "#1168bd", AMBER = "#b8800f", MUTE = "#5c7c94", PURPLE = "#6d3ac0", RED = "#c0392b";

/** The five gates as the Guardrails job runs them today, read from DevOps 360's own gate flow. */
/** Gate 5 is the CP DevSecOps gate: the shared pipeline's security scan, called from the job like any other gate. */
export const GATE_OWNER = { 5: "CP DevSecOps" };
export const GATES = GATE_FLOW.gates.map((g) => [`Gate ${g.n} · ${g.name}${GATE_OWNER[g.n] ? ` · ${GATE_OWNER[g.n]}` : ""}`, g.domain, g.checks, g.status, GATE_OWNER[g.n] || ""]);
export const BEFORE_GATES = GATE_FLOW.before.map((b) => b[0]);
/** Database as code: the Liquibase track, the schema changelog in the repository, applied by the job before Gate 2 checks it. */
export const DB_AS_CODE = FLOW_TRACKS.find((x) => x.key === "schema");
export const AFTER_GATES = GATE_FLOW.after.map((a) => a[0]);

const T = (props) => <text fontFamily="inherit" {...props} />;
const Box = ({ x, y, w, h = 36, t, s, c = TEAL, fill = "#fff", dash }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx="7" fill={fill} stroke={c} strokeWidth="1.5" strokeDasharray={dash ? "5 4" : undefined} />
    <T x={x + w / 2} y={y + (s ? 15 : h / 2 + 4)} fontSize="10.5" fontWeight="700" fill={fill === NAVY ? "#fff" : NAVY} textAnchor="middle">{t}</T>
    {s && <T x={x + w / 2} y={y + 27} fontSize="8" fill={fill === NAVY ? "#a9c1de" : c} textAnchor="middle">{s}</T>}
  </g>);
const A = ({ d, c = TEAL, dash }) => <path d={d} stroke={c} strokeWidth="1.5" fill="none" markerEnd={`url(#dv-${c === TEAL ? "t" : c === BLUE ? "b" : c === PURPLE ? "p" : c === RED ? "r" : "a"})`} strokeDasharray={dash ? "5 4" : undefined} />;

/** Left to right: the developer space, GitHub, the Guardrails job (four stages, five gates in order, three stages after), approval, OpenShift RD then QC. */
export function DevOpsPicture() {
  const gates = GATE_FLOW.gates, before = GATE_FLOW.before, after = GATE_FLOW.after;
  const gx = 302, gw = 400, gateW = (gw - 24 - 4 * 6) / 5, beforeW = (gw - 24 - 3 * 6) / 4, afterW = (gw - 24 - 2 * 6) / 3;
  return (
    <svg viewBox="0 0 1000 246" width="100%" style={{ display: "block" }} role="img" aria-label="A developer builds in the developer space, pushes to GitHub, the webhook starts the Guardrails job: four stages, then five gates in order, code quality, schema validation, transformation quality, performance benchmark and security scan, then aggregate, archive and distribute; a reviewed pull request is approved, and the merge deploys itself to OpenShift RD and then QC">
      <defs>{[["t", TEAL], ["b", BLUE], ["p", PURPLE], ["a", AMBER], ["r", RED]].map(([k, c]) => <marker key={k} id={`dv-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill={c} /></marker>)}</defs>
      <Box x={10} y={60} w={130} h={46} t="Developer space" s="ODH · VS Code · pre-built image" c={PURPLE} />
      <T x={75} y={122} fontSize="7.8" fill={MUTE} textAnchor="middle">builds the DAG and the models</T>
      <A d="M140 83 H 166" c={PURPLE} />
      <T x={153} y={76} fontSize="7.5" fill={PURPLE} textAnchor="middle">push</T>
      <Box x={166} y={60} w={110} h={46} t="GitHub" s="pull request" c={PURPLE} />
      <A d="M276 83 H 302" c={PURPLE} />
      <T x={289} y={76} fontSize="7.5" fill={PURPLE} textAnchor="middle">webhook</T>
      {/* the guardrails job */}
      <rect x={gx} y={14} width={gw} height={226} rx="10" fill={TEAL} opacity="0.07" />
      <rect x={gx} y={14} width={gw} height={4} rx="2" fill={TEAL} />
      <T x={gx + 12} y={32} fontSize="9" fontWeight="800" fill={TEAL} letterSpacing="1">THE GUARDRAILS JOB · EVERY PULL REQUEST · GATES IN ORDER</T>
      <T x={gx + 12} y={50} fontSize="7.5" fontWeight="800" fill={MUTE} letterSpacing=".6">BEFORE THE GATES</T>
      {before.map(([name], k) => <g key={name}><rect x={gx + 12 + k * (beforeW + 6)} y={55} width={beforeW} height={22} rx="5" fill="#fff" stroke={MUTE} strokeWidth="1" /><T x={gx + 12 + k * (beforeW + 6) + beforeW / 2} y={69} fontSize="7.8" fontWeight="700" fill={NAVY} textAnchor="middle">{name}</T></g>)}
      <rect x={gx + 12} y={82} width={gw - 24} height={16} rx="4" fill="#fff" stroke={PURPLE} strokeWidth="1" />
      <T x={gx + 20} y={93} fontSize="7.3" fontWeight="800" fill={PURPLE}>DATABASE AS CODE · Liquibase</T>
      <T x={gx + gw - 20} y={93} fontSize="7.2" fill={NAVY} textAnchor="end">changelog in the repo → validate · update · tag → Gate 2 checks it</T>
      <T x={gx + 12} y={109} fontSize="7.5" fontWeight="800" fill={BLUE} letterSpacing=".6">THE FIVE GATES · EACH WRITES ITS REPORT · ONE RED GATE FAILS THE BUILD</T>
      {gates.map((g, k) => { const x = gx + 12 + k * (gateW + 6), c = g.status === "built" ? "#1f8f4e" : AMBER; return (
        <g key={g.n}>
          <rect x={x} y={114} width={gateW} height={68} rx="6" fill={g.status === "built" ? "#e6f4ec" : "#fdf3e0"} stroke={c} strokeWidth="1.4" />
          <T x={x + gateW / 2} y={128} fontSize="8.5" fontWeight="800" fill={NAVY} textAnchor="middle">Gate {g.n}</T>
          {(GATE_OWNER[g.n] ? [GATE_OWNER[g.n], ...g.name.split(" ")] : g.name.split(" ")).map((wd, i) => <T key={wd} x={x + gateW / 2} y={139 + i * 9} fontSize="7.5" fontWeight={i === 0 && GATE_OWNER[g.n] ? "800" : "700"} fill={i === 0 && GATE_OWNER[g.n] ? TEAL : NAVY} textAnchor="middle">{wd}</T>)}
          <T x={x + gateW / 2} y={168} fontSize="7" fill={c} textAnchor="middle">{g.checks.length} checks</T>
          <T x={x + gateW / 2} y={178} fontSize="6.8" fontWeight="800" fill={c} textAnchor="middle" letterSpacing=".4">{g.status.toUpperCase()}</T>
          {k < gates.length - 1 && <path d={`M${x + gateW} 140 H ${x + gateW + 6}`} stroke={BLUE} strokeWidth="1.2" fill="none" />}
        </g>); })}
      <T x={gx + 12} y={196} fontSize="7.5" fontWeight="800" fill={MUTE} letterSpacing=".6">AFTER THE GATES</T>
      {after.map(([name], k) => <g key={name}><rect x={gx + 12 + k * (afterW + 6)} y={200} width={afterW} height={20} rx="5" fill="#fff" stroke={MUTE} strokeWidth="1" /><T x={gx + 12 + k * (afterW + 6) + afterW / 2} y={213} fontSize="7.8" fontWeight="700" fill={NAVY} textAnchor="middle">{name}</T></g>)}
      <T x={gx + gw / 2} y={233} fontSize="7.5" fill={MUTE} textAnchor="middle">fail if any gate failed · pass if at least one passed · fast-fail stops at the first red gate</T>
      <A d="M702 83 H 728" c={TEAL} />
      <Box x={728} y={60} w={100} h={46} t="Approval" s="review · all gates green" c={AMBER} />
      <A d="M828 83 H 854" c={AMBER} />
      <T x={841} y={76} fontSize="7.5" fill={AMBER} textAnchor="middle">merge</T>
      <Box x={854} y={44} w={136} h={38} t="OpenShift · RD" s="auto deploy on merge" c={BLUE} fill={NAVY} />
      <A d="M922 82 V 104" c={BLUE} />
      <T x={960} y={97} fontSize="7.5" fill={BLUE}>promote · tag</T>
      <Box x={854} y={104} w={136} h={38} t="OpenShift · QC" s="same pipeline, same image" c={BLUE} fill={NAVY} />
      <A d="M922 142 V 164" c={MUTE} dash />
      <Box x={854} y={164} w={136} h={36} t="DevOps 360 · Cyber 360" s="read every build and gate" c={MUTE} dash />
    </svg>);
}

export const DEVOPS_SLIDE = { key: "devops", chapter: "status", kicker: "DevOps · from the developer space to OpenShift", title: "DevOps: build, guard, approve, deploy",
  line: "A developer builds in the developer space and pushes to GitHub. One webhook runs the Guardrails job: the schema applied as code, then five gates in order, each writing its report, the fifth being CP DevSecOps; a reviewed pull request with every gate green merges and deploys itself to OpenShift RD, then QC." };

export function DevOpsDeck({ t }) {
  const border = t.border || "#d9dee3", sub = t.sub || "#4a5560", text = t.text || "#1a1a1a", panel = t.panel || "#fff";
  const tf = { ...t, textMuted: t.textMuted || sub, success: t.success || "#1f8f4e", danger: t.danger || RED, warning: t.warning || AMBER, radius: t.radius || { md: 10 } };
  return (
    <div data-devops-slide="">
      <div style={{ border: `1px solid ${border}`, borderRadius: 12, padding: 8, background: "#fff" }}><DevOpsPicture /></div>
      <div style={{ marginTop: 10, fontSize: 10.5, fontWeight: 800, letterSpacing: 1, color: TEAL }}>WHAT A GATE IS · THE GUARDRAILS JOB, OPENED UP: EVERY GATE, EVERY CHECK, IN THE ORDER THEY RUN</div>
      <div style={{ fontSize: 11, color: sub, margin: "4px 0 6px", lineHeight: 1.45 }}>A gate is one question the build must answer before the next one is asked. Four stages prepare the workspace; five gates run in order, each reads the source, runs its checks and writes a report; three stages after collect the reports, archive them and send them where DevOps 360 and the reviewers read them. One red gate and the pull request does not merge. Gate 5 is CP DevSecOps: the shared pipeline's security scan, called from the job like any other gate.</div>
      <GateFlowFig t={tf} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0,1fr))", gap: 8, marginTop: 6 }}>
        {GATES.map(([name, domain, checks, status, owner]) => (
          <div key={name} data-gate={name} style={{ border: `1px solid ${border}`, borderTop: `3px solid ${status === "built" ? "#1f8f4e" : AMBER}`, borderRadius: 8, padding: "7px 9px", background: panel }}>
            <b style={{ fontSize: 11, color: text }}>{name}</b>
            {owner && <div style={{ fontSize: 9.5, color: TEAL, fontWeight: 700, marginTop: 1 }}>run by the {owner} shared pipeline: the security scan every repository gets, one webhook, no pipeline code in the repo</div>}
            <div style={{ fontSize: 9.5, color: status === "built" ? "#1f8f4e" : AMBER, fontWeight: 700, marginTop: 1 }}>{domain} · {status === "built" ? "built" : "partial"}</div>
            <ul style={{ margin: "4px 0 0", paddingLeft: 14, fontSize: 10, color: sub, lineHeight: 1.4 }}>{checks.map((c) => <li key={c}>{c}</li>)}</ul>
          </div>))}
      </div>
      <div data-db-as-code style={{ marginTop: 10, border: `1px solid ${border}`, borderTop: `4px solid ${PURPLE}`, borderRadius: 10, padding: "9px 12px", background: panel }}>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}><b style={{ fontSize: 12.5, color: text }}>Database as code · Liquibase</b><span style={{ fontSize: 10.5, color: sub }}>the schema travels with the code: a changelog in the repository, checked and applied by the same job, tagged per environment, then Gate 2 checks the dbt contracts against what Oracle now holds</span></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 8, marginTop: 6 }}>
          {[["Lives", DB_AS_CODE.lives], ["Checked on every pull request", DB_AS_CODE.checked], ["Moves", DB_AS_CODE.moves], ["Owns", DB_AS_CODE.owns]].map(([h, b]) => (
            <div key={h} style={{ borderLeft: `3px solid ${PURPLE}`, paddingLeft: 8 }}><b style={{ fontSize: 10.5, color: text }}>{h}</b><div style={{ fontSize: 10, color: sub, lineHeight: 1.4, marginTop: 2 }}>{b}</div></div>))}
        </div>
      </div>
      <div data-devsecops-compare style={{ marginTop: 12 }}>
        <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 1, color: TEAL }}>CP DEVSECOPS · ONE WEBHOOK, NOT 200 INTEGRATIONS</div>
        <div style={{ fontSize: 11, color: sub, margin: "4px 0 8px", lineHeight: 1.45 }}>The recommendation was for every application repository to integrate with the BBH DevSecOps pipeline directly. We put one shared pipeline in between instead: the same scanners, gates and evidence, one integration point instead of two hundred. Gate 5 above is that pipeline, called from the job.</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1.25fr", gap: 14 }}>
          <div style={{ border: `1px solid ${border}`, borderTop: `5px solid ${RED}`, borderRadius: 12, padding: "10px 12px", background: "#fff" }}>
            <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}><b style={{ fontSize: 13, color: text }}>{DEVSECOPS.recommended[0]}</b><span style={{ fontSize: 11, color: sub }}>{DEVSECOPS.recommended[1]}</span></div>
            <DirectPicture />
          </div>
          <div style={{ border: `1px solid ${border}`, borderTop: `5px solid ${TEAL}`, borderRadius: 12, padding: "10px 12px", background: "#fff" }}>
            <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}><b style={{ fontSize: 13, color: text }}>{DEVSECOPS.ours[0]}</b><span style={{ fontSize: 11, color: sub }}>{DEVSECOPS.ours[1]}</span></div>
            <SharedPicture />
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginTop: 12 }}>
          {[["WHY WE TOOK IT", DEVSECOPS.pros, false], ["WHAT IT COSTS, AND HOW WE HANDLE IT", DEVSECOPS.cons, true]].map(([h, rows, bad]) => (
            <div key={h}>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: .8, color: bad ? "#8e1b2b" : TEAL, marginBottom: 6 }}>{h}</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 10 }}>
                {rows.map(([hh, b]) => (
                  <div key={hh} style={{ border: `1px solid ${border}`, borderTop: `4px solid ${bad ? RED : TEAL}`, borderRadius: 8, padding: "10px 12px", background: panel }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: bad ? "#8e1b2b" : TEAL }}>{bad ? "✖" : "✔"} {hh}</div>
                    <div style={{ fontSize: 11, color: sub, marginTop: 3, lineHeight: 1.45 }}>{b}</div>
                  </div>))}
              </div>
            </div>))}
        </div>
      </div>
    </div>);
}
