// CP Integration Hub, business view: two tabs. "What it is" says the purpose,
// what it does and the problem it solves in diagrams and nothing else; "Error
// handling" plays each error scenario as an animated walk. Integration 360 -
// Run carries the pipeline list and, for an open pipeline, what went wrong,
// where and why. Nothing on either is a host, a schema owner, a link or a
// credential.
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import fs from "node:fs";
import path from "node:path";
import HubBusiness, { HubViewToggle, PipelineCatalog } from "../src/HubBusiness.jsx";
import HubDesign from "../src/HubDesign.jsx";
import HubErrorPlay from "../src/HubErrorPlay.jsx";
import HubSlides, { SLIDES, CHAPTERS, PLAIN, DOORS, BENEFITS, WITHOUT_HUB, WITH_HUB, STORY } from "../src/HubSlides.jsx";
import { DEVSECOPS, DEVSECOPS_SLIDE } from "../src/HubDevSecOpsSlide.jsx";
import { RUN_KINDS, BACKFILL_CASES } from "../src/HubRunsSlide.jsx";
import { BACKFILL } from "../src/HubBackfillSlide.jsx";
import HubQuarantine, { CLASSES, RULE, DECIDE, DAY, DAY_COLUMNS, EXCEPTION_FLOW, EXCEPTIONS, EXCEPTION_COLUMNS, EXCEPTION_NEEDS, CORRECTION_KINDS, CORRECTION_LAYERS, CORRECTION_LAYERS_COLUMNS, CORRECTION_RULES } from "../src/HubQuarantine.jsx";
import { STATUS } from "../src/HubStatusSlide.jsx";
import { INFRA } from "../src/HubInfraSlide.jsx";
import { GATES } from "../src/HubDevOpsSlide.jsx";
import { DOCS_SLIDES, LOADER_STEPS, LOADER_EXITS, REGISTRY_RULES, DBT_LAYERS, ONE_ROW, CODE_GAPS } from "../src/HubDocsSlides.jsx";
import { PLAYS, MOOD } from "../src/hubErrorPlays.js";
import { ROLE, USES, GOVERNS, SOLVES, WITHOUT, I360, PIPELINE, STEP_DETAIL, DAG_DETAIL, POSITIONS_LINEAGE, SCENARIOS, businessMarkdown } from "../src/hubBusiness.js";
import * as P from "../src/hubPipelines.js";
import HubWires, { wireLayout, tracePath, hopsFor, wiresCsv, defaultShown, drillInto, fitOpen, chainOf, subjects, FOLD_ABOVE } from "../src/HubWires.jsx";
import { bigLineage } from "./bigLineage.js";
import { mergeLive, caseFromFinding } from "../src/integration360Api.js";

let BAD = 0;
const ok = (c, m, got = "") => { console.log((c ? "ok   " : "FAIL ") + m + (c ? "" : `  -> ${String(got).slice(0, 220)}`)); if (!c) BAD += 1; };
const SRC = fs.existsSync("src/HubBusiness.jsx") ? "src" : path.join("ui", "src");
const tLight = { accent: "#0f4775", navy: "#0f4775", text: "#1a1a1a", sub: "#4a5560", textMuted: "#7a8690", border: "#d9dee3", panel: "#ffffff", bg: "#f4f6f8", radius: { md: 6 } };
const tDark = { ...tLight, text: "#eef2f5", sub: "#b7c0c8", textMuted: "#8793a0", border: "#2b3640", panel: "#1b232b", bg: "#121820" };

console.log("-- the content");
ok(ROLE.sources.length === 4 && ROLE.lanes.length === 4 && ROLE.consumers.length === 5 && ROLE.verbs.length === 5, "four sources, four lanes, five consumers, five verbs");
ok(ROLE.lanes.map((l) => l[0]).join() === "Events,Files,Loaders,APIs", "the lanes are the hub's four channels");
ok(USES.length === 6 && ["Data movement", "Real-time", "Event-based", "Sensors and scheduling", "Data transformation", "Many consumers"].every((u) => USES.some((x) => x[1] === u)), "six uses");
ok(GOVERNS.length === 4 && SOLVES.length === 4 && SOLVES.every((s) => s.length === 2) && WITHOUT.sources.length === 4 && WITHOUT.destinations.length === 4, "four governed things; four problems with how the hub solves them; the without-a-hub picture has four and four");
ok(/Integration 360 - Run/.test(I360.line) && I360.rows.length === 4, "Integration 360 - Run named as the replacement for Quality Guardrails");
ok(PIPELINE.flow.length === 7 && PIPELINE.dag.length === 8 && STEP_DETAIL.length === 7 && DAG_DETAIL.length === 8 && STEP_DETAIL.map((s) => s.step).join() === PIPELINE.flow.map((f) => f[0]).join(), "the positions pipeline's own flow, DAG and step detail still line up (they feed the catalogue)");
const lid = new Set(POSITIONS_LINEAGE.nodes.map((n) => n.id));
ok(POSITIONS_LINEAGE.edges.every((e) => lid.has(e.from) && lid.has(e.to)) && SCENARIOS.length === 10 && ["evt-001", "evt-002", "api-001"].every((id) => SCENARIOS.some((s) => s.id === id)), "the positions column graph is closed; the seven Guardrails cases plus two event cases and an API case exist");

console.log("-- the error plays");
const playProblems = [];
for (const p of PLAYS) {
  const branches = Object.keys(p.branch);
  p.frames.forEach((f, i) => {
    if (typeof f.at === "number" ? (f.at < 0 || f.at >= p.nodes.length) : !branches.includes(String(f.at).split(":")[1])) playProblems.push(`${p.id} frame ${i} at`);
    if (!MOOD[f.mood] || !p.states.includes(f.state) || !f.say) playProblems.push(`${p.id} frame ${i} mood/state/say`);
  });
  const bad = p.frames.findIndex((f) => f.mood === "fail" || f.mood === "wait" || f.mood === "fix"), fixed = p.frames.findIndex((f, i) => i > bad && (f.mood === "fix" || f.mood === "ok"));
  if (bad < 0 || fixed < 0) playProblems.push(`${p.id} never goes wrong or never recovers`);
  if (p.frames.length < 3 || !p.summary || !p.title) playProblems.push(`${p.id} thin`);
}
ok(PLAYS.length === 8 && playProblems.length === 0, "eight plays: every frame lands on a real box or branch with a known mood and state, and each goes wrong then recovers", playProblems.join());
ok(new Set(PLAYS.map((p) => p.channel)).size === 3 && PLAYS.some((p) => p.id === "silent-loader") && PLAYS.some((p) => p.id === "event-gap"), "files, events and the outbound loader each have a play");
ok(!/testbbh|apps\.ocp|https?:\/\/|CPACC|PBDWHDBT|\.internal|[\w.+-]+@[\w-]+\.[\w.-]+/.test(JSON.stringify(PLAYS)), "no host, schema owner, link or address in the plays");

console.log("-- the business view: a presentation");
ok(SLIDES.length === 19 && SLIDES.map((x) => x.key).join() === "status,infra,devops,channels,runs,backfill,without,plain,with,doors,does,governs,benefits,story,devsecops,loader,registry,dbt,gaps" && STORY.beats.length === 6 && DOORS.length === 4 && DOORS.every((d) => d.length === 6), "sixteen slides: the eight of the story, then the appendix: DevSecOps, the four channels, the three run kinds, backfill; then the documentation: the loader, the registry, dbt and the gaps");
ok(CHAPTERS.map((c) => c[0]).join() === "status,appendix,docs" && SLIDES.map((x) => x.chapter).join() === "status,status,status,status,status,status,appendix,appendix,appendix,appendix,appendix,appendix,appendix,appendix,appendix,docs,docs,docs,docs", "chapters: where we are (six slides), the appendix with the story of the hub and DevSecOps, then the documentation");
ok(PLAIN.jobs.length === 4 && PLAIN.doors.length === 4 && /post office/.test(PLAIN.analogy) && /single, supervised doorway/.test(PLAIN.close) && BENEFITS.length === 4 && BENEFITS.every((b) => b.length === 3), "the plain-words slide has four jobs and four doors; the benefits slide has four today/with-the-hub pairs");
ok(WITHOUT_HUB.jobs.length === 8 && ["RMJ schedule", "cron job", "shell script", "scheduler task", "interface app"].every((j) => WITHOUT_HUB.jobs.some((x) => x[0] === j)) && WITHOUT_HUB.callouts.length === 4, "the world without a hub names the RMJ schedules, cron jobs, scripts, schedulers and interface applications");
ok(WITH_HUB.channels.length === 4 && WITH_HUB.inside.some((x) => /Error handling/.test(x[0])) && WITH_HUB.inside.some((x) => /Translation and contracts/.test(x[0])) && WITH_HUB.callouts.some((x) => /Plug and play/.test(x[0])) && WITH_HUB.callouts.some((x) => /One place to change/.test(x[0])) && WITH_HUB.callouts.some((x) => /Many to many/.test(x[0])) && WITH_HUB.inside.some((x) => /Security, entitlements and control/.test(x[0]) && /audit trail/.test(x[1]) && /vault/.test(x[1])) && WITH_HUB.governedBy.length === 5 && WITH_HUB.callouts.some((x) => /Secured and controlled/.test(x[0]) && /Security Entitlement/.test(x[1]) && /Code Review 360/.test(x[1]) && /PII Explorer/.test(x[1])), "the hub slide carries the four channels, error handling, translation and contracts, the record, security and control, plug and play, one place to change, many to many, secured and controlled");
for (const [name, t] of [["light", tLight], ["dark", tDark]]) {
  const html = renderToStaticMarkup(<HubBusiness t={t} />);
  ok(/business view/.test(html) && /data-slide="status"/.test(html) && /Where we are/.test(html) && /data-status-track="infra"/.test(html) && /data-status-track="i360"/.test(html) && /File-based inbound/.test(html) && /44 files SEI sends each day/.test(html), `${name}: opens on where we are: the four tracks and their items`);
  ok((html.match(/<svg /g) || []).length === 1 && /1 \/ 19/.test(html) && /data-chapter="status"/.test(html) && /data-chapter-tab="status"/.test(html) && /data-chapter-tab="appendix"/.test(html) && /data-chapter-tab="docs"/.test(html) && (html.match(/data-status="complete"/g) || []).length >= 4 && (html.match(/data-status="progress"/g) || []).length >= 3, `${name}: one diagram per slide, the slide counter, the chapter bar, completed and in-progress marks`);
  ok(!/data-list="pipelines"/.test(html) && !/Where in the flow|Where in the data/.test(html) && !/data-play=/.test(html), `${name}: no pipeline list, flow, lineage or play on the first tab`);
  ok(/aria-selected="true"[^>]*>What it is/.test(html) && /Error handling</.test(html) && /Copy as Markdown/.test(html), `${name}: the two tabs and the copy button`);
  ok(!/\\u00b7/.test(html) && /\u00b7 business view/.test(html), `${name}: the middle dot is a character, not an escape`);
}
const sst = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 0 }} />);
ok(/data-slide="status"/.test(sst) && STATUS.tracks.length === 4 && STATUS.tracks.flatMap((x) => x.items).length === 12 && /data-status-count/.test(sst) && />9<\/div>|>9</.test(sst) && /Database as code/.test(sst) && /ODH with VS Code/.test(sst) && /RD region complete, the QC region complete/.test(sst) && /0\.5 to 4 CPU and 2 GB/.test(sst) && /Kubernetes executors/.test(sst) && /scans them for vulnerabilities/.test(sst) && /Outbound files/.test(sst) && /Events-based, SDC/.test(sst) && /Observability, monitoring and error handling/.test(sst),
   "slide 1, where we are: twelve items on four tracks, nine complete; the developer space, both regions, the scaling, the executors, the image pipeline, the channels and Integration 360");
const sin = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 1 }} />);
ok(/data-slide="infra"/.test(sin) && /data-chapter="status"/.test(sin) && /data-infra-region="RD"/.test(sin) && /data-infra-region="QC"/.test(sin) && /Kubernetes executor/.test(sin) && /TASK PODS/.test(sin) && /0\.5 → 4 CPU/.test(sin) && /2 GB memory/.test(sin) && /BBH Nexus/.test(sin) && /pip install/.test(sin) && /autoscaled/.test(sin) && /Jenkinsfile · Terraform/.test(sin) && /airflow-db/.test(sin) && /WebFS landing share/.test(sin) && INFRA.callouts.length === 4 && (sin.match(/data-infra-callout=/g) || []).length === 4,
   "slide 2, the runtime: RD and QC drawn alike, the executor and its scaling task pods, the image from BBH Nexus, the configuration from the Jenkinsfile and Terraform");
const sdo = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 2 }} />);
ok(/data-slide="devops"/.test(sdo) && GATES.length === 5 && (sdo.match(/data-gate=/g) || []).length === 5 && /Developer space/.test(sdo) && /webhook/.test(sdo) && /THE GUARDRAILS JOB/.test(sdo) && /Gate 1 · Code quality/.test(sdo) && /Gate 5 · Security scan · CP DevSecOps/.test(sdo) && /run by the CP DevSecOps shared pipeline/.test(sdo) && (sdo.match(/>CP DevSecOps</g) || []).length >= 1 && /CP DevSecOps · Security scan|Gate 5 · Security scan · CP DevSecOps/.test(sdo) && /Load secrets/.test(sdo) && /Setup environment/.test(sdo) && /Aggregate/.test(sdo) && /Distribute/.test(sdo) && /lint the SQL and Python/.test(sdo) && /every contracted model exists in Oracle/.test(sdo) && /Bandit over the Python/.test(sdo) && /OpenShift · RD/.test(sdo) && /OpenShift · QC/.test(sdo) && /BBH DevSecOps pipeline, unchanged/.test(sdo) && /data-devsecops-compare/.test(sdo) && /Recommended: each repo integrates directly/.test(sdo) && /WHY WE TOOK IT/.test(sdo) && /One change, every repo/.test(sdo) && /Needs BBH DevSecOps to agree/.test(sdo) && /DATABASE AS CODE · Liquibase/.test(sdo) && /data-db-as-code/.test(sdo) && /db\/changelog in the application repo/.test(sdo) && !/SCA|SBOM|licence|signing/.test(sdo),
   "slide 3, DevOps: the flow from the developer space to OpenShift, the Guardrails job's four stages, five real gates and three stages after, the expanded gate flow with every check, one card per gate, no SCA, licence, SBOM or signing; database as code; the DevSecOps comparison with its pros and cons");
const sd = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 9 }} />);
ok(/data-slide="doors"/.test(sd) && /data-chapter="appendix"/.test(sd) && /Four doors, one building/.test(sd) && /FOUR DOORS INTO THE SAME BUILDING/.test(sd) && /File drop/.test(sd) && /Outgoing file/.test(sd) && /Outbound loaders/.test(sd) && (sd.match(/At the door:/g) || []).length === 4 && (sd.match(/If it fails:/g) || []).length === 4 && /Why four doors and not one/.test(sd), "slide 4: the four doors drawn, each with what is checked at the door and what happens when it fails");
const s1 = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 6 }} />);
ok(/data-slide="without"/.test(s1) && /RMJ schedule/.test(s1) && /cron job/.test(s1) && /interface app/.test(s1) && /8 jobs for 5 sources and 5 destinations/.test(s1) && /Every pair is its own job/.test(s1), "slide 1: without a hub, with the jobs drawn and the callouts");
const sp = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 7 }} />);
ok(/data-slide="plain"/.test(sp) && /data-chapter="appendix"/.test(sp) && /The post office for your data/.test(sp) && /THE POST OFFICE/.test(sp) && /File drop/.test(sp) && /Keep the record/.test(sp) && /It receives\./.test(sp) && /It keeps the record\./.test(sp) && /In one sentence\./.test(sp) && /The tower, again\./.test(sp) && !/https?:\/\/|testbbh|@bbh/.test(sp), "slide 2: what it is in plain words: the post office picture, the four jobs, the one sentence, the tower again");
const s2 = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 8 }} />);
ok(/data-slide="with"/.test(s2) && /INGESTION CHANNELS/.test(s2) && /Outbound loaders/.test(s2) && /Error handling/.test(s2) && /Translation and contracts/.test(s2) && /plug and play · one place to change · governed/.test(s2) && /Plug and play/.test(s2) && /Security, entitlements and control/.test(s2) && /governed by Security Entitlement/.test(s2) && /Secured and controlled/.test(s2), "slide 3: the hub with its channels, error handling, translation, the record and security and control inside, the governing pages named, and five callouts");
const s3 = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 10 }} />);
ok(/data-slide="does"/.test(s3) && /1\. receive/.test(s3) && /5\. publish/.test(s3) && /Sensors and scheduling/.test(s3), "slide 5: the five verbs and where it is used");
const s4 = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 11 }} />);
ok(/data-slide="governs"/.test(s4) && /Shapes and change control/.test(s4) && /Governed/.test(s4) && /Code Review 360/.test(s4), "slide 6: what it governs and how");
const sb = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 12 }} />);
ok(/data-slide="benefits"/.test(sb) && /data-chapter="appendix"/.test(sb) && /Four things change/.test(sb) && /One place to change things/.test(sb) && /Problems are visible/.test(sb) && /New connections plug in/.test(sb) && /It is governed/.test(sb) && (sb.match(/>TODAY</g) || []).length === 4 && (sb.match(/>WITH THE HUB</g) || []).length === 4 && /The message\./.test(sb) && /13 \/ 19/.test(sb), "slide 7: what the business gets, four today/with-the-hub pairs and the closing message");
const ss = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 13 }} />);
ok(/data-slide="story"/.test(ss) && /data-chapter="appendix"/.test(ss) && /The Tower and the Hub/.test(ss) && /WITHOUT A TOWER/.test(ss) && /WITH A TOWER/.test(ss) && /The flight strip/.test(ss) && /The radar screen/.test(ss) && /not unsafe every day/.test(ss) && /Integration 360: what, where, why/.test(ss) && /14 \/ 19/.test(ss), "slide 8, appendix: the tower story with its picture, six beats and closing line");
const sx = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 14 }} />);
ok(/data-slide="devsecops"/.test(sx) && /data-chapter="appendix"/.test(sx) && /DevSecOps 360/.test(sx) && /CP DevSecOps shared pipeline/.test(sx) && /BBH DevSecOps pipeline, unchanged/.test(sx) && /200 repositories, each its own copy/.test(sx) && /Stack detection/.test(sx) && /Policy packs/.test(sx) && /one webhook/.test(sx) && /One change, every repo/.test(sx) && /Needs BBH DevSecOps to agree/.test(sx) && /15 \/ 19/.test(sx) && DEVSECOPS.pros.length === 4 && DEVSECOPS.cons.length === 4 && DEVSECOPS_SLIDE.chapter === "appendix", "slide 9, appendix: the DevSecOps design, both pictures, four pros and four cons");
ok(!/testbbh|apps\.ocp|https?:\/\/|@bbh\.com|:7990|#cp-|jenkins|sonar|nexus|artifactory|checkmarx|fortify|veracode|twistlock|aqua/i.test(fs.readFileSync(path.join(SRC, "HubDevSecOpsSlide.jsx"), "utf8")), "the DevSecOps slide names no host, link, channel or tool from the guide");
console.log("-- the four channels as deployed: one card each, a drawn journey on click");
const chanSrc = fs.readFileSync(path.join(SRC, "HubChannelsSlide.jsx"), "utf8");
const sc = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 3 }} />);
ok(/data-slide="channels"/.test(sc) && /data-chapter="status"/.test(sc) && /data-channel-open="file"/.test(sc) && (sc.match(/role="tab" aria-selected/g) || []).length >= 4 && /LIVE/.test(sc) && (sc.match(/>NEXT</g) || []).length === 3, "slide 10: the channels slide opens on the live file channel, three marked next");
ok(/SEI delivery|SEI<\/text>/.test(sc) && /SFTP/.test(sc) && /Momentum/.test(sc) && /WebFS/.test(sc) && /Airflow intake/.test(sc) && /FILE_REGISTRY/.test(sc) && /Quarantine/.test(sc) && /Staging/.test(sc) && /IMDS/.test(sc) && /PBDW/.test(sc) && /INTEGRATION 360 READS/.test(sc) && (sc.match(/data-station="/g) || []).length === 8, "the file journey: SEI, SFTP, Momentum, WebFS, Airflow, the loader and registry, dbt, IMDS and PBDW, with the lens bar and eight stations");
const sce = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 3, channel: "event" }} />);
ok(/data-channel-open="event"/.test(sce) && /Event Hub/.test(sce) && /Listener/.test(sce) && /waits for both markers/.test(sce) && /Custom views/.test(sce) && /Stage 1/.test(sce) && /Stage 2/.test(sce), "the event journey follows the Event 360 design: hub topics, the listener on the markers, the pull from the views, the stages");
const sca = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 3, channel: "api" }} />);
ok(/data-channel-open="api"/.test(sca) && /Authenticate/.test(sca) && /schema registry/.test(sca) && /Submission/.test(sca) && /Callback/.test(sca) && /every call logged/.test(sca), "the API journey: gateway, contract, validation, a status for every submission, the callback to the inbox");
const sco = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 3, channel: "out" }} />);
ok(/data-channel-open="out"/.test(sco) && /Pivotal/.test(sco) && /Any producer/.test(sco) && /Send a file/.test(sco) && /Call an API/.test(sco) && /its API today/.test(sco) && /External system/.test(sco) && /status back/.test(sco), "the outbound journey: any producer, file or API, SEI by its API, any external consumer, the status back");
ok(!/testbbh|apps\.ocp|https?:\/\/|CPACC|PBDWHDBT|2483|\.internal|\/opt\/|\/mnt\/|password|secret/i.test(chanSrc), "the channels slide names no host, path, schema owner, link or secret");
console.log("-- scheduled, triggered, backfill: the three run kinds, and backfill in our context");
const runsSrc = fs.readFileSync(path.join(SRC, "HubRunsSlide.jsx"), "utf8"), bfSrc = fs.readFileSync(path.join(SRC, "HubBackfillSlide.jsx"), "utf8");
const sru = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 4 }} />);
ok(/data-slide="runs"/.test(sru) && /data-chapter="status"/.test(sru) && RUN_KINDS.length === 3 && ["scheduled", "triggered", "backfill"].every((k) => new RegExp(`data-run-kind="${k}"`).test(sru)) && /SCHEDULED · EVERY NIGHT/.test(sru) && /TRIGGERED · ON DEMAND/.test(sru) && /BACKFILL · A RANGE/.test(sru) && (sru.match(/>build_stg</g) || []).length === 3 && /INTEGRATION 360 TAGS THE RUN/.test(sru) && BACKFILL_CASES.length === 5 && (sru.match(/data-backfill-case="/g) || []).length === 5 && /5 \/ 19/.test(sru), "slide 11: three lanes through the same stages, each tagged, and five backfill cases");
const sbf = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 5 }} />);
ok(/data-slide="backfill"/.test(sbf) && BACKFILL.ways.length === 3 && (sbf.match(/data-backfill-way="/g) || []).length === 3 && /RAW FIRST/.test(sbf) && /STAGE 2 CATCHES UP/.test(sbf) && /MARTS REFRESH/.test(sbf) && /lock 1/.test(sbf) && /lock 2/.test(sbf) && /tag: backfill/.test(sbf) && /THE PRINCIPLE/.test(sbf) && BACKFILL.scenarios.length === 8 && (sbf.match(/data-backfill-scenario="/g) || []).length === 8 && BACKFILL.framework.length === 8 && (sbf.match(/data-backfill-framework="/g) || []).length === 8 && !/how hard/i.test(sbf) && /6 \/ 19/.test(sbf), "slide 12: the three ways, RAW first then the stages and marts with the two locks, eight scenarios, the eight-capability framework, no difficulty table");
ok(!/testbbh|apps\.ocp|https?:\/\/|CPACC|PBDWHDBT|2483|\.internal|\/opt\/|\/mnt\/|password|secret|Databricks|Lakeflow|Delta/i.test(runsSrc + bfSrc), "the run and backfill slides name no host, path, owner, link, secret or other product");
console.log("-- the documentation chapter, from the loader source and the README");
ok(DOCS_SLIDES.length === 4 && LOADER_STEPS.length === 8 && LOADER_EXITS.length === 4 && REGISTRY_RULES.length === 5 && DBT_LAYERS.length === 5 && ONE_ROW.length === 6 && CODE_GAPS.length === 6, "four documentation slides: eight loader steps, four exits, five registry rules, five dbt layers, one row followed, six gaps");
const sl = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 15 }} />);
ok(/data-slide="loader"/.test(sl) && /data-chapter="docs"/.test(sl) && /process_single_file/.test(sl) && /1 · Discover/.test(sl) && /8 · Archive/.test(sl) && /QUARANTINED/.test(sl) && /ARCHIVE_FAILED/.test(sl) && /FILE_ROW_NUMBER/.test(sl) && /Archived only after commit/.test(sl) && /16 \/ 19/.test(sl), "slide 10: the loader's eight steps, the three exits, the commit boundary and the four guarantees");
const sr = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 16 }} />);
ok(/data-slide="registry"/.test(sr) && /RECEIVED/.test(sr) && /VALIDATED/.test(sr) && /LOADING/.test(sr) && /found ARCHIVED/.test(sr) && /found FAILED/.test(sr) && /RAW_ROW_COUNT/.test(sr) && /FOR UPDATE/.test(sr) && /INVESTIGATE/.test(sr), "slide 11: the registry states, the recovery paths and what the claim does for each state it finds");
const sdb = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 17 }} />);
ok(/data-slide="dbt"/.test(sdb) && /STAGING · 10 VIEWS/.test(sdb) && /PUBLISHED MARTS · 8/.test(sdb) && /dq_status_cd/.test(sdb) && /PASS \| FAIL/.test(sdb) && /FAIL rows stop here/.test(sdb) && /TRANSACTIONHEADER_20261127\.out/.test(sdb) && /MISSING_SETTLEMENT_DATE/.test(sdb), "slide 12: the five dbt layers, the failed-row branch and one row followed through");
const sg = renderToStaticMarkup(<HubSlides t={tLight} initial={{ slide: 18 }} />);
ok(/data-slide="gaps"/.test(sg) && /No orchestration/.test(sg) && /Reconciliation is the loader/.test(sg) && /Malformed rows pass silently/.test(sg) && /Where the hub design picks up/.test(sg) && /19 \/ 19/.test(sg), "slide 13: the gaps read from the code, and where the hub picks them up");
const docsSrc = fs.readFileSync(path.join(SRC, "HubDocsSlides.jsx"), "utf8");
ok(!/testbbh|apps\.ocp|https?:\/\/|CPACC|PBDWHDBT|2483|\.internal|SEI|BBH|IMDS/.test(docsSrc), "the documentation slides carry no host, schema owner, link, port or house name");
const errTab = renderToStaticMarkup(<HubBusiness t={tLight} initial={{ tab: "Error handling" }} />);
ok(/data-tab="errors"/.test(errTab) && /data-play="quarantine"/.test(errTab) && /data-frame="0"/.test(errTab) && !/data-tab="what"/.test(errTab) && (errTab.match(/role="tab"/g) || []).length === 2 + PLAYS.length, "the Error handling tab opens on the first play with a tab per scenario");
const mid = renderToStaticMarkup(<HubErrorPlay t={tLight} initial={{ play: "quarantine", frame: 2, running: false }} />);
ok(/data-frame="2"/.test(mid) && /data-state="QUARANTINED" data-lit="true"/.test(mid) && /goes wrong/.test(mid) && /moves to quarantine/.test(mid) && /3 \/ 11/.test(mid), "frame 3 of the quarantine play: the token is on the Quarantine branch, the QUARANTINED state is lit, the narration says why");
const later = renderToStaticMarkup(<HubErrorPlay t={tLight} initial={{ play: "quarantine", frame: 4, running: false }} />);
ok(/handled/.test(later) && /RETRY_COUNT becomes 1/.test(later) && /data-state="RECEIVED" data-lit="true"/.test(later), "frame 5: handled, the corrected file re-enters and the registry is RECEIVED again");
const out = renderToStaticMarkup(<HubErrorPlay t={tLight} initial={{ play: "silent-loader", frame: 5, running: false }} />);
ok(/data-play="silent-loader"/.test(out) && /the poll wins/.test(out) && /Status notify/.test(out) && /data-state="STATUS_UNRESOLVED"/.test(out), "the outbound play: poll wins, STATUS_UNRESOLVED on the ribbon");
ok(/<animate /.test(mid) && /transition:\s*transform/.test(mid), "the token pulses and its moves are animated");

console.log("-- the Markdown");
const md = businessMarkdown(PLAYS);
ok(/^# CP Integration Hub: the business view/.test(md) && /## The problem it solves/.test(md) && /## Where it is used/.test(md) && /## Error handling/.test(md) && PLAYS.every((p) => md.includes(p.title)), "the note has the page's sections and the eight scenarios");

console.log("-- Integration 360 - Run: the pipelines");
const chans = new Set(P.PIPELINES.map((p) => p.channel));
ok(P.PIPELINES.length === 12 && chans.size === 4 && new Set(P.PIPELINES.map((p) => p.domain)).size === 2, "twelve pipelines across the four channels, accounting and non-accounting");
const c = P.counts();
ok(c.red === 8 && c.green === 2 && c.amber === 1 && c.planned === 1, "status from the cases: eight red, one warning, two green, one not yet live", JSON.stringify(c));
const probs = [];
for (const p of P.PIPELINES) {
  const v = P.pipelineView(p), ids = new Set(v.graph.nodes.map((n) => n.id));
  v.graph.edges.forEach((e) => { if (!ids.has(e.from) || !ids.has(e.to)) probs.push(`${p.id} edge`); });
  v.cases.forEach((x) => { if (!ids.has(x.column) || x.flow >= v.flow.length || x.dagTask >= v.dag.length || !x.rule) probs.push(`${p.id} case ${x.id}`); });
  if (!ids.has(v.graph.focus) || !v.graph.stage_labels || !p.business) probs.push(`${p.id} view`);
}
ok(probs.length === 0, "every pipeline's column graph is closed and its cases land on real boxes and columns", probs.join());
const list = renderToStaticMarkup(<PipelineCatalog t={tLight} />);
ok((list.match(/data-pipeline="/g) || []).length === 12 && /12 pipelines/.test(list) && /8 failing/.test(list) && /data-pipeline-open="file-pos"/.test(list) && /data-record="soda-001"/.test(list), "the list shows all twelve with the counts; positions opens on its first case");
const cash = renderToStaticMarkup(<PipelineCatalog t={tLight} initial={{ pipeline: "file-cash" }} />);
ok(/What went wrong/.test(cash) && /The error/.test(cash) && /Where it happened/.test(cash) && /The issue, and what to do/.test(cash) && /expect_column_values_to_not_be_null/.test(cash) && /Intermediate <[^>]*>failed here/.test(cash) && /dbt_int/.test(cash) && /ACC-88213/.test(cash), "an open red pipeline says what, where and why: the rule, the step, the task, the rows");
ok(/Where in the flow/.test(cash) && /Where in the data/.test(cash) && /data-failed="STG2:int_cash_balance:cash_balance_usd"/.test(cash) && /cash_balance_usd failed here/.test(cash) && (cash.match(/>upstream_failed<\/text>/g) || []).length === 2 && !/data-panel=/.test(cash) && !/Step \d of \d:/.test(cash) && !/Column lineage/.test(cash), "the flow and the task are painted, the failed column is marked in the wires, and there are no step panels or state diagrams here");
console.log("-- where in the data: the wires");
const wireProbs = [];
for (const p of P.PIPELINES) {
  const v = P.pipelineView(p), L = wireLayout(v.graph);
  if (L.levels < 3 || !v.graph.nodes.every((n) => L.pos[n.id])) wireProbs.push(`${p.id} layout ${L.levels}`);
  const byId = Object.fromEntries(v.graph.nodes.map((n) => [n.id, n]));
  const sameCol = v.graph.edges.filter((e) => { const a = byId[e.from], b = byId[e.to]; return L.pos[e.from].x === L.pos[e.to].x && a.table !== b.table; });
  if (sameCol.length) wireProbs.push(`${p.id} ${sameCol.length} wires inside one column`);
  v.cases.forEach((c) => { const h = hopsFor(v.graph, c.column); if (!h.length || !h.some((x) => x.to.id === c.column || x.from.id === c.column)) wireProbs.push(`${p.id} ${c.id} no hops`); });
  const html = renderToStaticMarkup(<HubWires t={tLight} graph={v.graph} failed={v.cases[0] ? v.cases[0].column : null} />);
  if (!/data-wires=/.test(html) || (v.cases[0] && !/failed here/.test(html)) || !/export CSV/.test(html)) wireProbs.push(`${p.id} render`);
}
ok(wireProbs.length === 0, "every pipeline draws the same way: tables laid out by flow so no wire stays inside a column, every column placed, the failed column's path has hops, and the picture renders", wireProbs.join("; "));
const cashView = P.pipelineView(P.PIPELINES.find((p) => p.id === "file-cash"));
const cashHops = hopsFor(cashView.graph, "STG2:int_cash_balance:cash_balance_usd");
ok(cashHops.some((h) => h.from.column === "CASH_BALANCE_LOCAL" && h.op.label === "CAST / RENAME") && cashHops.some((h) => h.from.table === "stg_fx_rate" && h.op.label === "JOIN / DERIVE") && cashHops.some((h) => h.to.column === "CASH_BALANCE_USD" && h.op.label === "PUBLISH"), "the cash column's hops read source to target: the cast, the FX join and the publish");
const tr = tracePath(cashView.graph, "STG2:int_cash_balance:cash_balance_usd");
ok(tr.up.has("SRC:RECCASHACTIVITIES file:CASH_BALANCE_LOCAL") && tr.up.has("STG2:stg_fx_rate:fx_rate") && tr.down.has("DWH:IMDS gld_cash_summary:CASH_BALANCE_USD") && !tr.ns.has("STG2:stg_cash_activity.dq_status_cd"), "the trace reaches back to the file column and the FX rate and forward to the published column, and leaves the rest dim");
const csv = wiresCsv(cashView.graph);
ok(csv.split("\n").length === cashView.graph.edges.length + 1 && /^from_table,from_column,to_table,to_column,operation,label,rule/.test(csv), "export CSV: one row per column link");
console.log("-- a graph the size of the deployed lineage");
{
  const g = bigLineage();
  ok(g.nodes.length > 700 && g.edges.length > 700 && g.nodes.length > FOLD_ABOVE, `the synthetic graph is the deployed size: ${g.nodes.length} columns, ${g.edges.length} links`);
  const full = wireLayout(g), shown = defaultShown(g, g.focus), folded = wireLayout(g, (n) => shown.has(n.id));
  ok(full.H > 4000 && folded.H < 800, `folded, the picture is a screen tall, not a tower: full ${Math.round(full.H)}px, folded ${Math.round(folded.H)}px`);
  ok(folded.boxes.filter((b) => b.hidden && !b.rows.length).every((b) => b.h === 30) && folded.boxes.some((b) => b.hidden && b.rows.length && b.h === 30 + b.rows.length * 20 + 20), "a quiet table is one line; a table with shown rows ends in its fold row");
  ok(g.nodes.every((n) => folded.pos[n.id]) && folded.pos["SRC:TAXLOTS:TAXL_3"].folded === "SRC:TAXLOTS", "every column still has a place: a hidden one lands on its table's fold row");
  ok(shown.has(g.focus) && shown.has("SRC:ACCOUNTS:ACCO_2") && shown.has("STG1:raw_accounts:ACCO_2") && !shown.has("SRC:TAXLOTS:TAXL_3"), "what is shown by default: the failed column, its path, the absent file column; a quiet column stays folded");
  // a big graph is never drawn whole by default: the reader picks a main table; "everything" is the old whole picture
  const html = renderToStaticMarkup(<HubWires t={tLight} graph={g} failed={g.focus} subjectInit="all" />);
  ok(/data-wires-canvas="folded"/.test(html) && /\d+ cols ▸/.test(html) && /open all/.test(html) && /find a column/.test(html) && /full screen/.test(html) && /stg_accounts\.acco_2 failed here/.test(html), "the big graph renders folded, with one-line quiet tables, open all, find, full screen, and the failed column named");
  // first sight: as many whole tables as fit the screen are open, the tables with something to say first; the rest are one line with an expand
  const fo = fitOpen(g, g.focus, 560), fl = wireLayout(g, (n) => fo.has(`${n.stage}:${n.table}`) || defaultShown(g, g.focus).has(n.id));
  ok(fo.has("STG2:stg_accounts") && fo.has("SRC:ACCOUNTS") && fo.has("STG1:raw_accounts") && fo.has("STG2:int_account") && fo.has("DWH:IMDS gld_positions") && fo.size >= 7 && fo.size < 43, `the failed table, the absent file's table and their whole path open; the rest wait: ${fo.size} of 43 tables open`);
  ok(fl.H < 1200 && fl.H < full.H / 4 && fl.boxes.filter((b) => fo.has(b.key)).every((b) => !b.hidden) && fl.boxes.filter((b) => !fo.has(b.key)).every((b) => b.hidden && !b.rows.length), `an open table shows every column, a closed one is a single line, and the picture stays readable: ${Math.round(fl.H)}px against ${Math.round(full.H)}px`);
  const opens = (html.match(/data-table-open="yes"/g) || []).length, closed = (html.match(/data-table-open="no"/g) || []).length;
  ok(opens === fo.size && closed === 43 - fo.size && /▾ 26/.test(html) && (html.match(/data-drill-table=/g) || []).length === 43 && /click a table name to open or collapse it/.test(html), `each table header says open or collapsed and carries a drill glyph: ${opens} open, ${closed} collapsed`);
  ok(fitOpen(g, g.focus, 5000).size === 43 && fitOpen(g, g.focus, 100).size === 7, "a taller screen opens every table; a tiny one opens only the seven with something to say");
  ok((html.match(/<path /g) || []).length < g.edges.length / 2, `wires between folded tables bundle into one: ${(html.match(/<path /g) || []).length} paths for ${g.edges.length} links`);
  ok(/data-drill=""/.test(html) && /All 43 tables/.test(html), "table level first: the breadcrumb says all tables");
  // the subjects: the source files and the targets, each with its chain; the failed column's chain is marked
  const sj = subjects(g, g.focus);
  ok(sj.sources.length === 12 && sj.models.length === 28 && sj.targets.length === 3 && sj.sources.find((x) => x.key === "SRC:ACCOUNTS").failed && sj.sources.filter((x) => x.failed).length === 1 && sj.targets.filter((x) => x.failed).length === 2,
     `twelve source files, twenty-eight models and three targets to pick from; the failed column marks ACCOUNTS and the two marts it reaches: ${sj.sources.filter((x) => x.failed).map((x) => x.table)}, ${sj.targets.filter((x) => x.failed).map((x) => x.table)}`);
  const ch = chainOf(g, "SRC:ACCOUNTS"), chT = new Set(ch.nodes.map((n) => `${n.stage}:${n.table}`));
  ok(chT.has("SRC:ACCOUNTS") && chT.has("STG1:raw_accounts") && chT.has("STG2:stg_accounts") && chT.has("STG2:int_account") && !chT.has("SRC:TAXLOTS") && !chT.has("STG1:raw_taxlots") && ch.nodes.length < g.nodes.length / 4 && ch.edges.every((e) => ch.nodes.some((n) => n.id === e.from) && ch.nodes.some((n) => n.id === e.to)),
     `the lineage of ACCOUNTS is its own chain, not the estate: ${chT.size} tables, ${ch.nodes.length} columns, ${ch.edges.length} links`);
  const dflt = renderToStaticMarkup(<HubWires t={tLight} graph={g} failed={g.focus} />);
  ok(/data-wires-sidebar/.test(dflt) && (dflt.match(/data-subject="/g) || []).length === 44 && /data-subject="SRC:ACCOUNTS" data-subject-failed="1" aria-pressed="true"/.test(dflt) && /data-subject="all"/.test(dflt) && /filter tables/.test(dflt) && /SOURCE FILES/i.test(dflt) && /BRONZE · RAW/i.test(dflt) && /SILVER · STAGE 2 · STAGING/i.test(dflt) && /SILVER · STAGE 2 · INTERMEDIATE/i.test(dflt) && /GOLD · MARTS/i.test(dflt) && (dflt.match(/data-lane-group="/g) || []).length === 5 && (dflt.match(/data-lane="/g) || []).length === 5 && /a lane is a layer/.test(dflt),
     "first sight on a failure: a sidebar listing every table in three groups with a filter, ACCOUNTS marked and chosen, and 'everything' at the foot");
  const foldedSrc = renderToStaticMarkup(<HubWires t={tLight} graph={g} failed={g.focus} foldInit={["SRC"]} />);
  ok(/data-lane-group="SRC" data-lane-folded="1"/.test(foldedSrc) && !/data-lane-group="STG1" data-lane-folded/.test(foldedSrc) && (foldedSrc.match(/data-subject="SRC:/g) || []).length === 0 && (foldedSrc.match(/data-subject="STG1:/g) || []).length === 12
     && /data-lane="SRC" data-lane-tables="[0-9]+" data-lane-folded="1"/.test(foldedSrc) && /▸ SOURCE FILES/.test(foldedSrc) && /folded</.test(foldedSrc) && /data-lane-head/.test(foldedSrc) && /data-table="SRC:ACCOUNTS" data-folded="/.test(foldedSrc) && !/data-table="STG1:raw_accounts" data-folded="/.test(foldedSrc),
     "a folded lane closes its group in the list and draws its tables one line each in the picture; both headers toggle the same fold");
  ok(new RegExp(`ACCOUNTS: ${chT.size} tables, ${ch.nodes.length} columns`).test(dflt) && (dflt.match(/data-table="/g) || []).length === chT.size && !/data-wires-pick/.test(dflt) && /stg_accounts\.acco_2 failed here/.test(dflt) && /from the file to where it lands, by layer, and nothing else/.test(dflt),
     `the picture is ACCOUNTS's chain only: ${(dflt.match(/data-table="/g) || []).length} tables drawn`);
  const quiet = { ...g, focus: null };
  const pick = renderToStaticMarkup(<HubWires t={tLight} graph={quiet} failed={null} />);
  ok(/data-wires-pick/.test(pick) && /data-wires-sidebar/.test(pick) && /Pick a table on the left/.test(pick) && (pick.match(/aria-pressed="true"/g) || []).length === 0 && !/<svg /.test(pick) && !/data-drill=/.test(pick),
     "with nothing failed, the tab opens on the sidebar and a prompt: nothing chosen, no picture yet");
  const chosen = renderToStaticMarkup(<HubWires t={tLight} graph={quiet} failed={null} subjectInit="SRC:TAXLOTS" />);
  ok(/TAXLOTS: \d+ tables, \d+ columns/.test(chosen) && /<svg /.test(chosen) && !/data-table="SRC:ACCOUNTS"/.test(chosen) && /data-table="SRC:TAXLOTS"/.test(chosen), "picking TAXLOTS draws its chain and not ACCOUNTS");
  const ghost = renderToStaticMarkup(<HubWires t={tLight} graph={g} failed={g.focus} subjectInit="DWH:NOT_HERE" />);
  ok(!/NOT_HERE|>0 tables/.test(ghost) && /data-subject="SRC:ACCOUNTS" data-subject-failed="1" aria-pressed="true"/.test(ghost), "a table the graph does not hold is not drawn as an empty picture");
  const d = drillInto(g, "STG2:stg_accounts");
  ok(d.nodes.filter((n) => n.table === "stg_accounts").length === 26 && d.edges.every((e) => e.from.includes(":stg_accounts:") || e.to.includes(":stg_accounts:")) && new Set(d.nodes.map((n) => n.table)).size >= 3 && d.nodes.length < 120,
     `drilling into a table keeps its columns and only the columns wired to them: ${d.nodes.length} columns, ${d.edges.length} links, ${new Set(d.nodes.map((n) => n.table)).size} tables`);
  const dl = wireLayout(d);
  ok(dl.H < 900 && dl.boxes.every((b) => !b.hidden), `the drilled picture opens every column it holds and stays a screen tall: ${Math.round(dl.H)}px`);
  const small = wireLayout(cashView.graph);
  ok(defaultShown(cashView.graph, null) === null && small.boxes.every((b) => !b.hidden), "a small graph still draws every column, as the Business view always did");
}
console.log("-- the bad records");
ok(SCENARIOS.every((x) => x.records && (x.records.none || (x.records.rows && x.records.rows.length && (x.records.kind ? x.records.title && x.records.unit && x.records.note : x.records.columns[0] === "FILE_ROW_NUMBER") && x.records.rows.every((r) => r.length === x.records.columns.length) && x.records.bad.every((b) => x.records.columns.includes(b)) && x.records.table && x.records.total))),
   "every case carries its records: a file's rows by the loader's row number, or a box's events, or the day's calls, with the failing field named, the table and the total; or says why there are none");
ok(/data-bad-records="ge-001"/.test(cash) && /Bad records from the file/.test(cash) && /row 2,114/.test(cash) && /row 12,090/.test(cash) && /RAW_REC_CASH_ACTIVITIES/.test(cash) && /FILE_REGISTRY_ID 4471/.test(cash) && /no FX rate for XPF/.test(cash) && /of 15,204 rows/.test(cash) && /copy as CSV/.test(cash),
   "the cash case lists its three bad rows by file row number from the RAW table, with the reason and the total");
const noFile = renderToStaticMarkup(<PipelineCatalog t={tLight} initial={{ pipeline: "file-pos", scenario: "soda-001" }} />);
ok(/data-bad-records="soda-001"/.test(noFile) && /No file arrived, so there are no records to show/.test(noFile) && !/copy as CSV/.test(noFile), "a missing file says there are no records, and why");
const dup = renderToStaticMarkup(<PipelineCatalog t={tLight} initial={{ pipeline: "file-acct" }} />);
ok(/row 3,310/.test(dup) && /row 3,311/.test(dup) && /8 more pairs/.test(dup) && /later amendment/.test(dup), "the duplicate-account case shows the pairs with the amendment sequence and how many more there are");
const green = renderToStaticMarkup(<PipelineCatalog t={tLight} initial={{ pipeline: "file-taxlot" }} />);
ok(/data-healthy="file-taxlot"/.test(green) && /Nothing wrong today/.test(green) && !/data-record=/.test(green) && !/data-bad-records=/.test(green) && !/failed here/.test(green), "a green pipeline says nothing is wrong, shows no bad records and its path clean");
ok(!/testbbh|apps\.ocp|https?:\/\/|CPACC|PBDWHDBT|\.internal|billing-sftp/.test(JSON.stringify(P.PIPELINES)), "no host, schema owner, link or address in the catalogue");

console.log("-- live records from Airflow and dbt");
ok(P.PIPELINES.filter((p) => p.dag_id).length === 11 && P.PIPELINES.find((p) => p.id === "file-pos").dag_id === "swp_positions_processing", "every live pipeline has the dag id the ingest keys on; the planned API has none");
const LIVE = { dags: { swp_positions_processing: { status: "red", run: { run_key: "swp_positions_processing:r1", state: "failed", business_date: "2026-11-27", ended_at: "2026-11-27T22:10:00" },
  failed_tasks: [{ task_key: "k1", task_id: "load_file", state: "failed", try_number: 2, error_code: "TRAILER_COUNT_MISMATCH", error_detail: "ValueError: TRAILER_COUNT_MISMATCH trailer=12480 rows=12479" }], failing: [], warnings: [], tasks_total: 8, tests_total: 0 },
  swp_transactions_events: { status: "green", run: { run_key: "swp_transactions_events:r9", state: "success", business_date: "2026-11-27" }, failed_tasks: [], failing: [], warnings: [], tasks_total: 8, tests_total: 12 } } };
const merged = mergeLive(P.PIPELINES, LIVE);
ok(merged.find((p) => p.id === "file-pos").live.status === "red" && merged.find((p) => p.id === "evt-txn").live.status === "green" && merged.find((p) => p.id === "file-cash").live === null, "live status lays over the pipelines that have reported; the rest stay illustrative");
const posView = P.pipelineView(P.PIPELINES.find((p) => p.id === "file-pos"));
const finding = { test_key: "swp_positions_processing:inv1:test.x", run_key: "swp_positions_processing:inv1", rule_kind: "dbt_test", model_name: "stg_eod_positions", test_name: "not_null", column_name: "account_number", status: "fail", failures: 3, total_rows: 12480, expected: "not_null(account_number)", observed: "3 failing rows", threshold: "0", message: "Got 3 results", business_date: "2026-11-27", bad_rows: [{ FILE_ROW_NUMBER: 41, ACCOUNT_NUMBER: null, INSTRUMENT_ID: "INS-1" }] };
const lc = caseFromFinding(finding, P.PIPELINES.find((p) => p.id === "file-pos"), posView);
ok(lc.live && lc.rule === "not_null" && lc.column === "STG2:stg_eod_positions:account_number" && lc.kind === "Transformation tests" && lc.records.rows.length === 1 && lc.records.columns[0] === "FILE_ROW_NUMBER" && lc.bad === 3 && lc.total === 12480, "a dbt finding becomes a case: the column found in the pipeline's graph, the rows it carried as bad records", JSON.stringify(lc).slice(0, 200));
const tc = caseFromFinding({ ...LIVE.dags.swp_positions_processing.failed_tasks[0], rule_kind: "airflow", status: "failed", run_key: "swp_positions_processing:r1" }, P.PIPELINES.find((p) => p.id === "file-pos"), posView);
ok(tc.rule === "TRAILER_COUNT_MISMATCH" && tc.dagTask === 2 && tc.kind === "Orchestration" && /none/.test(Object.keys(tc.records).join()), "a failed task becomes a case on its DAG task with the loader's code");
const liveHtml = renderToStaticMarkup(<PipelineCatalog t={tLight} initial={{ pipeline: "file-pos", live: LIVE, findings: { swp_positions_processing: [finding] } }} />);
ok(/2 LIVE/.test(liveHtml) && /data-last-run/.test(liveHtml) && /business date 2026-11-27/.test(liveHtml) && /1 task failed/.test(liveHtml) && /not_null/.test(liveHtml) && /TRAILER_COUNT_MISMATCH/.test(liveHtml) && /row 41/.test(liveHtml) && !/soda-001/.test(liveHtml),
   "with live records the page shows LIVE, the last run, the dbt finding and the failed task as cases, and the bad row by file row number; the illustrative case is gone");
const liveGreen = renderToStaticMarkup(<PipelineCatalog t={tLight} initial={{ pipeline: "evt-txn", live: LIVE }} />);
ok(/data-healthy="evt-txn"/.test(liveGreen) && /The latest run success/.test(liveGreen), "a live green pipeline says its latest run was clean");
const noLive = renderToStaticMarkup(<PipelineCatalog t={tLight} initial={{ pipeline: "file-cash", live: LIVE }} />);
ok(/data-record="ge-001"/.test(noLive) && !/data-last-run/.test(noLive), "a pipeline that has not reported keeps its illustrative case and shows no live run");
const bridge = fs.readFileSync(path.join(SRC, "..", "..", "api", "app", "routers_integration360.py"), "utf8"), main = fs.readFileSync(path.join(SRC, "..", "..", "api", "app", "main.py"), "utf8"), sql = fs.readFileSync(path.join(SRC, "..", "..", "sql", "90_integration360.sql"), "utf8");
const ing = fs.readFileSync(path.join(SRC, "..", "..", "api", "integration360", "api", "ingest_router.py"), "utf8") + fs.readFileSync(path.join(SRC, "..", "..", "api", "integration360", "api", "process_router.py"), "utf8");
ok(/routers_integration360/.test(main) && /_i360_attach\(app\)/.test(main) && /from integration360.api import api, hec/.test(bridge) && /\/ingest\/airflow/.test(ing) && /\/ingest\/dbt/.test(ing) && /\/badrows/.test(ing) && /CREATE TABLE i360_run/.test(sql) && /CREATE TABLE i360_test/.test(sql) && /EXCEPTION_INIT\(e_exists, -955\)/.test(sql),
   "Integration 360 is mounted inside the CP 360 API from the vendored package, its ingest endpoints exist, the tables are guarded");
const cb = fs.readFileSync(path.join(SRC, "..", "..", "integration", "airflow", "i360_callbacks.py"), "utf8"), poll = fs.readFileSync(path.join(SRC, "..", "..", "integration", "poll", "i360_poller.py"), "utf8"), np = fs.readFileSync(path.join(SRC, "..", "..", "deploy", "openshift", "i360-allow-airflow.yaml"), "utf8");
ok(!/testbbh|apps\.ocp|\.bbh\.com|@bbh/.test(cb + poll + np + ing) && /<cp360-namespace>/.test(np) && /<airflow-namespace>/.test(np), "no real host, namespace or address in the hooks, the poller or the network policy: placeholders only");

console.log("-- nothing that should not be shared, and the nav");
const FORBID = /testbbh|apps\.ocp|https?:\/\/|CPACC|PBDWHDBT|:2483|\b2483\b|[\w.+-]+@[\w-]+\.[\w.-]+|ORACLE_PASSWORD/;
const srcs = ["hubBusiness.js", "HubBusiness.jsx", "hubPipelines.js", "hubErrorPlays.js", "HubErrorPlay.jsx", "HubWires.jsx", "HubSlides.jsx", "integration360Api.js"].map((f) => fs.readFileSync(path.join(SRC, f), "utf8"));
ok(srcs.every((s) => !FORBID.test(s)) && !FORBID.test(md), "no host, schema owner, database link, port, address or credential in the sources or the note", srcs.map((s) => (s.match(FORBID) || [""])[0]).join("|"));
const shell = fs.readFileSync(path.join(SRC, "AppShell.jsx"), "utf8"), app = fs.readFileSync(path.join(SRC, "App.jsx"), "utf8"), gr = fs.readFileSync(path.join(SRC, "Guardrails.jsx"), "utf8");
ok(!/Quality Guardrails/.test(shell) && /\['guardrails', 'Integration 360 - Run'/.test(shell) && /\['integration360', 'Integration 360 - Design'/.test(shell) && !/hubbusiness/.test(shell) && !/hubbusiness/.test(app), "Quality Guardrails is Integration 360 - Run; the readiness page is Integration 360 - Design; the business view is not a separate item");
ok(/<Integration360Console t=\{t\} \/>/.test(gr) && /"Pipelines", "Overview"/.test(gr), "Integration 360 - Run opens on the console");
const store = {};
globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
globalThis.window = globalThis.window || { localStorage: globalThis.localStorage, addEventListener() {}, removeEventListener() {} };
const tog = renderToStaticMarkup(<HubViewToggle t={tLight} mode="business" onPick={() => {}} />);
ok(/Technical view/.test(tog) && /aria-selected="true"[^>]*>Business view/.test(tog), "the hub page's toggle offers both views");
store["cp360-hub-view"] = "business";
const asBusiness = renderToStaticMarkup(<HubDesign t={tLight} />);
ok(/Without a hub/.test(asBusiness) && /data-chapter-tab="appendix"/.test(asBusiness) && /Technical view/.test(asBusiness), "CP Integration Hub remembers the business view and shows it");
store["cp360-hub-view"] = "technical";
ok(!/data-chapter-tab=/.test(renderToStaticMarkup(<HubDesign t={tLight} />)), "and opens on the technical view otherwise");


console.log("-- error handling and quarantine: the design");
ok(CLASSES.map((c) => c.key).join() === "reject,hold,exception" && RULE.length === 4 && DECIDE.length === 4 && EXCEPTION_FLOW.length === 5 && EXCEPTION_NEEDS.length === 4, "three classes, four rules, four questions, a five-step exception flow, four design needs");
ok(DAY.length === 14 && DAY.every((r) => r.length === DAY_COLUMNS.length && ["reject", "hold"].includes(r[2])) && DAY.filter((r) => r[2] === "reject").length === 5 && DAY.filter((r) => r[2] === "hold").length === 9, "the accounting day: fourteen cases, five rejected whole, nine held by row, every row complete");
ok(EXCEPTIONS.length === 7 && EXCEPTIONS.every((r) => r.length === EXCEPTION_COLUMNS.length) && EXCEPTIONS.every((r) => /publishes|held at the gate|Loads and publishes/i.test(r[2])), "seven business exceptions, each complete, none quarantined: the row publishes as sent or is held at the gate as a guard");
const qz = renderToStaticMarkup(<HubBusiness t={tLight} initial={{ tab: "Error handling" }} />);
ok(/data-section="quarantine"/.test(qz) && /data-class="reject"/.test(qz) && /data-class="hold"/.test(qz) && /data-class="exception"/.test(qz) && /Reject the file, hold the row, or raise the exception/.test(qz) && (qz.match(/data-rule="reject"/g) || []).length === 5 && (qz.match(/data-rule="hold"/g) || []).length === 9 && /End-of-day positions/.test(qz) && /no FX rate|no rate for the currency/.test(qz) && /Trade booked to the wrong account/.test(qz) && /Prior-period handling/.test(qz) && /The option to resist/.test(qz) && /data-play="quarantine"/.test(qz), "the Error handling tab carries the plays and, below them, the design section: the three classes, the rules, the accounting day table, the business exceptions and what Integration 360 needs");
ok(!/testbbh|apps\.ocp|https?:\/\/|CPACC|PBDWHDBT|2483|\.internal|billing-sftp|SEI|BBH/.test(fs.readFileSync(path.join(SRC, "HubQuarantine.jsx"), "utf8")), "the quarantine section names no host, schema owner, link, port or house name");
const qh = renderToStaticMarkup(<HubQuarantine t={tLight} />);
ok(CORRECTION_KINDS.map((c) => c.key).join() === "redelivery,backfill,restatement" && CORRECTION_LAYERS.length === 7 && CORRECTION_LAYERS_COLUMNS.length === 4 && CORRECTION_RULES.length === 4 && CORRECTION_LAYERS.every((r) => r.length === 4),
  "the corrections design: three kinds, seven layers with four columns each, four rules");
ok(/data-section="corrections"/.test(qh) && /data-correction-kind="restatement"/.test(qh) && /SRC_BUSINESS_DATE/.test(qh) && /snapshot/.test(qh) && /REOPENED/.test(qh) && /CP_CORRECTION_LOG/.test(qh) && /Prior periods adjust, they do not rewind/.test(qh) && /Until the design lands/.test(qh),
  "the corrections section renders below the exceptions: the two dates on every row, the snapshot, the reopened date, the correction log, the prior-period rule and what Integration 360 does meanwhile");
if (BAD) { console.log(`\n${BAD} assertion(s) failed`); process.exit(1); }
console.log("\nhub-business assertions pass");
