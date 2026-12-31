// Slide 3: DevOps, from the developer space to OpenShift. How a developer builds a pipeline, pushes it to GitHub,
// what the guardrails and gates check, and how an approved change deploys itself; then the CP DevSecOps shared
// pipeline that runs those gates for every repository. No tool version, host or credential belongs here.
import React from "react";
import { SharedPicture, DEVSECOPS } from "./HubDevSecOpsSlide.jsx";

const NAVY = "#10193b", TEAL = "#0e8f7e", BLUE = "#1168bd", AMBER = "#b8800f", MUTE = "#5c7c94", PURPLE = "#6d3ac0", RED = "#c0392b";

export const GATES = [
  ["Code style and lint", "Formatting and lint on every DAG and model; a warning is a failure.", "build"],
  ["Unit tests", "The loader's and the DAGs' tests, run on every push.", "build"],
  ["dbt compile and parse", "Every model compiles against the target; a broken reference stops here.", "build"],
  ["dbt coverage test", "Every model carries a test; a model without one fails the gate.", "build"],
  ["SAST", "Static analysis of the code for known weakness patterns.", "security"],
  ["Secrets scan", "No password, token or key in the repository, ever.", "security"],
  ["SCA and licence", "Every dependency against the vulnerability feed and the licence policy.", "security"],
  ["Image build and scan", "The runtime image is built, scanned for vulnerabilities and fixed before it ships.", "security"],
  ["SBOM and signing", "A bill of materials for the image, and the image signed.", "security"],
  ["Infrastructure as code", "The Jenkinsfile and Terraform checked before they change a cluster.", "security"],
  ["Approval", "A reviewed pull request with every gate green; nothing else merges.", "deploy"],
  ["Auto deploy", "The merge deploys to RD; promotion to QC is the same pipeline with a tag.", "deploy"],
];

const T = (props) => <text fontFamily="inherit" {...props} />;
const Box = ({ x, y, w, h = 36, t, s, c = TEAL, fill = "#fff", dash }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx="7" fill={fill} stroke={c} strokeWidth="1.5" strokeDasharray={dash ? "5 4" : undefined} />
    <T x={x + w / 2} y={y + (s ? 15 : h / 2 + 4)} fontSize="10.5" fontWeight="700" fill={fill === NAVY ? "#fff" : NAVY} textAnchor="middle">{t}</T>
    {s && <T x={x + w / 2} y={y + 27} fontSize="8" fill={fill === NAVY ? "#a9c1de" : c} textAnchor="middle">{s}</T>}
  </g>);
const A = ({ d, c = TEAL, dash }) => <path d={d} stroke={c} strokeWidth="1.5" fill="none" markerEnd={`url(#dv-${c === TEAL ? "t" : c === BLUE ? "b" : c === PURPLE ? "p" : c === RED ? "r" : "a"})`} strokeDasharray={dash ? "5 4" : undefined} />;

/** Left to right: the developer space, GitHub, the shared pipeline with its gates, approval, OpenShift RD then QC. */
export function DevOpsPicture() {
  const build = GATES.filter((g) => g[2] === "build"), sec = GATES.filter((g) => g[2] === "security");
  return (
    <svg viewBox="0 0 1000 232" width="100%" style={{ display: "block" }} role="img" aria-label="A developer builds in the developer space, pushes to GitHub, the webhook starts the CP DevSecOps shared pipeline whose build and security gates must all pass, a reviewed pull request is approved, and the merge deploys itself to OpenShift RD and then QC">
      <defs>{[["t", TEAL], ["b", BLUE], ["p", PURPLE], ["a", AMBER], ["r", RED]].map(([k, c]) => <marker key={k} id={`dv-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill={c} /></marker>)}</defs>
      <Box x={10} y={60} w={130} h={46} t="Developer space" s="ODH · VS Code · pre-built image" c={PURPLE} />
      <T x={75} y={122} fontSize="7.8" fill={MUTE} textAnchor="middle">builds the DAG and the models</T>
      <A d="M140 83 H 166" c={PURPLE} />
      <T x={153} y={76} fontSize="7.5" fill={PURPLE} textAnchor="middle">push</T>
      <Box x={166} y={60} w={110} h={46} t="GitHub" s="pull request" c={PURPLE} />
      <A d="M276 83 H 302" c={PURPLE} />
      <T x={289} y={76} fontSize="7.5" fill={PURPLE} textAnchor="middle">webhook</T>
      {/* the shared pipeline */}
      <rect x={302} y={14} width={400} height={192} rx="10" fill={TEAL} opacity="0.07" />
      <rect x={302} y={14} width={400} height={4} rx="2" fill={TEAL} />
      <T x={314} y={32} fontSize="9" fontWeight="800" fill={TEAL} letterSpacing="1">CP DEVSECOPS SHARED PIPELINE · THE GATES</T>
      <T x={314} y={52} fontSize="8" fontWeight="800" fill={BLUE} letterSpacing=".6">BUILD AND TEST</T>
      {build.map(([g], k) => <g key={g}><rect x={314 + k * 96} y={58} width={88} height={30} rx="6" fill="#fff" stroke={BLUE} strokeWidth="1.2" /><T x={358 + k * 96} y={77} fontSize="8.2" fontWeight="700" fill={NAVY} textAnchor="middle">{g}</T></g>)}
      <T x={314} y={110} fontSize="8" fontWeight="800" fill={RED} letterSpacing=".6">SECURITY</T>
      {sec.map(([g], k) => <g key={g}><rect x={314 + (k % 3) * 128} y={116 + Math.floor(k / 3) * 40} width={120} height={30} rx="6" fill="#fff" stroke={RED} strokeWidth="1.2" /><T x={374 + (k % 3) * 128} y={135 + Math.floor(k / 3) * 40} fontSize="8.2" fontWeight="700" fill={NAVY} textAnchor="middle">{g}</T></g>)}
      <T x={502} y={200} fontSize="7.8" fill={MUTE} textAnchor="middle">every gate reports to the pull request; one red gate and it does not merge</T>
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
  line: "A developer builds in the developer space and pushes to GitHub. One webhook runs every guardrail and gate in the CP DevSecOps shared pipeline; a reviewed pull request with all gates green merges and deploys itself to OpenShift RD, then QC." };

export function DevOpsDeck({ t }) {
  const border = t.border || "#d9dee3", sub = t.sub || "#4a5560", text = t.text || "#1a1a1a", panel = t.panel || "#fff";
  const colour = { build: BLUE, security: RED, deploy: AMBER };
  return (
    <div data-devops-slide="">
      <div style={{ border: `1px solid ${border}`, borderRadius: 12, padding: 8, background: "#fff" }}><DevOpsPicture /></div>
      <div style={{ marginTop: 10, fontSize: 10.5, fontWeight: 800, letterSpacing: 1, color: TEAL }}>GUARDRAILS AND GATES · EVERY ONE MUST PASS</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(6, minmax(0,1fr))", gap: 8, marginTop: 6 }}>
        {GATES.map(([name, what, kind]) => (
          <div key={name} data-gate={name} style={{ border: `1px solid ${border}`, borderTop: `3px solid ${colour[kind]}`, borderRadius: 8, padding: "7px 9px", background: panel }}>
            <b style={{ fontSize: 11, color: text }}>{name}</b>
            <div style={{ fontSize: 10, color: sub, lineHeight: 1.4, marginTop: 2 }}>{what}</div>
          </div>))}
      </div>
      <div style={{ marginTop: 12, border: `1px solid ${border}`, borderTop: `5px solid ${TEAL}`, borderRadius: 12, padding: "10px 12px", background: "#fff" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap", marginBottom: 6 }}><b style={{ fontSize: 13, color: text }}>{DEVSECOPS.ours[0]}</b><span style={{ fontSize: 11, color: sub }}>{DEVSECOPS.ours[1]} · the full comparison with the recommended approach is in the appendix</span></div>
        <SharedPicture />
      </div>
    </div>);
}
