// Slide 2: the OpenShift setup of CP Integration Hub, RD and QC side by side, and how it is built: the Airflow and
// dbt images from BBH Nexus, the Kubernetes configuration from the CI/CD Jenkinsfile and Terraform. No host, path,
// schema owner or credential belongs here.
import React from "react";

const NAVY = "#10193b", TEAL = "#0e8f7e", BLUE = "#1168bd", AMBER = "#b8800f", MUTE = "#5c7c94", PURPLE = "#6d3ac0";

export const INFRA = {
  regions: [["RD", "development runtime"], ["QC", "quality runtime"]],
  callouts: [
    ["Scales with the work", "Each task pod starts at 0.5 CPU and grows to 4 CPU and 2 GB; the executor adds pods for parallel tasks and removes them when the work is done."],
    ["Kubernetes executors", "Serial and parallel task execution, autoscaling and task management from Airflow's Kubernetes executor: one pod per task, no idle workers."],
    ["One runtime image", "Airflow and dbt in one image, its packages installed from BBH Nexus, built and scanned by the CI/CD pipeline, the same image in RD and QC."],
    ["Configuration as code", "Deployments, scaling limits, volumes, secrets and routes come from the Jenkinsfile and Terraform; a change is a pull request, applied to RD, then QC."],
  ],
};

const T = (props) => <text fontFamily="inherit" {...props} />;
const Box = ({ x, y, w, h = 34, t, s, c = TEAL, fill = "#fff", dash }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx="7" fill={fill} stroke={c} strokeWidth="1.5" strokeDasharray={dash ? "5 4" : undefined} />
    <T x={x + w / 2} y={y + (s ? 14 : h / 2 + 4)} fontSize="10" fontWeight="700" fill={fill === NAVY ? "#fff" : NAVY} textAnchor="middle">{t}</T>
    {s && <T x={x + w / 2} y={y + 26} fontSize="7.8" fill={fill === NAVY ? "#a9c1de" : c} textAnchor="middle">{s}</T>}
  </g>);
const A = ({ d, c = TEAL, dash }) => <path d={d} stroke={c} strokeWidth="1.5" fill="none" markerEnd={`url(#if-${c === TEAL ? "t" : c === BLUE ? "b" : c === PURPLE ? "p" : "a"})`} strokeDasharray={dash ? "5 4" : undefined} />;

/** One OpenShift namespace: Airflow, the executor and its scaling task pods, the metadata database, the volumes, Oracle below. */
function Namespace({ x, name, sub }) {
  const w = 350;
  return (
    <g data-infra-region={name}>
      <rect x={x} y={8} width={w} height={292} rx="12" fill={BLUE} opacity="0.06" />
      <rect x={x} y={8} width={w} height={4} rx="2" fill={BLUE} />
      <T x={x + 12} y={28} fontSize="10" fontWeight="800" fill={BLUE} letterSpacing="1">OPENSHIFT · {name}</T>
      <T x={x + w - 12} y={28} fontSize="8.5" fill={MUTE} textAnchor="end">{sub} · namespace</T>
      {/* airflow control plane */}
      <rect x={x + 12} y={40} width={w - 24} height={66} rx="8" fill="#fff" stroke={TEAL} strokeWidth="1" strokeDasharray="4 3" />
      <T x={x + 20} y={54} fontSize="8.5" fontWeight="800" fill={TEAL} letterSpacing=".8">AIRFLOW</T>
      <Box x={x + 20} y={60} w={84} h={36} t="Web server" s="the UI" />
      <Box x={x + 110} y={60} w={84} h={36} t="Scheduler" s="DAGs, timing" />
      <Box x={x + 200} y={60} w={126} h={36} t="Kubernetes executor" s="one pod per task" c={BLUE} />
      {/* task pods */}
      <A d={`M${x + 263} 96 V 118`} c={BLUE} />
      <rect x={x + 180} y={118} width={158} height={70} rx="8" fill="#fff" stroke={BLUE} strokeWidth="1.2" />
      <T x={x + 188} y={132} fontSize="8.5" fontWeight="800" fill={BLUE} letterSpacing=".8">TASK PODS · 1 → N</T>
      {[0, 1].map((k) => <rect key={k} x={x + 188 + k * 46} y={140} width={40} height={40} rx="6" fill={BLUE} opacity={0.9 - k * 0.3} />)}
      {[0, 1].map((k) => <T key={k} x={x + 208 + k * 46} y={164} fontSize="8" fontWeight="700" fill="#fff" textAnchor="middle">task</T>)}
      <T x={x + 330} y={151} fontSize="8" fontWeight="700" fill={NAVY} textAnchor="end">0.5 → 4 CPU</T>
      <T x={x + 330} y={163} fontSize="8" fontWeight="700" fill={NAVY} textAnchor="end">2 GB memory</T>
      <T x={x + 330} y={175} fontSize="7.8" fill={MUTE} textAnchor="end">autoscaled</T>
      {/* metadata db + volumes, each with its own short arrow into the pods */}
      <Box x={x + 20} y={118} w={150} h={36} t="airflow-db" s="Postgres · runs, tasks" c={PURPLE} />
      <Box x={x + 20} y={164} w={150} h={36} t="WebFS landing share" s="volume · the 44 files" c={AMBER} />
      <Box x={x + 20} y={210} w={150} h={36} t="dbt artifacts" s="volume · manifest, results" c={AMBER} />
      <A d={`M${x + 170} 136 H ${x + 180}`} c={PURPLE} dash />
      <A d={`M${x + 170} 182 H ${x + 180}`} c={AMBER} />
      <A d={`M${x + 170} 228 H ${x + 200} V 188`} c={AMBER} dash />
      {/* oracle */}
      <A d={`M${x + 314} 188 V 252`} c={TEAL} />
      <Box x={x + 20} y={252} w={w - 40} h={38} t="Oracle · RAW, Stage 2, IMDS and PBDW" s="the hub's own schemas; read and written by the task pods" c={TEAL} fill={NAVY} />
    </g>);
}

export function InfraPicture() {
  return (
    <svg viewBox="0 0 1000 304" width="100%" style={{ display: "block" }} role="img" aria-label="On the left how the platform is built: the developer space, GitHub, the Jenkins pipeline installing from BBH Nexus and producing the runtime image and the Kubernetes configuration from the Jenkinsfile and Terraform. On the right the RD and QC namespaces on OpenShift, each with Airflow, the Kubernetes executor, task pods that scale, the metadata database, the volumes and Oracle">
      <defs>{[["t", TEAL], ["b", BLUE], ["p", PURPLE], ["a", AMBER]].map(([k, c]) => <marker key={k} id={`if-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill={c} /></marker>)}</defs>
      {/* build column */}
      <rect x={8} y={8} width={262} height={292} rx="12" fill={TEAL} opacity="0.06" />
      <rect x={8} y={8} width={262} height={4} rx="2" fill={TEAL} />
      <T x={20} y={28} fontSize="10" fontWeight="800" fill={TEAL} letterSpacing="1">BUILD AND CONFIGURATION · CI/CD</T>
      <Box x={20} y={40} w={238} h={34} t="Developer space · ODH" s="VS Code · pre-built image · DB, Airflow, dbt" c={PURPLE} />
      <A d="M139 74 V 86" c={PURPLE} />
      <Box x={20} y={86} w={238} h={32} t="GitHub" s="DAGs, dbt models, Jenkinsfile, Terraform" c={PURPLE} />
      <A d="M139 118 V 128" c={PURPLE} />
      <Box x={20} y={128} w={150} h={30} t="Jenkins pipeline" s="build · scan · gates · deploy" c={TEAL} fill={NAVY} />
      <Box x={182} y={122} w={76} h={42} t="BBH Nexus" s="pip install" c={AMBER} dash />
      <A d="M182 143 H 170" c={AMBER} />
      {/* the fork: one pipeline, two outputs */}
      <path d="M95 158 V 164 H 200" stroke={TEAL} strokeWidth="1.5" fill="none" />
      <A d="M75 164 V 170" c={TEAL} />
      <A d="M200 164 V 170" c={TEAL} />
      <Box x={20} y={170} w={110} h={40} t="Kubernetes config" s="Jenkinsfile · Terraform" c={BLUE} />
      <Box x={142} y={170} w={116} h={40} t="Runtime image" s="Airflow + dbt" c={TEAL} />
      {/* each output takes its own corridor into the region */}
      <A d="M258 190 H 290" c={TEAL} />
      <A d="M75 210 V 236 H 290" c={BLUE} />
      <T x={139} y={262} fontSize="7.8" fill={MUTE} textAnchor="middle">config: deployments · scaling · volumes · secrets · routes</T>
      <T x={139} y={274} fontSize="7.8" fill={MUTE} textAnchor="middle">image: every task pod, in RD and QC</T>
      <T x={139} y={286} fontSize="7.8" fill={MUTE} textAnchor="middle">applied to RD, then promoted to QC</T>
      <Namespace x={290} name="RD" sub="development" />
      <Namespace x={648} name="QC" sub="quality" />
      <path d="M465 300 H 823" stroke={BLUE} strokeWidth="1.5" fill="none" strokeDasharray="5 4" markerEnd="url(#if-b)" />
      <rect x={534} y={292} width={220} height={13} rx="3" fill="#fff" />
      <T x={644} y={302} fontSize="7.8" fill={MUTE} textAnchor="middle">same image, same configuration, promoted RD → QC</T>
    </svg>);
}

export const INFRA_SLIDE = { key: "infra", chapter: "status", kicker: "Infrastructure · OpenShift RD and QC", title: "The runtime on OpenShift: two regions, one image, one configuration",
  line: "Airflow with the Kubernetes executor runs each task in its own pod that scales from 0.5 to 4 CPU and 2 GB. The Airflow and dbt image is built from BBH Nexus by the CI/CD pipeline; the Kubernetes configuration comes from the Jenkinsfile and Terraform. RD and QC are the same build." };

export function InfraDeck({ t }) {
  const border = t.border || "#d9dee3", sub = t.sub || "#4a5560", text = t.text || "#1a1a1a", panel = t.panel || "#fff";
  return (
    <div data-infra-slide="">
      <div style={{ border: `1px solid ${border}`, borderRadius: 12, padding: 8, background: "#fff" }}><InfraPicture /></div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 10, marginTop: 10 }}>
        {INFRA.callouts.map(([h, b]) => (
          <div key={h} data-infra-callout={h} style={{ border: `1px solid ${border}`, borderTop: `4px solid ${BLUE}`, borderRadius: 8, padding: "10px 12px", background: panel }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: BLUE }}>{h}</div>
            <div style={{ fontSize: 11, color: sub, marginTop: 3, lineHeight: 1.45 }}>{b}</div>
          </div>))}
      </div>
      <div style={{ fontSize: 10.5, color: text, marginTop: 8 }}>Both regions run today. A developer never touches this: the developer space has the connections, and the pipeline does the rest.</div>
    </div>);
}
