// Appendix slide: the CP DevSecOps shared pipeline. Left, the recommended
// approach (every repo integrates with the BBH DevSecOps pipeline directly);
// right, the approach taken (one webhook per repo into CP DevSecOps, which
// detects the stack, runs versioned policy packs and calls the BBH pipeline).
// No tool, host, credential or ticket from the DevSecOps guide appears here.
import React from "react";

const NAVY = "#10193b", TEAL = "#0e8f7e", RED = "#c0392b", MUTE = "#5c7c94", LINE = "#9fb0c3";
const CHIP = "#fbe6e4", CHIP_FG = "#6b1d16", BOX = "#eef2f7";

export const DEVSECOPS = {
  recommended: ["Recommended: each repo integrates directly", "what 200 repos would each have to carry"],
  ours: ["Our approach: CP DevSecOps shared pipeline", "one webhook per repo; the BBH DevSecOps pipeline is unchanged"],
  carry: ["pipeline yaml", "scanner versions", "guardrail config", "shared libraries"],
  stacks: [["Application 1", ".NET"], ["Application 2", "Python"], ["Application 3", "Java"], ["Application 4", "scripts"]],
  stages: [
    ["Intake", ["verify signature", "registered repo?", "check out commit"]],
    ["Stack detection", [".csproj → .NET", "pyproject → Python", "pom / gradle → Java", "Dockerfile → container", "else → scripts"]],
    ["Policy packs", ["Guardrails 1 · v", "code quality · schema · transformation", "Guardrails 2 · v", "SAST · secrets · container · IaC", "Performance · v", "load and latency gates"]],
    ["Adapters", ["call each BBH stage", "in the shape it expects", "BBH changes a scanner:", "one adapter changes"]],
    ["Evidence", ["PR status checks", "report per repo", "and commit", "exception register", "owner · expiry"]],
  ],
  pros: [["One change, every repo", "A scanner, library or policy change is one pull request, rolled out to a canary set first, then to everyone, with a one-step rollback."],
    ["An hour to onboard", "A webhook and a ten-line manifest for the runtime version and the test command. No pipeline code in the repo."],
    ["Consistent evidence", "Results per repository and commit, in one shape across stacks; exceptions in one register with an owner and an expiry."],
    ["Observable", "Every repo, every build, which gate failed and why, read by DevOps 360 and Cyber Security 360."]],
  cons: [["One bad change reaches everyone", "Policy packs are versioned and staged; a repo can pin a version for a release."],
    ["It needs an owner", "The platform team owns CP DevSecOps as a product: one team's job instead of two hundred teams' side job."],
    ["A single point in the path", "Same platform and resilience as the pipeline it calls; a repo can be pointed at BBH DevSecOps directly if ever needed."],
    ["Needs BBH DevSecOps to agree", "CP DevSecOps must be a sanctioned caller, with the repository identity preserved in the results."]],
};

const T = (props) => <text fontFamily="inherit" {...props} />;

export function DirectPicture() {
  return (
    <svg viewBox="0 0 640 420" width="100%" style={{ display: "block" }} role="img" aria-label="Five application repos each carrying their own pipeline configuration, each wired separately to the BBH DevSecOps pipeline">
      <defs><marker id="dv-r" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill={RED} /></marker></defs>
      {[0, 1, 2, 3, 4].map((i) => { const x = 20 + i * 120; return (
        <g key={i}>
          <rect x={x} y={20} width={110} height={150} rx="8" fill={BOX} stroke={LINE} />
          <T x={x + 55} y={42} fontSize="12" fontWeight="600" fill={NAVY} textAnchor="middle">Application {i + 1}</T>
          {DEVSECOPS.carry.map((c, j) => <g key={c}><rect x={x + 10} y={54 + j * 24} width={90} height={20} rx="4" fill={CHIP} /><T x={x + 16} y={68 + j * 24} fontSize="9.5" fill={CHIP_FG}>{c}</T></g>)}
        </g>); })}
      <T x={320} y={196} fontSize="12" fontWeight="700" fill={RED} textAnchor="middle">… × 200 repositories, each its own copy</T>
      <g stroke={RED} strokeWidth="1.6" fill="none" markerEnd="url(#dv-r)">
        <path d="M75 170 C 75 240, 200 250, 230 290" /><path d="M195 170 C 195 230, 260 250, 280 290" /><path d="M315 170 V 290" /><path d="M435 170 C 435 230, 370 250, 350 290" /><path d="M555 170 C 555 240, 430 250, 400 290" />
      </g>
      <rect x={120} y={294} width={400} height={64} rx="10" fill={NAVY} />
      <T x={320} y={322} fontSize="14" fontWeight="700" fill="#fff" textAnchor="middle">BBH DevSecOps pipeline</T>
      <T x={320} y={342} fontSize="11" fill="#a9c1de" textAnchor="middle">code quality · schema · transformation · performance · SAST · gates</T>
      <T x={20} y={390} fontSize="11.5" fontWeight="700" fill={NAVY}>A change means 200 pull requests, 200 reviews, 200 chances to drift.</T>
      <T x={20} y={408} fontSize="11.5" fill={MUTE}>Onboarding a repo: days of setup per stack, repeated by every team.</T>
    </svg>);
}

export function SharedPicture() {
  const stageX = [40, 188, 336, 498, 646], stageW = [136, 136, 150, 136, 116];
  return (
    <svg viewBox="0 0 800 420" width="100%" style={{ display: "block" }} role="img" aria-label="Application repos each send one webhook to the CP DevSecOps shared pipeline, which detects the stack, runs versioned policy packs, calls the BBH DevSecOps pipeline and posts evidence back to the repo">
      <defs>
        <marker id="dv-g" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill={TEAL} /></marker>
        <marker id="dv-m" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill={MUTE} /></marker>
      </defs>
      {DEVSECOPS.stacks.map(([n, st], i) => { const x = 20 + i * 150; return (
        <g key={n}><rect x={x} y={14} width={130} height={48} rx="8" fill={BOX} stroke={LINE} /><T x={x + 65} y={34} fontSize="12" fontWeight="600" fill={NAVY} textAnchor="middle">{n}</T><T x={x + 65} y={51} fontSize="10" fill={MUTE} textAnchor="middle">{st}</T>
          <path d={`M${x + 65} 62 V 96`} stroke={TEAL} strokeWidth="1.6" fill="none" markerEnd="url(#dv-g)" /></g>); })}
      <rect x={620} y={14} width={160} height={48} rx="8" fill={BOX} stroke={LINE} strokeDasharray="5 4" /><T x={700} y={34} fontSize="12" fontWeight="600" fill={NAVY} textAnchor="middle">… 200 repos</T><T x={700} y={51} fontSize="10" fill={MUTE} textAnchor="middle">any stack</T>
      <path d="M700 62 V 96" stroke={TEAL} strokeWidth="1.6" fill="none" markerEnd="url(#dv-g)" />
      <T x={400} y={86} fontSize="10.5" fontWeight="700" fill={TEAL} textAnchor="middle" stroke="#fff" strokeWidth="4" style={{ paintOrder: "stroke" }}>one webhook + optional cp-pipeline.yml (runtime version, test command)</T>
      <rect x={20} y={100} width={760} height={210} rx="12" fill={TEAL} />
      <T x={40} y={126} fontSize="15" fontWeight="800" fill="#fff">CP DevSecOps shared pipeline</T>
      <T x={776} y={126} fontSize="11" fill="#d6f2ec" textAnchor="end">owned by the platform team · one repository · versioned</T>
      {DEVSECOPS.stages.map(([h, lines], i) => (
        <g key={h}>
          <rect x={stageX[i]} y={144} width={stageW[i]} height={140} rx="8" fill="#ffffff22" stroke="#ffffff66" />
          <T x={stageX[i] + stageW[i] / 2} y={166} fontSize="11.5" fontWeight="700" fill="#fff" textAnchor="middle">{h}</T>
          {lines.map((l, j) => <T key={l} x={stageX[i] + stageW[i] / 2} y={186 + j * 14 + (i === 2 && j >= 2 ? 6 : 0) + (i === 2 && j >= 4 ? 6 : 0)} fontSize="10" fill="#d6f2ec" textAnchor="middle">{l}</T>)}
        </g>))}
      <T x={400} y={302} fontSize="10.5" fill="#d6f2ec" textAnchor="middle">registry: repo · stack · pack version · last run · result → read by DevOps 360 and Cyber Security 360</T>
      <path d="M400 310 V 338" stroke={MUTE} strokeWidth="1.8" fill="none" markerEnd="url(#dv-m)" />
      <rect x={200} y={342} width={400} height={56} rx="10" fill={NAVY} />
      <T x={400} y={366} fontSize="13.5" fontWeight="700" fill="#fff" textAnchor="middle">BBH DevSecOps pipeline, unchanged</T>
      <T x={400} y={385} fontSize="10.5" fill="#a9c1de" textAnchor="middle">same scanners, same gates, same evidence, run by one sanctioned caller</T>
      <T x={20} y={416} fontSize="11.5" fontWeight="700" fill={NAVY}>A change: one pull request, a canary set first, then everyone.</T>
      <T x={500} y={416} fontSize="11.5" fill={MUTE}>Onboarding a repo: about an hour.</T>
    </svg>);
}

export const DEVSECOPS_SLIDE = { key: "devsecops", chapter: "appendix", kicker: "DevSecOps 360", title: "CP DevSecOps shared pipeline: one webhook, not 200 integrations", line: "The recommendation was for every application repository to integrate with the BBH DevSecOps pipeline directly. We put one shared pipeline in between instead: the same scanners, gates and evidence, one integration point instead of two hundred." };
