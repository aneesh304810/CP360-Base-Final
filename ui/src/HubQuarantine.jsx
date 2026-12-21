// Error handling and quarantine, the design: when a file is rejected whole, when
// a row is held, and when a value is right by the pipeline's rules but wrong
// by the business's, so the platform has to correct it. Told through the
// accounting day. Pure data plus one component; nothing here is a host, an
// account, a client or a credential.
import React from "react";

const NAVY = "#10193b", TEAL = "#0e8f7e", RED = "#cc3344", AMBER = "#e0a13d", MUTE = "#5c7c94", VIOLET = "#6d3ac0";
const MONO = "ui-monospace, Menlo, monospace";

/* ---- the three classes ---- */
export const CLASSES = [
  { key: "reject", name: "Reject the file", colour: RED, when: "The file itself cannot be trusted, or the set only means something whole.", examples: "header or trailer mismatch · empty file · a position snapshot short of accounts · a fee total out of range", does: "Nothing loads. The whole file is quarantined with one code, or held at the gate with its control total.", fix: "The provider resends, or the upstream cause is fixed and the file is reprocessed." },
  { key: "hold", name: "Hold the row", colour: AMBER, when: "The row is real but its context is missing: a reference, a rate, a mapping, a later amendment.", examples: "no FX rate for a currency · account not yet loaded · unknown corporate action code · duplicate from an amendment", does: "The row stays in staging marked FAIL with its reasons, by registry id and row number. The rest flow. Nothing is dropped.", fix: "Reference data, a mapping or a later delivery lands; the held rows replay without a reload." },
  { key: "exception", name: "Raise the exception", colour: VIOLET, when: "The row is complete, valid and wrong: the platform booked it that way.", examples: "trade on the wrong account · stale price · corporate action on wrong terms · mis-keyed fee schedule", does: "The row loads and publishes as sent. An exception is opened against it with evidence, an owner and a due date. The hub never edits a value.", fix: "The business corrects it on the platform; the correction arrives as an amendment or reversal and closes the exception." },
];

/* ---- the rule and how to decide ---- */
export const RULE = [
  ["File boundary: all or none", "Structure, counts and emptiness are checked before any row loads. Fail and the whole file is quarantined with one code. Pass and RAW gets every row in one commit."],
  ["Inside the date: hold rows, never drop them", "Staging marks each row PASS or FAIL with its reasons. PASS rows go forward, FAIL rows stay visible and replayable. Nothing is invented and nothing is silently lost."],
  ["Reconcile promised against loaded", "Rows promised by the trailer, loaded to RAW, passed to intermediate, published. Any gap is a number on the page, not a surprise."],
  ["The date closes only when complete", "An accounting date stays open while any expected file is missing, any accounting row is held, or any balanced set does not balance. Non-accounting feeds publish what passed and carry holds forward, visibly."],
];
export const DECIDE = [
  ["Structure or content?", "A failure in the file's structure fails the file. A failure in a row's content holds the row."],
  ["Does the set only mean something whole?", "Balanced sets and snapshots wait for the date close. Attribute feeds publish what passed."],
  ["Who fixes it?", "If the provider must resend, reject the file. If reference data or a mapping fixes it, hold the row. If the business must re-book, raise the exception."],
  ["Can the consumer tell a partial from a whole?", "If not, the gate must do it for them."],
];

/* ---- the accounting day, file by file ---- */
export const DAY_COLUMNS = ["Interface", "What goes wrong", "Rule", "Where it is caught", "What happens to the data", "What the controller sees", "What fixes it", "Date closes?"];
export const DAY = [
  ["Any file", "Header does not match the RAW table, trailer count disagrees with the rows, file empty", "reject", "Loader, before any row loads", "Whole file quarantined with one code; nothing in RAW", "File quarantined, the code, the count mismatch", "Provider resends", "No, until the file is in"],
  ["End-of-day positions", "100 of 48,000 accounts missing from the snapshot", "reject", "Loader reconciliation, rows promised against rows loaded", "File held; no partial snapshot published", "Positions short by 100, which accounts", "Provider resends the complete snapshot", "No"],
  ["End-of-day positions", "8 positions reference accounts not yet in the account dimension", "hold", "Staging DQ, required key check", "8 rows held with the reason; the rest flow", "8 held, the account ids, a warning", "Account feed lands, rows replay", "Waits for the 8 if positions are the accounting output"],
  ["Cash activities", "3 of 15,204 balances have no FX rate for one currency", "hold", "Intermediate, FX enrichment join", "3 rows held as no rate for the currency on the date; 15,201 publish", "3 held, the accounts and the currency", "FX rate arrives, rows replay", "No, until the 3 replay"],
  ["Transaction headers and details", "Header rows without detail rows, or details without a header", "reject", "Intermediate, header to detail match, per transaction", "Unmatched transactions held as a set; matched ones flow", "Transactions incomplete, which ids", "Provider resends the missing side", "No"],
  ["Transaction headers", "Transaction references an account opened the same day, not yet loaded", "hold", "Intermediate, account join", "Transaction held as account not found, counted", "Held transactions by account", "Account row lands, replay", "No, until replayed"],
  ["Fee accrual", "Daily total 412 percent above the 30-day baseline; 47 accounts inflated by a mis-keyed schedule", "reject", "Monitoring on the published total", "Whole file held; billing sees nothing", "Total against baseline, the 47 accounts", "Fee schedule corrected upstream, file reprocessed", "No"],
  ["Fee accrual", "One account's rate missing", "hold", "Staging DQ", "One row held; the rest accrue", "1 held, the account", "Rate added, replay", "No, until replayed"],
  ["Tax lots", "Cost basis null on a handful of lots", "hold", "Staging DQ, required field", "Lots held with reason; the rest flow", "Held lots by portfolio", "Provider correction or reference fix", "Yes if positions and cash are whole; gains reporting waits"],
  ["Corporate actions", "3 rows carry an action code the mapping does not know", "hold", "Staging, accepted-values check", "3 held as not in the accepted set; 3,117 flow", "3 held, the new code", "Data owner adds the mapping under change control", "Yes, non-accounting"],
  ["Accounts", "12 account numbers duplicated by a mid-day amendment", "hold", "dbt uniqueness test on the merge key", "Both rows of each pair held; the model does not publish until resolved", "12 pairs, the amendment sequence", "Dedupe key extended to the sequence", "Yes, non-accounting; dependent joins carry forward"],
  ["Reference data", "Code table missing a value other feeds use", "hold", "Wherever the lookup fails", "Dependent rows held as code not found", "Count of dependents per missing code", "Reference loaded, dependents replay", "Depends on which dependents are accounting rows"],
  ["Outbound fee file", "Loader cannot deliver; nothing submitted", "reject", "Outbound task", "8,900 rows stay registered and unsent", "Submission with no status, its age", "Endpoint fixed, resubmit the same file", "Inbound unaffected; outbound stays open"],
  ["Outbound submission", "Provider accepts 1,180 rows, rejects 60", "hold", "Status callback and poll", "60 rejected rows held with the provider's reason", "Partially processed, the 60", "Rows corrected, resubmitted", "Outbound open until resolved"],
];

/* ---- business exceptions ---- */
export const EXCEPTION_FLOW = [
  ["Detect", "The hub cannot know a trade is on the wrong account, but it can see the signs: a variance against yesterday or the custodian, a value outside its usual range, a reconciliation break, a control total that moved. Variance 360 and Recon 360 are the detectors; a controller can also raise one by hand."],
  ["Raise", "An exception is opened against the row and the business date with the evidence attached: the file, the registry id, the row number, the value, the comparison that flagged it. It gets an owner and a due date."],
  ["Correct on the platform", "Operations or the business fix it at source: re-book the trade, correct the price, re-run the corporate action, fix the fee schedule."],
  ["The correction arrives", "The next file or event carries the amendment with the same keys and a later sequence, or a reversal and a re-book. The hub loads it like any other row."],
  ["Match and close", "The hub matches the arriving correction to the open exception and closes it, recording when the books were right again. No correction by the due date, and the exception ages and shows red."],
];
export const EXCEPTION_COLUMNS = ["Business exception", "How the hub notices", "What the hub does with the row", "Who corrects, where", "How the correction comes back", "Closed when"];
export const EXCEPTIONS = [
  ["Trade booked to the wrong account", "Recon break against the custodian; position variance on two accounts", "Loads and publishes as sent; exception on both accounts", "Operations re-books the trade on the platform", "Reversal plus a new transaction, later sequence", "Both positions reconcile"],
  ["Wrong or stale price in the valuation", "Valuation outside the instrument's usual range; variance against the prior day", "Publishes; exception on the instrument and every position holding it", "Pricing team corrects the price on the platform", "Revised positions file, or an intraday revaluation event", "Variance back within range"],
  ["Corporate action applied on wrong terms", "Quantity change does not match the announced ratio", "Publishes; exception on the action and affected accounts", "Corporate actions team reverses and re-applies", "Reversal and re-application events", "Quantities match the terms"],
  ["Fee schedule mis-keyed", "Accrual total spikes against the baseline", "File held at the gate as a guard; exception raised for the business", "Fee team corrects the schedule on the platform", "Corrected accrual file for the date", "Total within baseline, file reprocessed"],
  ["Cash movement posted to the wrong currency account", "Cash reconciliation break; a balance in a currency the account never held", "Publishes; exception on the account and the movement", "Operations corrects the posting", "Reversal and re-post", "Cash reconciles"],
  ["Tax lot opened with the wrong cost basis", "Realised gain out of line with the trade price", "Publishes; exception on the lot", "Tax lot adjusted on the platform", "Amended lot row, later sequence", "Lot matches the trade"],
  ["Account attribute wrong, such as disposition method", "Compare against the onboarding record", "Publishes; exception, non-accounting", "Client service corrects the account", "Amended account row", "Attribute matches"],
];
export const EXCEPTION_NEEDS = [
  ["Exception register", "In Integration 360, with the same keys the held rows use, so an exception, a held row and a corrected row can be joined."],
  ["Amendment awareness", "A later sequence for the same key updates, a reversal nets, and the hub records which exception each one closed. The duplicate-account case is the same mechanism."],
  ["Ageing and ownership", "On the page, so an exception nobody corrected is as visible as a failed file."],
  ["Prior-period handling", "A correction for a closed date posts as an adjustment on the day it arrives, linked to the original date, never by reopening and rewriting the closed date."],
];

// ---- Corrections, backfills and restatements: what the orchestrator and the models do today, and what the design asks of them
export const CORRECTION_KINDS = [
  { key: "redelivery", name: "Technical re-delivery", colour: VIOLET, when: "A file was quarantined or failed and the sender drops a corrected file for the same business date.",
    today: "The loader resets the registry row to RECEIVED, counts a retry and reloads; Airflow runs it as an ordinary task; dbt rebuilds the date. The old error code is overwritten.",
    design: "Keep it, but version it: the registry keeps every attempt (a LOAD_VERSION per FILE_NAME and BUSINESS_DATE, the superseded row kept with its error), and RAW rows carry the version through FILE_REGISTRY_ID so stage 2 can say which load a row came from." },
  { key: "backfill", name: "Backfill of a date", colour: AMBER, when: "A date is run again days later: a missed delivery, a fix in a model, a failed run cleared.",
    today: "An Airflow backfill or manual run for the old logical date; dbt builds that business date again and the merge updates rows in place. Nothing records why.",
    design: "A correction run is a declared run: dag_run.conf carries business_date, mode: correction, reason and ticket; the run id says backfill. DATE_CONTROL reopens the date (REOPENED, CORRECTION_COUNT, LAST_CORRECTION_TS) and closes it again only when the rerun reconciles." },
  { key: "restatement", name: "Business restatement", colour: TEAL, when: "A value was booked wrong on day 1 and corrected on the platform days later; the correction arrives inside a later day's normal file.",
    today: "Nothing marks it. The later file archives cleanly, dbt merges by key, the day 1 row is overwritten and the old value is gone. Only an UPD_DATE later than the row's own date remains, where the model sets one.",
    design: "Two dates on every row and a snapshot behind every current-state table, so a restatement is a fact the data states, not a guess an observer makes." },
];
export const CORRECTION_LAYERS_COLUMNS = ["Layer", "What it does today", "What the design asks", "What Integration 360 reads from it"];
export const CORRECTION_LAYERS = [
  ["File loader and registry", "One row per file and date; a corrected file overwrites it; RETRY_COUNT is the only trace.", "LOAD_VERSION per file and date; the superseded row kept; a RELOAD_REQUESTED state for a controlled reload of an archived date, never a silent duplicate load.", "Which file was re-delivered, which version is live, what the earlier version failed with."],
  ["Airflow", "Scheduled runs per logical date; backfill__ and manual__ run ids; conf carries the business date.", "A correction DAG, or params on the ingestion DAG: mode (scheduled, correction, backfill), reason, ticket, the dates touched. It writes to DATE_CONTROL and posts its outcome to Integration 360 like any run.", "Run mode and reason per run; which dates a correction run touched; the rerun against the first run."],
  ["dbt models", "Incremental merge on business keys: the latest row wins, the previous value is lost; UPD_DATE on some tables.", "Every model row stamps SRC_BUSINESS_DATE (the file the value came in) beside EFFECTIVE_DATE (the date the value belongs to), plus LOAD_RUN_ID and UPD_DATE; a dbt snapshot (SCD2) on every current-state table: positions, lots, trades, entities, balances, accruals.", "A restatement is SRC_BUSINESS_DATE later than EFFECTIVE_DATE: counted per table and per earlier date, with the before and after kept in the snapshot."],
  ["dbt tests", "Not null, accepted values, relationships per model.", "A restatement test per current-state table that warns when today's load rewrote earlier dates, with the count; an accounting test that fails when a closed accounting date is rewritten without a correction run.", "The test result with its count is the same finding the page already shows for any test."],
  ["Date control", "PENDING, triggered, complete; one ingestion and one transformation run id per date.", "REOPENED state; CORRECTION_COUNT; LAST_CORRECTION_TS; the correction run ids kept beside the first ones; a closed accounting date reopens only through a correction run.", "Whether a date was reopened, by which run, and whether it closed again."],
  ["Correction log", "None.", "A CP_CORRECTION_LOG table in the hub, written by the snapshot diff after each load: business date, effective date, table, business key, the columns that changed, before and after, source file, run id, reason. Values stay in the hub.", "Counts, dates, tables, columns changed and the files that carried them; never the values, which the console's rules forbid."],
  ["Consumers", "Receive the rewritten row with no sign it was rewritten.", "RESTATED flag and RESTATED_FROM_DATE on published rows, and a restatement feed per business date, so reporting can re-run the affected dates on purpose.", "Which published dates carry restated rows, to show against the date they were first published."],
];
export const CORRECTION_RULES = [
  ["Never overwrite silently", "A correction that reaches a table leaves a trace the table itself states: a version on the file, two dates on the row, a snapshot behind the table. An observer should read corrections, not infer them."],
  ["Declare the correction run", "A rerun of a closed date is a decision somebody made for a reason. It carries the reason and the ticket in the run's conf, reopens the date, and closes it again only by reconciling."],
  ["Prior periods adjust, they do not rewind", "For an accounting date already closed and reported, the correction posts as an adjustment dated the day it arrives, linked to the original date. The original date's figures stay as they were published, with the restatement noted against them."],
  ["Keep the before value in the hub, show the fact outside it", "The snapshot and the correction log hold what changed from what to what. Integration 360 shows that a correction happened, how many rows, which dates, which files; the values are looked up in the hub by the people entitled to."],
];

const RULE_WORD = { reject: "All or none", hold: "Row quarantine", exception: "Exception" };
const RULE_COLOUR = { reject: RED, hold: AMBER, exception: VIOLET };

export default function HubQuarantine({ t }) {
  const border = t.border || "#d9dee3", sub = t.sub || "#4a5560", text = t.text || "#1a1a1a", panel = t.panel || "#fff", bg = t.bg || "#f4f6f8";
  const Head = ({ kicker, title, line }) => (
    <div style={{ marginTop: 22, marginBottom: 10 }}>
      <div style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: TEAL }}>{kicker}</div>
      <h3 style={{ fontSize: 17, fontWeight: 800, color: text, margin: "2px 0 4px" }}>{title}</h3>
      {line && <div style={{ fontSize: 12.5, color: sub, maxWidth: 820, lineHeight: 1.5 }}>{line}</div>}
    </div>);
  const Table = ({ columns, rows, ruleCol, firstMono }) => (
    <div style={{ overflowX: "auto", border: `1px solid ${border}`, borderRadius: 10, background: panel }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 11.5, minWidth: 1100 }}>
        <thead><tr>{columns.map((c) => <th key={c} style={{ textAlign: "left", padding: "8px 10px", fontSize: 10, fontWeight: 800, letterSpacing: .5, textTransform: "uppercase", color: sub, borderBottom: `1px solid ${border}`, background: bg, whiteSpace: "nowrap" }}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={i} data-row={i}>{r.map((v, j) => {
            if (j === ruleCol) return <td key={j} style={{ padding: "7px 10px", borderBottom: `1px solid ${border}`, verticalAlign: "top", whiteSpace: "nowrap" }}><span data-rule={v} style={{ fontSize: 10, fontWeight: 800, letterSpacing: .4, textTransform: "uppercase", color: "#fff", background: RULE_COLOUR[v], borderRadius: 999, padding: "2px 8px" }}>{RULE_WORD[v]}</span></td>;
            return <td key={j} style={{ padding: "7px 10px", borderBottom: `1px solid ${border}`, verticalAlign: "top", color: j === 0 ? text : sub, fontWeight: j === 0 ? 700 : 400, lineHeight: 1.45, fontFamily: firstMono && j === 0 ? MONO : "inherit" }}>{v}</td>; })}</tr>))}</tbody>
      </table>
    </div>);
  const Cards = ({ rows, cols = 4, accent }) => (
    <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, gap: 10 }}>
      {rows.map(([h, b], k) => (
        <div key={h} style={{ border: `1px solid ${border}`, borderTop: `4px solid ${accent || TEAL}`, borderRadius: 8, padding: "10px 12px", background: panel }}>
          <div style={{ fontSize: 12.5, fontWeight: 800, color: text }}>{k + 1}. {h}</div>
          <div style={{ fontSize: 11.5, color: sub, marginTop: 4, lineHeight: 1.5 }}>{b}</div>
        </div>))}
    </div>);

  return (
    <div data-section="quarantine" style={{ marginTop: 26, borderTop: `1px solid ${border}`, paddingTop: 6 }}>
      <Head kicker="Error handling and quarantine · the design" title="Reject the file, hold the row, or raise the exception" line="Three kinds of bad data need three different answers. A pipeline reject is a file that cannot be trusted. A data hold is a row that is real but missing its context. A business exception is a row that is complete, valid and wrong, because the platform booked it that way. The hub never drops a row and never edits a value." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 12 }}>
        {CLASSES.map((c) => (
          <div key={c.key} data-class={c.key} style={{ border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden", background: panel }}>
            <div style={{ padding: "10px 14px", background: c.colour, color: "#fff", fontSize: 13.5, fontWeight: 800 }}>{c.name}</div>
            <div style={{ padding: "10px 14px", display: "grid", gap: 8, fontSize: 11.5, lineHeight: 1.5, color: sub }}>
              <div><b style={{ color: text }}>When.</b> {c.when}</div>
              <div style={{ fontFamily: MONO, fontSize: 10.5, color: c.colour }}>{c.examples}</div>
              <div><b style={{ color: text }}>What happens.</b> {c.does}</div>
              <div><b style={{ color: text }}>What fixes it.</b> {c.fix}</div>
            </div>
          </div>))}
      </div>

      <Head kicker="The rule the hub applies" title="All or none at the file boundary, holds inside the date, a gate before consumers" />
      <Cards rows={RULE} />
      <div style={{ marginTop: 10, padding: "10px 14px", borderRadius: 10, background: NAVY, color: "#fff", fontSize: 12.5, lineHeight: 1.5 }}><b>The option to resist</b> is the one that looks pragmatic: load what you can and drop the rest. It is the only choice that loses both the evidence and the trust.</div>

      <Head kicker="How to decide for a new interface" title="Four questions" />
      <Cards rows={DECIDE} accent={NAVY} />

      <Head kicker="The accounting day" title="Where each rule applies, file by file" line="Each business date the provider sends the books: positions, cash, transactions, tax lots, fee accruals, corporate actions, and the reference feeds. From those the bank builds holdings and balances, posts to the ledger, values portfolios, produces statements and reconciles. Every output is a statement of fact about money on a date, which is what makes quarantine an accounting question." />
      <Table columns={DAY_COLUMNS} rows={DAY} ruleCol={2} />
      <div style={{ fontSize: 11.5, color: sub, marginTop: 8, lineHeight: 1.5 }}><b style={{ color: text }}>Reading the table.</b> Rule is all or none when the failure is structural or the set only means something whole, and row quarantine when the row is real but its context is missing. The data is never dropped: held rows keep their registry id and row number so they replay without a reload. The last column is the gate: an accounting output with any held row keeps the date open; a non-accounting feed can close with holds carried forward and visible.</div>

      <Head kicker="Business exceptions" title="Right by the pipeline's rules, wrong by the business's" line="The hub carries the books as the platform states them. A business exception is not quarantined, because that would make the bank's copy disagree with the system of record and the next file would bring the wrong value back. The row publishes as sent, an exception is raised with evidence, the business corrects it on the platform, and the correction arrives through the same doorway." />
      <Cards rows={EXCEPTION_FLOW} cols={5} accent={VIOLET} />
      <div style={{ height: 12 }} />
      <Table columns={EXCEPTION_COLUMNS} rows={EXCEPTIONS} />
      <div style={{ fontSize: 11.5, color: sub, marginTop: 8, lineHeight: 1.5 }}><b style={{ color: text }}>What the controller sees.</b> Open exceptions by age and owner, which business dates they touch, and whether the date was published with the exception noted. The date closes, because the books reflect the platform, but it closes with the exception on its record, so anyone reading that date's statements can see it was later corrected and when.</div>

      <Head kicker="What this needs in the design" title="Four things Integration 360 has to carry" />
      <Cards rows={EXCEPTION_NEEDS} accent={VIOLET} />

      <div data-section="corrections" style={{ marginTop: 26, borderTop: `1px solid ${border}`, paddingTop: 6 }}>
        <Head kicker="Corrections, backfills and restatements · the design" title="A correction must leave a trace the data itself states" line="Three things look alike on the page and are not: a corrected file re-delivered after a quarantine, a date run again days later, and a value booked wrong on day one and corrected on day five inside a normal file. Today the hub overwrites in all three cases, and the only evidence is a retry count, a run id prefix, or an update date later than the row's own date. The design makes each one declared, versioned and reconcilable." />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: 12 }}>
          {CORRECTION_KINDS.map((c) => (
            <div key={c.key} data-correction-kind={c.key} style={{ border: `1px solid ${border}`, borderRadius: 12, overflow: "hidden", background: panel }}>
              <div style={{ padding: "10px 14px", background: c.colour, color: "#fff", fontSize: 13.5, fontWeight: 800 }}>{c.name}</div>
              <div style={{ padding: "10px 14px", display: "grid", gap: 8, fontSize: 11.5, lineHeight: 1.5, color: sub }}>
                <div><b style={{ color: text }}>When.</b> {c.when}</div>
                <div><b style={{ color: text }}>Today.</b> {c.today}</div>
                <div><b style={{ color: text }}>The design.</b> {c.design}</div>
              </div>
            </div>))}
        </div>

        <Head kicker="Layer by layer" title="What Airflow, dbt, the loader and the date control each have to do" line="The orchestrator cannot know a value is a correction, and the models forget the old value the moment they merge the new one. So the design puts the knowledge where it exists: the loader versions the file, the correction run declares itself, every row carries the date it came in beside the date it belongs to, and a snapshot keeps what the merge would otherwise destroy." />
        <Table columns={CORRECTION_LAYERS_COLUMNS} rows={CORRECTION_LAYERS} />

        <Head kicker="The rules" title="Four rules for any correction" />
        <Cards rows={CORRECTION_RULES} accent={TEAL} />
        <div style={{ marginTop: 10, padding: "10px 14px", borderRadius: 10, background: NAVY, color: "#fff", fontSize: 12.5, lineHeight: 1.5 }}><b>Until the design lands,</b> Integration 360 infers what the hub does not state: it remembers each registry row and notices it change, tags backfill and manual runs by their run id and timing, and counts rows whose update date is later than their own date in the tables each pipeline names. The design turns those inferences into facts the hub records itself.</div>
      </div>
    </div>);
}
