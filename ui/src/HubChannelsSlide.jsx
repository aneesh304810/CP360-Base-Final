// The four channels as deployed: one card per channel; click one and its journey is drawn, station by station,
// with what each station does and what Integration 360 reads there. The inbound file channel is the live one:
// SEI's 44 daily files over SFTP, Momentum to the WebFS share, Airflow intake, the loader, dbt, IMDS and PBDW.
// No host, path, schema owner or credential belongs here.
import React, { useState } from "react";

const NAVY = "#10193b", TEAL = "#0e8f7e", BLUE = "#1168bd", AMBER = "#b8800f", MUTE = "#5c7c94", PURPLE = "#6d3ac0";

export const CHANNEL_DECK = [
  { id: "file", icon: "📄", name: "Inbound files", status: "live", who: "SEI → BBH", line: "44 files a day, one per interface, business date in the name",
    journey: [
      ["SEI delivery", "SEI's accounting platform writes the day's extracts: 44 files, pipe-delimited, header and trailer, the business date in each name.", "nothing yet: the file is outside the bank"],
      ["SFTP to BBH", "The files land on the bank's SFTP endpoint, on BBH infrastructure. Nothing opens them here.", "arrival time, from the share listing"],
      ["Momentum", "Momentum moves each file from the SFTP landing to the WebFS share the platform can read.", "a file seen on SFTP but not on WebFS is a transfer gap"],
      ["WebFS folder", "The landing folder the hub watches, mounted into the Airflow pods.", "the files present, against the 44 expected for the date"],
      ["Airflow intake", "The intake wrapper runs 9 PM to 7 AM ET, looks back 36 hours, takes each new file once and never a partial one.", "the DAG run, task by task, from the Airflow metadata database"],
      ["Ingestion", "The generic loader: a registry row, header and trailer checks, the RAW load, count reconciliation, archive. A bad file is quarantined with its code.", "FILE_REGISTRY: status, counts, error code and detail"],
      ["Transformation", "dbt on Oracle: staging views with the DQ flags, intermediate merges on keys, this business date only.", "run results per model and test; held rows by reason code"],
      ["IMDS and PBDW", "The marts: IMDS holding tables and the PBDW facts, the published shape consumers read.", "row counts per date against what was promised; the close of the date"],
    ] },
  { id: "event", icon: "⚡", name: "Events", status: "next", who: "SDC → hub", line: "one message per change, in order, as it happens",
    journey: [
      ["Source event", "A system publishes a change the moment it happens: an account opened, a trade booked, a position changed.", "the event id and sequence"],
      ["Listener", "The hub's listener receives it, checks the contract, records it, acknowledges.", "received, rejected or held, with the reason"],
      ["Event box", "Events for a date collect in order; a gap in the sequence is known before anything is built.", "gaps, lag and stalled sources"],
      ["Transformation", "The same dbt models, run on the events of the date instead of a file.", "run results, held rows"],
      ["IMDS and PBDW", "The same marts; a consumer cannot tell a file day from an event day.", "counts and the close"],
    ] },
  { id: "api", icon: "🔌", name: "APIs", status: "next", who: "caller → gateway", line: "a question asked and answered now",
    journey: [
      ["Caller", "A system or a screen asks for something: a balance, a position, a reference.", "who asked, for what"],
      ["CP API gateway", "One door: authentication, the contract from the schema registry, rate limits, the log.", "every call: status, latency, rejections"],
      ["Service", "The hub answers from the marts, or forwards to the platform that owns the answer.", "the answer's source and time"],
      ["Notification inbox", "A slow answer comes back later to the caller's inbox, with the correlation id.", "open submissions without a terminal status"],
    ] },
  { id: "out", icon: "📤", name: "Outbound", status: "next", who: "bank → SEI or any consumer", line: "any producer's data leaving, SFTP or API, with a status back",
    journey: [
      ["Producer", "IMDS, PBDW, Pivotal or any system at the bank with data to send, for a date, by contract.", "the producer ready: the date closed"],
      ["Outbound loader", "Builds the consumer's shape, validates it against the source, then sends a file by SFTP or calls the consumer's API. The hub supports both; the contract says which. SEI takes its API today.", "rows built and validated; sent or called, with the receipt or response"],
      ["Consumer", "SEI by its API, or any external system by file or API: a custodian, a regulator, a vendor. Receives, validates, answers.", "accepted and rejected rows, the reasons"],
      ["Status back", "A callback, a receipt file or the API's response closes the submission.", "submissions still open past the deadline; statuses late or never"],
    ] },
];


const T = (props) => <text fontFamily="inherit" {...props} />;
const Arr = ({ d, c = TEAL, dash }) => <path d={d} stroke={c} strokeWidth="1.6" fill="none" markerEnd={`url(#ch-${c === TEAL ? "t" : c === BLUE ? "b" : c === PURPLE ? "p" : "a"})`} strokeDasharray={dash ? "5 4" : undefined} />;
const Defs = () => (
  <defs>
    {[["t", TEAL], ["b", BLUE], ["p", PURPLE], ["a", AMBER]].map(([k, c]) => <marker key={k} id={`ch-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5 0 10z" fill={c} /></marker>)}
  </defs>);
const Node = ({ x, y, w, h = 44, t, s, c = TEAL, fill = "#fff", dash, big }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx="8" fill={fill} stroke={c} strokeWidth="1.5" strokeDasharray={dash ? "5 4" : undefined} />
    <T x={x + w / 2} y={y + (s ? 18 : h / 2 + 4)} fontSize={big ? 12.5 : 11} fontWeight="700" fill={fill === NAVY ? "#fff" : NAVY} textAnchor="middle">{t}</T>
    {s && <T x={x + w / 2} y={y + 32} fontSize="8.5" fill={fill === NAVY ? "#a9c1de" : c} textAnchor="middle">{s}</T>}
  </g>);
const Lane = ({ x, w, label, c }) => (
  <g><rect x={x} y={8} width={w} height={206} rx="10" fill={c} opacity="0.07" /><rect x={x} y={8} width={w} height={4} rx="2" fill={c} />
    <T x={x + 10} y={26} fontSize="8.5" fontWeight="800" fill={c} letterSpacing="1">{label}</T></g>);
const Lens = ({ x, w, items }) => (
  <g>
    <rect x={x} y={232} width={w} height={60} rx="8" fill={NAVY} />
    <T x={x + 12} y={250} fontSize="9" fontWeight="800" fill="#8fd3c6" letterSpacing="1">INTEGRATION 360 READS</T>
    {items.map(([ax, l], i) => <g key={i}><path d={`M${ax} 214 V 232`} stroke="#8fd3c6" strokeWidth="1.2" strokeDasharray="2 3" fill="none" /><T x={ax} y={270} fontSize="8.5" fill="#fff" textAnchor="middle">{l[0]}</T><T x={ax} y={282} fontSize="8" fill="#a9c1de" textAnchor="middle">{l[1]}</T></g>)}
  </g>);

/** The live channel: 44 files from SEI to the marts, with the two hand-offs outside the hub drawn as they are. */
export function FileJourney() {
  return (
    <svg viewBox="0 0 1000 300" width="100%" style={{ display: "block" }} role="img" aria-label="Inbound files: SEI writes 44 files, SFTP to BBH, Momentum to the WebFS share, Airflow intake, the loader to RAW, dbt to staging and intermediate, the IMDS and PBDW marts">
      <Defs />
      <Lane x={6} w={318} label="DELIVERY · OUTSIDE THE HUB" c={BLUE} />
      <Lane x={332} w={318} label="THE HUB · AIRFLOW AND THE LOADER" c={TEAL} />
      <Lane x={658} w={336} label="MODELS AND MARTS · DBT ON ORACLE" c={PURPLE} />
      <Node x={16} y={92} w={92} t="SEI" s="accounting · 44 files" c={BLUE} fill="#eaf2fb" />
      <g>{[0, 1, 2].map((i) => <rect key={i} x={22 + i * 3} y={150 + i * 3} width={30} height={22} rx="3" fill="#fff" stroke={BLUE} />)}<T x={40} y={190} fontSize="8" fill={BLUE} textAnchor="middle">.out · header, trailer</T><T x={40} y={200} fontSize="8" fill={BLUE} textAnchor="middle">date in the name</T></g>
      <Arr d="M108 114 H 130" c={BLUE} />
      <Node x={132} y={92} w={84} t="SFTP" s="BBH infrastructure" c={BLUE} fill="#eaf2fb" />
      <Arr d="M216 114 H 238" c={BLUE} />
      <Node x={240} y={92} w={76} t="Momentum" s="moves the file" c={BLUE} fill="#eaf2fb" />
      <Arr d="M316 114 H 340" c={BLUE} />
      <Node x={342} y={92} w={82} t="WebFS" s="landing share" c={TEAL} fill="#e6f4f2" />
      <Arr d="M424 114 H 446" />
      <Node x={448} y={56} w={92} h={40} t="Airflow intake" s="9 PM–7 AM · 36 h look-back" c={TEAL} fill="#e6f4f2" />
      <Node x={448} y={120} w={92} h={40} t="Loader" s="validate · reconcile" c={TEAL} fill="#e6f4f2" />
      <Arr d="M494 96 V 118" />
      <Arr d="M540 140 H 562" />
      <Node x={564} y={120} w={78} h={40} t="RAW" s="38 tables" c={TEAL} fill="#e6f4f2" />
      <Node x={564} y={172} w={78} h={30} t="Archive" c={TEAL} fill="#fff" dash />
      <Node x={448} y={172} w={92} h={30} t="Quarantine" c={AMBER} fill="#fff6e5" />
      <Arr d="M494 160 V 170" c={AMBER} />
      <Arr d="M603 160 V 170" dash />
      <rect x={342} y={150} width={82} height={52} rx="6" fill="#fff" stroke={TEAL} strokeDasharray="3 3" /><T x={383} y={168} fontSize="8.5" fontWeight="700" fill={NAVY} textAnchor="middle">FILE_REGISTRY</T><T x={383} y={181} fontSize="7.5" fill={MUTE} textAnchor="middle">one row per file</T><T x={383} y={193} fontSize="7.5" fill={MUTE} textAnchor="middle">status · counts · code</T>
      <Arr d="M642 140 H 664" c={PURPLE} />
      <Node x={666} y={120} w={82} h={40} t="Staging" s="views · DQ flags" c={PURPLE} fill="#f2eefa" />
      <Arr d="M748 140 H 770" c={PURPLE} />
      <Node x={772} y={120} w={82} h={40} t="Intermediate" s="merge on keys" c={PURPLE} fill="#f2eefa" />
      <Arr d="M854 132 L 886 92" c={PURPLE} />
      <Arr d="M854 148 L 886 188" c={PURPLE} />
      <Node x={888} y={66} w={96} h={40} t="IMDS" s="holding tables" c={PURPLE} fill={NAVY} />
      <Node x={888} y={168} w={96} h={40} t="PBDW" s="facts" c={PURPLE} fill={NAVY} />
      <Node x={666} y={172} w={82} h={30} t="Held rows" c={AMBER} fill="#fff6e5" />
      <Arr d="M707 160 V 170" c={AMBER} />
      <T x={494} y={48} fontSize="8" fill={MUTE} textAnchor="middle">one business date at a time</T>
      <T x={813} y={112} fontSize="8" fill={MUTE} textAnchor="middle">this business date only</T>
      <Lens x={6} w={988} items={[[175, ["arrival on the share", "late, missing, never"]], [383, ["registry row", "status, counts, error code"]], [494, ["DAG run", "task by task, its log"]], [603, ["RAW counts", "file vs trailer vs RAW"]], [707, ["held rows", "by reason code, to the file row"]], [813, ["run results", "model and test, per date"]], [936, ["close of the date", "counts promised vs published"]]]} />
    </svg>);
}

/** The event channel, as the Event 360 design has it: notify-then-pull, markers, idempotency, the same marts. */
export function EventJourney() {
  return (
    <svg viewBox="0 0 1000 300" width="100%" style={{ display: "block" }} role="img" aria-label="Events: SWP to Snowflake, SDC Event Hub topics, the BBH listener gating on the micro-batch markers, staged keys, the consumer pulling current state from the custom views, Stage 1, Stage 2, IMDS and PBDW">
      <Defs />
      <Lane x={6} w={318} label="SEI · SOURCE AND EVENT HUB" c={BLUE} />
      <Lane x={332} w={318} label="THE HUB · LISTENER AND PULL" c={TEAL} />
      <Lane x={658} w={336} label="STAGES AND MARTS" c={PURPLE} />
      <Node x={16} y={92} w={80} t="SWP" s="OCI · accounting" c={BLUE} fill="#eaf2fb" />
      <Arr d="M96 114 H 118" c={BLUE} />
      <Node x={120} y={92} w={88} t="Snowflake" s="SDC intake" c={BLUE} fill="#eaf2fb" />
      <Arr d="M208 104 L 232 72" c={BLUE} />
      <Arr d="M208 124 L 232 164" c={BLUE} />
      <Node x={234} y={48} w={84} h={46} t="Event Hub" s="5 topics · 105 events" c={BLUE} fill="#eaf2fb" />
      <Node x={234} y={150} w={84} h={46} t="Custom views" s="~43 · current state" c={BLUE} fill="#eaf2fb" />
      <T x={276} y={110} fontSize="7.5" fill={BLUE} textAnchor="middle">Start 1000 … End 1001</T>
      <T x={276} y={120} fontSize="7.5" fill={BLUE} textAnchor="middle">per micro-batch</T>
      <Arr d="M318 71 H 340" />
      <Node x={342} y={48} w={92} h={46} t="Listener" s="waits for both markers" c={TEAL} fill="#e6f4f2" />
      <Arr d="M434 71 H 456" />
      <Node x={458} y={48} w={92} h={46} t="Event box" s="keys · once per key" c={TEAL} fill="#e6f4f2" />
      <Arr d="M504 94 V 118" />
      <Node x={458} y={120} w={92} h={46} t="Consumer" s="pulls current state" c={TEAL} fill="#e6f4f2" />
      <Arr d="M318 173 H 456" dash />
      <T x={388} y={168} fontSize="7.5" fill={MUTE} textAnchor="middle">read the view, never a base table</T>
      <Node x={342} y={120} w={92} h={30} t="Airflow" s="" c={TEAL} fill="#fff" dash />
      <Arr d="M434 135 H 456" dash />
      <Node x={458} y={176} w={92} h={30} t="Gap · stalled" c={AMBER} fill="#fff6e5" />
      <Arr d="M504 166 V 174" c={AMBER} />
      <Arr d="M550 143 H 572" c={PURPLE} />
      <Node x={574} y={120} w={70} h={46} t="Stage 1" s="bronze" c={PURPLE} fill="#f2eefa" />
      <Arr d="M644 143 H 664" c={PURPLE} />
      <Node x={666} y={120} w={82} h={46} t="Stage 2" s="silver · DQ flags" c={PURPLE} fill="#f2eefa" />
      <Arr d="M748 143 H 770" c={PURPLE} />
      <Node x={772} y={120} w={82} h={46} t="Same models" s="dbt · this date" c={PURPLE} fill="#f2eefa" />
      <Arr d="M854 132 L 886 92" c={PURPLE} />
      <Arr d="M854 154 L 886 188" c={PURPLE} />
      <Node x={888} y={66} w={96} h={40} t="IMDS" s="holding tables" c={PURPLE} fill={NAVY} />
      <Node x={888} y={168} w={96} h={40} t="PBDW" s="facts" c={PURPLE} fill={NAVY} />
      <T x={813} y={190} fontSize="8" fill={MUTE} textAnchor="middle">a consumer cannot tell a file day from an event day</T>
      <Lens x={6} w={988} items={[[276, ["events per topic", "ids and sequence"]], [388, ["markers", "both arrived, or stalled"]], [504, ["box per date", "gaps, lag, once per key"]], [609, ["pull", "rows pulled vs keys"]], [707, ["held rows", "by reason code"]], [813, ["run results", "model and test"]], [936, ["close of the date", "counts promised vs published"]]]} />
    </svg>);
}

/** The API channel, as the hub design has it: one gateway, the schema registry, a status for every submission. */
export function ApiJourney() {
  return (
    <svg viewBox="0 0 1000 300" width="100%" style={{ display: "block" }} role="img" aria-label="APIs: a caller, the CP API gateway with the schema registry, validation, the service answering from the marts or forwarding, the notification inbox for slow answers">
      <Defs />
      <Lane x={6} w={200} label="CALLER" c={BLUE} />
      <Lane x={214} w={500} label="THE HUB · CP API GATEWAY" c={TEAL} />
      <Lane x={722} w={272} label="WHO ANSWERS" c={PURPLE} />
      <Node x={20} y={92} w={88} t="System" s="or a screen" c={BLUE} fill="#eaf2fb" />
      <Node x={20} y={156} w={88} h={40} t="Inbox" s="slow answers" c={BLUE} fill="#eaf2fb" dash />
      <Arr d="M108 114 H 228" c={BLUE} />
      <T x={168} y={108} fontSize="7.5" fill={BLUE} textAnchor="middle">correlation id</T>
      <Node x={230} y={92} w={96} t="Authenticate" s="who, entitled to what" c={TEAL} fill="#e6f4f2" />
      <Arr d="M326 114 H 348" />
      <Node x={350} y={92} w={96} t="Contract" s="schema registry" c={TEAL} fill="#e6f4f2" />
      <Arr d="M446 114 H 468" />
      <Node x={470} y={92} w={96} t="Validate" s="fields and types" c={TEAL} fill="#e6f4f2" />
      <Arr d="M566 114 H 588" />
      <Node x={590} y={92} w={110} t="Submission" s="a status, always" c={TEAL} fill="#e6f4f2" />
      <Node x={350} y={160} w={96} h={30} t="Rejected" c={AMBER} fill="#fff6e5" />
      <Arr d="M398 136 V 158" c={AMBER} />
      <Node x={470} y={160} w={96} h={30} t="Rate limit" c={AMBER} fill="#fff6e5" />
      <Arr d="M518 136 V 158" c={AMBER} />
      <rect x={230} y={56} width={470} height={14} rx="4" fill={NAVY} opacity="0.85" /><T x={465} y={66.5} fontSize="8" fill="#fff" textAnchor="middle">every call logged: who · what · status · latency</T>
      <Arr d="M700 104 L 734 72" c={PURPLE} />
      <Arr d="M700 124 L 734 160" c={PURPLE} />
      <Node x={736} y={50} w={110} h={44} t="The marts" s="IMDS · PBDW" c={PURPLE} fill={NAVY} />
      <Node x={736} y={140} w={110} h={44} t="Owning platform" s="forwarded, answered later" c={PURPLE} fill="#f2eefa" />
      <Arr d="M846 72 H 870" c={PURPLE} />
      <Node x={872} y={50} w={112} h={44} t="Answer now" s="from the published shape" c={PURPLE} fill="#f2eefa" />
      <Arr d="M846 162 H 870" c={PURPLE} dash />
      <Node x={872} y={140} w={112} h={44} t="Callback" s="status to the inbox" c={PURPLE} fill="#f2eefa" dash />
      <Arr d="M928 184 C 928 208, 64 208, 64 196" c={PURPLE} dash />
      <Lens x={6} w={988} items={[[64, ["open submissions", "no terminal status"]], [278, ["who asked", "rejections"]], [398, ["contract version", "drift"]], [645, ["every call", "status, latency, p95"]], [791, ["answer source", "mart or forwarded"]], [928, ["callbacks due", "late, never"]]]} />
    </svg>);
}

/** The outbound channel, as the hub design has it: any producer at the bank, one loader, any consumer, by file or by API. */
export function OutJourney() {
  return (
    <svg viewBox="0 0 1000 300" width="100%" style={{ display: "block" }} role="img" aria-label="Outbound: producers at the bank such as IMDS, PBDW and Pivotal hand a dataset to the outbound loader, which builds it by the consumer's contract and sends it by SFTP or calls the consumer's API; SEI or any external consumer answers with a status that closes the submission">
      <Defs />
      <Lane x={6} w={250} label="PRODUCERS · ANY SYSTEM AT THE BANK" c={PURPLE} />
      <Lane x={264} w={410} label="THE HUB · OUTBOUND LOADER" c={TEAL} />
      <Lane x={682} w={312} label="CONSUMERS · SEI OR ANY EXTERNAL SYSTEM" c={BLUE} />
      <Node x={16} y={40} w={92} h={34} t="IMDS" s="holding tables" c={PURPLE} fill={NAVY} />
      <Node x={16} y={84} w={92} h={34} t="PBDW" s="facts" c={PURPLE} fill={NAVY} />
      <Node x={16} y={128} w={92} h={34} t="Pivotal" s="" c={PURPLE} fill="#f2eefa" />
      <Node x={16} y={172} w={92} h={34} t="Any producer" s="with data to send" c={PURPLE} fill="#fff" dash />
      {[57, 101, 145, 189].map((y) => <Arr key={y} d={`M108 ${y} C 130 ${y}, 136 118, 158 118`} c={PURPLE} />)}
      <Node x={160} y={96} w={86} h={44} t="Dataset" s="a date, a contract" c={PURPLE} fill="#f2eefa" />
      <Node x={160} y={160} w={86} h={30} t="Not ready · wait" c={AMBER} fill="#fff6e5" />
      <Arr d="M203 140 V 158" c={AMBER} />
      <Arr d="M246 118 H 274" />
      <Node x={276} y={96} w={96} h={44} t="Build" s="the consumer's shape" c={TEAL} fill="#e6f4f2" />
      <Arr d="M372 118 H 394" />
      <Node x={396} y={96} w={96} h={44} t="Validate" s="counts and contract" c={TEAL} fill="#e6f4f2" />
      <Node x={396} y={160} w={96} h={30} t="Rows ≠ source" c={AMBER} fill="#fff6e5" />
      <Arr d="M444 140 V 158" c={AMBER} />
      <Arr d="M492 108 L 522 72" />
      <Arr d="M492 128 L 522 164" />
      <Node x={524} y={48} w={92} h={44} t="Send a file" s="SFTP · receipt kept" c={TEAL} fill="#e6f4f2" />
      <Node x={524} y={142} w={92} h={44} t="Call an API" s="its endpoint" c={TEAL} fill="#e6f4f2" />
      <T x={570} y={118} fontSize="8" fill={MUTE} textAnchor="middle">the contract picks the route</T>
      <Node x={276} y={176} w={100} h={28} t="Submission" s="" c={TEAL} fill="#fff" dash />
      <T x={326} y={214} fontSize="7.5" fill={MUTE} textAnchor="middle">open until a status comes back</T>
      <Arr d="M616 70 H 696" c={BLUE} />
      <Arr d="M616 158 C 650 158, 660 76, 696 76" c={BLUE} />
      <Arr d="M616 164 H 696" c={BLUE} />
      <Node x={698} y={48} w={100} h={44} t="External system" s="custodian · regulator" c={BLUE} fill="#eaf2fb" />
      <Node x={698} y={142} w={100} h={44} t="SEI" s="its API today" c={BLUE} fill="#eaf2fb" />
      <Arr d="M798 70 L 830 92" c={BLUE} />
      <Arr d="M798 164 L 830 142" c={BLUE} />
      <Node x={832} y={96} w={74} h={44} t="Receives" s="validates" c={BLUE} fill="#eaf2fb" />
      <Arr d="M906 108 L 930 84" c={BLUE} />
      <Arr d="M906 128 L 930 152" c={BLUE} />
      <Node x={930} y={56} w={62} h={34} t="Accepted" s="counts" c={BLUE} fill="#eaf2fb" />
      <Node x={930} y={146} w={62} h={34} t="Rejected" s="reasons" c={AMBER} fill="#fff6e5" />
      <path d="M961 180 C 961 224, 420 232, 378 192" stroke={BLUE} strokeWidth="1.4" fill="none" strokeDasharray="5 4" markerEnd="url(#ch-b)" />
      <path d="M961 90 V 146" stroke={BLUE} strokeWidth="1" strokeDasharray="2 3" fill="none" />
      <T x={700} y={210} fontSize="7.5" fill={MUTE} textAnchor="middle">status back: a callback, a receipt file, or the API's response</T>
      <Lens x={6} w={988} items={[[62, ["producer ready", "the date closed"]], [203, ["dataset", "rows for the date"]], [326, ["open submissions", "past the deadline"]], [444, ["validated", "rows vs source, contract"]], [570, ["sent · called", "receipt, response, time"]], [748, ["consumer", "which, by which route"]], [870, ["its answer", "accepted, rejected, reasons"]], [961, ["status", "late, never"]]]} />
    </svg>);
}

export const CHANNELS_SLIDE = { key: "channels", chapter: "appendix", kicker: "The four channels, as deployed", title: "Four channels, one hub: click a channel",
  line: "Inbound files are live: SEI's 44 daily files, SFTP to the bank, Momentum to the WebFS share, Airflow, the loader, dbt, IMDS and PBDW. Events, APIs and outbound, to SEI or any external consumer by file or by API, follow on the same hub." };

export function ChannelsDeck({ t, initial }) {
  const border = t.border || "#d9dee3", sub = t.sub || "#4a5560", text = t.text || "#1a1a1a", panel = t.panel || "#fff";
  const [open, setOpen] = useState(CHANNEL_DECK.some((c) => c.id === initial) ? initial : "file");
  const C = CHANNEL_DECK.find((c) => c.id === open);
  const n = C.journey.length;
  return (
    <div data-channel-open={C.id}>
      <div role="tablist" aria-label="channels" style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0,1fr))", gap: 10 }}>
        {CHANNEL_DECK.map((c) => { const on = c.id === C.id; return (
          <div key={c.id} role="tab" aria-selected={on} tabIndex={0} onClick={() => setOpen(c.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setOpen(c.id); }}
            style={{ cursor: "pointer", border: `2px solid ${on ? NAVY : border}`, borderRadius: 10, padding: "12px 14px", background: on ? NAVY : panel, color: on ? "#fff" : text, display: "flex", gap: 12, alignItems: "center" }}>
            <div style={{ width: 38, height: 38, borderRadius: 10, background: on ? "#ffffff22" : "#eef2f7", display: "grid", placeItems: "center", fontSize: 18, flex: "0 0 auto" }}>{c.icon}</div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}><b style={{ fontSize: 13.5 }}>{c.name}</b>
                <span style={{ fontSize: 9.5, fontWeight: 800, letterSpacing: 0.5, padding: "2px 7px", borderRadius: 999, background: c.status === "live" ? TEAL : (on ? "#ffffff33" : "#eef2f7"), color: c.status === "live" ? "#fff" : (on ? "#fff" : AMBER) }}>{c.status === "live" ? "LIVE" : "NEXT"}</span></div>
              <div style={{ fontSize: 10.5, color: on ? "#a9c1de" : sub, marginTop: 2 }}>{c.who} · {c.line}</div>
            </div>
          </div>); })}
      </div>
      <div style={{ marginTop: 12, border: `1px solid ${border}`, borderRadius: 12, padding: 8, background: "#fff" }}>
        {C.id === "file" && <FileJourney />}
        {C.id === "event" && <EventJourney />}
        {C.id === "api" && <ApiJourney />}
        {C.id === "out" && <OutJourney />}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${n}, minmax(0,1fr))`, gap: 6, marginTop: 8 }}>
        {C.journey.map(([name, , sees], k) => (
          <div key={name} data-station={k + 1} style={{ fontSize: 10, color: MUTE, lineHeight: 1.35, padding: "4px 6px", borderLeft: `3px solid ${TEAL}` }}><b style={{ color: text }}>{k + 1} · {name}</b><br />{sees}</div>))}
      </div>
      {C.id === "file" && (
        <div style={{ marginTop: 10, display: "flex", gap: 16, fontSize: 10.5, color: sub, alignItems: "center", flexWrap: "wrap" }}>
          <span><span style={{ display: "inline-block", width: 10, height: 10, background: BLUE, borderRadius: 2, marginRight: 5, verticalAlign: -1 }} />delivery: outside the hub, watched</span>
          <span><span style={{ display: "inline-block", width: 10, height: 10, background: TEAL, borderRadius: 2, marginRight: 5, verticalAlign: -1 }} />the hub: Airflow and the loader</span>
          <span><span style={{ display: "inline-block", width: 10, height: 10, background: PURPLE, borderRadius: 2, marginRight: 5, verticalAlign: -1 }} />the models and the marts</span>
          <span style={{ marginLeft: "auto" }}>One file, one registry row, one business date: the same key from the SFTP listing to the mart.</span>
        </div>)}
    </div>);
}
