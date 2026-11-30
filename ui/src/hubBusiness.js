// CP Integration Hub, read by the business: short labels for a visual page.
//
// Everything is taken from the hub's own loader and transformation code (the
// generic file loader's lifecycle and error codes; the dbt staging,
// intermediate and mart layers and their required-column rule). Nothing is a
// promise the code does not make. No hostnames, schema owners, database
// links, ports or credentials: the page is shared widely and none of those
// help a reader.

export const ROLE = {
  title: "CP Integration Hub",
  line: "One controlled doorway for data between the accounting platform and the bank's systems, in both directions.",
  verbs: ["receive", "validate", "translate", "reconcile", "publish"],
  sources: [["Event hub", "events, intraday"], ["Daily files", "38 a day"], ["Platform APIs", "later"], ["Internal consumers", "loader requests"]],
  lanes: [["Events", "platform \u2192 bank", "real-time"], ["Files", "platform \u2192 bank", "daily"], ["Loaders", "bank \u2192 platform", "push + poll"], ["APIs", "both", "later"]],
  consumers: [["General ledger", "system of record"], ["Data warehouse", "existing"], ["Client reporting", "existing"], ["Core platform", "loader submissions"], ["Canonical warehouse", "later"]],
};

export const USES = [
  ["\u21C4", "Data movement", "Many sources to many destinations through one place, with a record of every movement."],
  ["\u26A1", "Real-time", "Events arrive in micro-batches during the day; positions and transactions are current, not overnight."],
  ["\u25D0", "Event-based", "Each change is an event with a sequence; gaps and lag are measured, not guessed."],
  ["\u23F1", "Sensors and scheduling", "Sensors wait for a file or an event, schedules run the day, and a business date closes only when complete."],
  ["\u2699", "Data transformation", "The provider's shapes become the bank's shapes once, in versioned rules: typed, checked, merged, published."],
  ["\u2630", "Many consumers", "The ledger, the warehouse, client reporting and later the canonical warehouse read one published shape each."],
];

export const GOVERNS = [
  ["Shapes and change control", "The RAW table is the contract; a layout change is caught at the door and versioned."],
  ["Rules and business logic", "Required fields, code mappings, merge keys: one place, versioned with the code."],
  ["Interface impact", "Each interface knows its consumers; a late file shows who is affected."],
  ["Data variance", "Promised against loaded, today against yesterday, pushed status against poll."],
];

export const SOLVES = [
  ["Every system wired to every other", "One doorway. The platform's events, files and loaders meet the bank's systems in one place, so a change at either end is absorbed once, not once per connection."],
  ["Nobody can say whether the day is complete", "Every movement has a record and a business date. A date closes only when every expected interface is in, loaded and reconciled."],
  ["Each consumer translates for itself", "One set of rules, versioned and tested in the hub. Consumers read a stable published shape; Lineage, Impact and Variance read the same rules."],
  ["Errors found by the consumer, after the fact", "Caught at the door with a reason code: quarantined, held or failed, never published short. Integration 360 shows what, where and why."],
];
export const WITHOUT = { sources: ["Core banking events", "Custodian files", "Platform APIs", "Internal consumers"], destinations: ["General ledger", "Data warehouse", "Client reporting", "Core platform"], line: "sixteen connections, sixteen translations, sixteen places to break; no one record of the day" };

export const I360 = {
  line: "Integration 360 - Run takes the place of Quality Guardrails, and the readiness view becomes Integration 360 - Design under Architecture. Run shows the same four signals, from the hub's own records, by interface and business date.",
  rows: [
    ["Validation", "required-field FAIL rows and reasons"],
    ["Orchestration", "registry state and the task that moved it"],
    ["Monitoring", "expected against arrived; date close"],
    ["Transformation tests", "dbt run and test results per date"],
  ],
};

export const PIPELINE = {
  title: "One real pipeline: end-of-day positions",
  file: "EOD_POSITIONS_<yyyymmdd>.out",
  flow: [
    ["Landing", "file arrives; business date from its name"],
    ["Validate", "header = RAW columns; trailer = rows; not empty"],
    ["RAW", "RAW_EOD_POSITIONS; rows loaded = rows promised"],
    ["Staging", "typed; this date only; required fields flagged"],
    ["Intermediate", "PASS rows; joined; merged on keys"],
    ["IMDS", "holding tables, published shape"],
    ["Consumers", "read IMDS; never see the file"],
  ],
  branches: [[1, "Quarantine", "reason code; corrected file re-enters"], [2, "Failed", "rolled back; retry only when safe"]],
  dag: [
    ["read_config", "active file definitions"],
    ["wait_for_files", "sensor: landing folder"],
    ["load_file \u00d7 38", "mapped per file: validate, load, reconcile, archive"],
    ["completeness", "every expected interface in"],
    ["dbt_stg", "staging, this business date"],
    ["dbt_int", "intermediate, merge"],
    ["dbt_imds", "marts, publish"],
    ["date_close", "reconciled; downstream triggered"],
  ],
  lineage: [
    ["file column", "ACCOUNT_NUMBER | INSTRUMENT_ID | QUANTITY"],
    ["RAW", "+ BUSINESS_DATE, FILE_REGISTRY_ID, FILE_ROW_NUMBER"],
    ["staging", "typed; dq_status_cd, dq_fail_reason_cds"],
    ["intermediate", "joined to account, asset, tax lot"],
    ["IMDS holding", "consumer shape"],
  ],
  states: [
    ["RECEIVED", 0], ["VALIDATED", 1], ["LOADING", 2], ["ARCHIVED", 3],
    ["QUARANTINED", 1, "down"], ["FAILED", 2, "down"], ["ARCHIVE_FAILED", 3, "down"],
  ],
  errors: [
    ["Trailer count off by one", "QUARANTINED \u00b7 TRAILER_COUNT_MISMATCH", "day's positions not in; date stays open", "file channel red, with reason"],
    ["Row without an account number", "staging FAIL \u00b7 MISSING_ACCOUNT_NUMBER", "one position held; rest of day fine", "held rows per interface and date"],
    ["Database fails mid-load", "FAILED \u00b7 RAW_LOAD_FAILED, rolled back", "late, not wrong", "registry FAILED and the task"],
    ["File not arrived on time", "nothing to load; interface outstanding", "yesterday is the latest complete date", "expected against arrived"],
    ["Same file delivered twice", "ARCHIVED \u2192 skipped", "no duplicates, nothing to do", "duplicate noted"],
    ["Loaded, archive move failed", "ARCHIVE_FAILED \u00b7 archive-only retry", "none; the day is complete", "amber, not red"],
  ],
};

/** The page as Markdown, for a note to the business. */
export function businessMarkdown(plays) {
  const o = [`# ${ROLE.title}: the business view`, "", ROLE.line, "", `What it does: ${ROLE.verbs.join(" \u00b7 ")}.`, ""];
  o.push("## The problem it solves", "");
  SOLVES.forEach(([h, b]) => o.push(`- **${h}.** ${b}`));
  o.push("", "## Where it is used", "");
  USES.forEach(([, h, b]) => o.push(`- **${h}.** ${b}`));
  o.push("", "## What it governs", "");
  GOVERNS.forEach(([h, b]) => o.push(`- **${h}.** ${b}`));
  o.push("", "## Integration 360 - Run in place of Quality Guardrails", "", I360.line, "");
  I360.rows.forEach(([h, b]) => o.push(`- **${h}:** ${b}`));
  if (plays && plays.length) {
    o.push("", "## Error handling", "");
    plays.forEach((p) => o.push(`- **${p.title}.** ${p.summary}`));
  }
  o.push("");
  return o.join("\n");
}

// What happens inside each box of the pipeline, on one synthetic position
// row, and what a failure at that step looks like. The sample values are
// made up (ACCT-0001, INS-7781); nothing here is a real account or
// instrument. `row` is the row as it leaves the step; the previous step's
// row is the one that came in.
export const SAMPLE_FILE_LINE = "ACCT-0001|INS-7781|1,250.00|USD";

export const STEP_DETAIL = [
  { step: "Landing", does: ["The file is found in the landing folder and matched to exactly one active file definition by its name pattern.", "The business date is read from the file name.", "A registry row is claimed for this feed and date; a day already archived is skipped."],
    in: "EOD_POSITIONS_20261127.out", out: "FILE_REGISTRY: EOD_POSITIONS, 2026-11-27, RECEIVED",
    row: { "file line": "ACCT-0001|INS-7781|1,250.00|USD" },
    fails: [["unmatched or ambiguous name", "File left where it is, logged; nothing claimed.", "No row for the day until the name is fixed or the definition added."],
            ["business date not readable", "File left where it is, logged.", "Same."]] },
  { step: "Validate", does: ["Header columns must be exactly the RAW table's business columns, in any order.", "The trailer's count must equal the data rows.", "An empty positions file is refused."],
    in: "the file, header and trailer", out: "VALIDATED, with FILE_ROW_COUNT and TRAILER_ROW_COUNT",
    row: { "header seen": "ACCOUNT_NUMBER, INSTRUMENT_ID, QUANTITY, CURRENCY", "rows counted": "12,480 = trailer 12,480" },
    fails: [["TRAILER_COUNT_MISMATCH", "QUARANTINED; the file moves to quarantine with the reason.", "The day's positions are not in; the date stays open; SEI resends; the retry is counted."],
            ["HEADER_COLUMN_MISMATCH", "QUARANTINED: SEI changed the layout.", "A layout change caught at the door, before anything downstream reads it."],
            ["ZERO_ROWS_NOT_ALLOWED", "QUARANTINED.", "An empty positions file is a missing day, not a quiet one."]] },
  { step: "RAW", does: ["Rows are inserted in batches into RAW_EOD_POSITIONS, as text, exactly as sent.", "Each row is stamped with the business date, the registry id and its row number in the file.", "Rows loaded must equal rows validated; both are committed in one transaction, then the file is archived."],
    in: "12,480 validated rows", out: "12,480 RAW rows; ARCHIVED",
    row: { ACCOUNT_NUMBER: "ACCT-0001", INSTRUMENT_ID: "INS-7781", QUANTITY: "1,250.00", CURRENCY: "USD", BUSINESS_DATE: "2026-11-27", FILE_REGISTRY_ID: "4471", FILE_ROW_NUMBER: "1" },
    fails: [["RAW_LOAD_FAILED", "FAILED; the transaction rolls back; the file stays in landing.", "Nothing partial is visible. Retried by the hub only when no rows were recorded, otherwise checked first."],
            ["RAW_COUNT_MISMATCH", "FAILED; rolled back.", "Rows loaded did not equal rows promised: investigated, never published short."],
            ["ARCHIVE_FAILED", "Data committed; only the file move failed.", "None for the business. The next run moves the file and nothing is reloaded."]] },
  { step: "Staging", does: ["Text becomes typed values: quantity to a number, dates to dates, codes trimmed.", "Only this business date is kept.", "Every row missing a required field (account number, tax-lot portfolio, instrument, trading instrument) is marked FAIL with the fields named; it is kept, not dropped."],
    in: "RAW rows for 2026-11-27", out: "stg_eod_positions: typed rows with dq_status_cd and dq_fail_reason_cds",
    row: { account_number: "ACCT-0001", instrument_id: "INS-7781", quantity: "1250.00 (number)", currency_cd: "USD", dq_status_cd: "PASS", dq_fail_reason_cds: "" },
    fails: [["MISSING_ACCOUNT_NUMBER", "The row is FAIL with the reason; the model still builds.", "One position is held back; the rest of the day goes on. A steward reviews the held rows."],
            ["model build fails", "dbt reports the model failed; nothing downstream builds for the date.", "The day is late, not wrong; the DAG task is red and the date stays open."]] },
  { step: "Intermediate", does: ["Only PASS rows go on.", "Positions are joined to the account, the asset and the tax lot that the other files described.", "Merged on the business keys, so a re-run for the same date updates rows rather than duplicating them."],
    in: "PASS staging rows, plus accounts, assets and tax lots", out: "intermediate position entity, merged",
    row: { account_id: "A-0001 (from stg_account)", instrument_id: "INS-7781", asset_type: "EQUITY (from stg_asset)", taxlot_id: "TL-55 (from stg_taxlot)", quantity: "1250.00" },
    fails: [["account not found", "The join leaves the account empty; the row carries forward with the gap or is held, as the model decides.", "A position without its account: visible in the counts, not silently invented."],
            ["merge key duplicate", "dbt's test fails; the model does not publish.", "Caught before IMDS sees two rows for one position."]] },
  { step: "IMDS", does: ["The position entity is reshaped into the IMDS holding tables, in the shape IMDS consumers already read.", "Written through the database link into the holding schema.", "Published only for a date whose inputs are complete."],
    in: "intermediate position entity", out: "IMDS holding rows for 2026-11-27",
    row: { holding_id: "H-9012", account_id: "A-0001", instrument_id: "INS-7781", quantity: "1250.00", as_of_date: "2026-11-27" },
    fails: [["link or write fails", "The mart model fails; IMDS keeps the previous date.", "Consumers see yesterday as the latest complete date; no half-published day."]] },
  { step: "Consumers", does: ["Read IMDS by as-of date.", "Never see the file, the RAW table or the staging rows.", "A date reads as complete only once every expected interface for it is in and reconciled."],
    in: "IMDS holding, as of 2026-11-27", out: "reports, screens, downstream systems",
    row: { "what they see": "ACCT-0001 holds 1,250.00 of INS-7781 as of 2026-11-27" },
    fails: [["reading an open date", "Allowed, but marked open.", "A consumer who needs certainty waits for the date to close."]] },
];

// The DAG, task by task: what it does and what Airflow does when it fails.
export const DAG_DETAIL = [
  { task: "read_config", does: "Loads the active file definitions (38 today) and the expected set for this business date.", onFail: "Nothing starts; the run is red at the first task.", retry: "Airflow retries; a bad definition is fixed in configuration.", downstream: "all upstream_failed" },
  { task: "wait_for_files", does: "A sensor polls the landing folder until the expected files for the date arrive, or until its timeout.", onFail: "Timeout: the sensor fails, the date stays open, an alert names the interfaces still missing.", retry: "Re-armed on the next schedule or by hand once the file lands.", downstream: "load tasks for missing files do not run" },
  { task: "load_file × 38", does: "One mapped task per file: validate, load, reconcile, archive. Each opens and closes its own database connection.", onFail: "Only that file's task is red; the other 37 finish. Its registry row says QUARANTINED or FAILED with the code.", retry: "A quarantined file re-enters when corrected; a FAILED one is retried when no rows were recorded.", downstream: "completeness sees the gap" },
  { task: "completeness", does: "Compares the files loaded against the expected set for the date.", onFail: "Fails when an expected interface is missing or quarantined: the date does not close; dbt does not run on a partial day.", retry: "Re-run once the missing file is in.", downstream: "dbt tasks skipped" },
  { task: "dbt_stg", does: "Builds the staging views for the business date with the required-column checks.", onFail: "dbt reports the model that failed; the task is red; nothing downstream builds.", retry: "Fix and re-run from this task; staging is a view, nothing to undo.", downstream: "dbt_int, dbt_imds upstream_failed" },
  { task: "dbt_int", does: "Builds the intermediate entities with incremental merge; dbt tests run with the build.", onFail: "A failed model or test stops the layer; already-merged rows stay consistent because each model commits whole.", retry: "Re-run is safe: the merge updates, never duplicates.", downstream: "dbt_imds upstream_failed" },
  { task: "dbt_imds", does: "Builds the IMDS marts and publishes over the database link.", onFail: "IMDS keeps the previous date; the task is red.", retry: "Re-run after the link or the model is fixed.", downstream: "date_close skipped" },
  { task: "date_close", does: "Marks the business date complete and triggers the downstream DAGs.", onFail: "The date stays open; downstream is not triggered.", retry: "Re-run after the cause is fixed.", downstream: "nothing is triggered on an open date" },
];

// The positions pipeline as the Lineage page draws it: four stages, one box
// per table, one row per column, edges carrying the transform. Node ids are
// stage:table:column. Same shape as the lineage API's graph, so LineageGraph
// draws it unchanged.
const N = (stage, table, column, type, length, extra) => ({ id: `${stage}:${table}:${column}`, stage, table, column, type, length, status: "mapped", ...(extra || {}) });
const E = (from, to, kind, label, transform) => ({ from, to, kind, label, transform });
const SRC_T = "EOD_POSITIONS file", RAW_T = "RAW_EOD_POSITIONS", STG_T = "stg_eod_positions", ACC_T = "stg_account", INT_T = "int_position", DWH_T = "IMDS holding";
const SRC_COLS = ["ACCOUNT_NUMBER", "INSTRUMENT_ID", "TRD_INSTRUMENT_ID", "TAXLOT_PORTFOLIO_ID", "QUANTITY", "CURRENCY"];
const STG_OF = { ACCOUNT_NUMBER: "account_number", INSTRUMENT_ID: "instrument_id", TRD_INSTRUMENT_ID: "trd_instrument_id", TAXLOT_PORTFOLIO_ID: "taxlot_portfolio_id", QUANTITY: "quantity", CURRENCY: "currency_cd" };
export const POSITIONS_LINEAGE = {
  focus: `STG2:${STG_T}:quantity`,
  stats: { chains: 5, masters: 1, fan_in: 2, targets: 5 },
  nodes: [
    ...SRC_COLS.map((c) => N("SRC", SRC_T, c, "text", null)),
    ...SRC_COLS.map((c) => N("STG1", RAW_T, c, "VARCHAR2", c === "QUANTITY" ? 40 : 100)),
    N("STG1", RAW_T, "BUSINESS_DATE", "DATE", null), N("STG1", RAW_T, "FILE_REGISTRY_ID", "NUMBER", null), N("STG1", RAW_T, "FILE_ROW_NUMBER", "NUMBER", null),
    N("STG2", STG_T, "account_number", "VARCHAR2", 100), N("STG2", STG_T, "instrument_id", "VARCHAR2", 100), N("STG2", STG_T, "trd_instrument_id", "VARCHAR2", 100),
    N("STG2", STG_T, "taxlot_portfolio_id", "VARCHAR2", 100), N("STG2", STG_T, "quantity", "NUMBER", null), N("STG2", STG_T, "currency_cd", "CHAR", 3),
    N("STG2", STG_T, "business_date", "DATE", null), N("STG2", STG_T, "dq_status_cd", "VARCHAR2", 4), N("STG2", STG_T, "dq_fail_reason_cds", "VARCHAR2", 400),
    N("STG2", ACC_T, "account_number", "VARCHAR2", 100), N("STG2", ACC_T, "account_id", "NUMBER", null),
    N("STG2", INT_T, "account_id", "NUMBER", null), N("STG2", INT_T, "instrument_id", "VARCHAR2", 100), N("STG2", INT_T, "taxlot_id", "VARCHAR2", 100),
    N("STG2", INT_T, "quantity", "NUMBER", null), N("STG2", INT_T, "as_of_date", "DATE", null),
    N("DWH", DWH_T, "HOLDING_ID", "NUMBER", null), N("DWH", DWH_T, "ACCOUNT_ID", "NUMBER", null), N("DWH", DWH_T, "INSTRUMENT_ID", "VARCHAR2", 100),
    N("DWH", DWH_T, "QUANTITY", "NUMBER", null), N("DWH", DWH_T, "AS_OF_DATE", "DATE", null),
  ],
  edges: [
    ...SRC_COLS.map((c) => E(`SRC:${SRC_T}:${c}`, `STG1:${RAW_T}:${c}`, "direct", "", "loaded as text, exactly as sent; row stamped with business date, registry id, row number")),
    ...SRC_COLS.map((c) => E(`STG1:${RAW_T}:${c}`, `STG2:${STG_T}:${STG_OF[c]}`,
      c === "QUANTITY" ? "ren" : c === "CURRENCY" ? "trim" : "trim",
      c === "QUANTITY" ? "TO_NUMBER" : c === "CURRENCY" ? "TRIM \u00b7 UPPER" : "TRIM",
      c === "QUANTITY" ? "text 1,250.00 becomes NUMBER 1250" : "trimmed; lower-cased name")),
    E(`STG1:${RAW_T}:BUSINESS_DATE`, `STG2:${STG_T}:business_date`, "direct", "this date only", "WHERE business_date = the run date"),
    ...["account_number", "instrument_id", "trd_instrument_id", "taxlot_portfolio_id"].map((c) =>
      E(`STG2:${STG_T}:${c}`, `STG2:${STG_T}:dq_status_cd`, "merge", "required", "PASS unless any required field is null; reasons as MISSING_<column>")),
    E(`STG2:${STG_T}:dq_status_cd`, `STG2:${STG_T}:dq_fail_reason_cds`, "direct", "", "the reasons behind a FAIL"),
    E(`STG2:${STG_T}:account_number`, `STG2:${INT_T}:account_id`, "merge", "join", "stg_eod_positions.account_number = stg_account.account_number, PASS rows only"),
    E(`STG2:${ACC_T}:account_id`, `STG2:${INT_T}:account_id`, "merge", "", "the account's id, from the accounts file"),
    E(`STG2:${ACC_T}:account_number`, `STG2:${ACC_T}:account_id`, "direct", "", "same row of stg_account"),
    E(`STG2:${STG_T}:instrument_id`, `STG2:${INT_T}:instrument_id`, "direct", "", "PASS rows only"),
    E(`STG2:${STG_T}:taxlot_portfolio_id`, `STG2:${INT_T}:taxlot_id`, "ren", "renamed", "joined to stg_taxlot; merge key"),
    E(`STG2:${STG_T}:quantity`, `STG2:${INT_T}:quantity`, "direct", "", "PASS rows only; incremental merge on the keys"),
    E(`STG2:${STG_T}:business_date`, `STG2:${INT_T}:as_of_date`, "ren", "renamed", ""),
    E(`STG2:${INT_T}:account_id`, `DWH:${DWH_T}:ACCOUNT_ID`, "phys", "", "published over the database link"),
    E(`STG2:${INT_T}:instrument_id`, `DWH:${DWH_T}:INSTRUMENT_ID`, "phys", "", ""),
    E(`STG2:${INT_T}:quantity`, `DWH:${DWH_T}:QUANTITY`, "phys", "", ""),
    E(`STG2:${INT_T}:as_of_date`, `DWH:${DWH_T}:AS_OF_DATE`, "phys", "", ""),
    E(`STG2:${INT_T}:taxlot_id`, `DWH:${DWH_T}:HOLDING_ID`, "ren", "sequence", "holding id from the IMDS sequence, keyed on the tax lot"),
  ],
};

// The Quality Guardrails cases, replayed through this pipeline. These are the
// same illustrative events the Guardrails page showed (ingestion/
// guardrails_synth.py: ids, engines, rules, observed values, root causes and
// sample rows), placed where each one would surface here: the flow step, the
// DAG task, the lineage column, and the Integration 360 record. Sample values
// are the synthetic ones from that file; no host or path from it is carried.
export const SCENARIOS = [
  { id: "soda-001", engine: "Soda", kind: "Monitoring", severity: "high", status: "failed", pipeline: "Positions", dag: "swp_positions_processing",
    rule: "freshness(as_of_date) < 26h", expectation: "max(as_of_date) within 26 hours", observed: "38h stale", threshold: "26h", bad: 0, total: 210544,
    message: "Positions gold table is 38 hours stale: the EOD feed did not arrive.", cause: "The SEI positions EOD file for the prior business day never landed, so the sensor timed out and the table was not refreshed.",
    sample: [{ expected_file: "EOD_POSITIONS_<prior day>.out", status: "MISSING" }],
    records: { none: "No file arrived, so there are no records to show. Expected EOD_POSITIONS_<prior day>.out; the registry has no row for the date." },
    flow: 0, dagTask: 1, column: "DWH:IMDS holding:AS_OF_DATE", registry: "no FILE_REGISTRY row for the date; the sensor timed out; the date stays open", i360: "Completeness: expected against arrived, this interface outstanding; consumers read the prior date as the latest complete one." },
  { id: "ge-001", engine: "Great Expectations", kind: "Validation", severity: "critical", status: "failed", pipeline: "Cash", dag: "swp_cash_processing",
    rule: "expect_column_values_to_not_be_null", expectation: "cash_balance_usd NOT NULL", observed: "3 nulls in 15,204 rows", threshold: "0 nulls allowed", bad: 3, total: 15204,
    message: "cash_balance_usd contains NULLs after the FX enrichment join.", cause: "The FX rate feed had no rate for three accounts in an exotic currency (XPF); the join produced NULL for those rows.",
    sample: [{ account_number: "ACC-88213", currency: "XPF", cash_balance_local: "412,000.00", fx_rate: "null", cash_balance_usd: "null" }, { account_number: "ACC-90017", currency: "XPF", cash_balance_local: "88,000.00", fx_rate: "null", cash_balance_usd: "null" }],
    records: { table: "RAW_REC_CASH_ACTIVITIES", registry: "FILE_REGISTRY_ID 4471", total: 15204, bad: ["CURRENCY"], reasonField: "fx_rate", columns: ["FILE_ROW_NUMBER", "ACCOUNT_NUMBER", "CURRENCY", "CASH_BALANCE_LOCAL", "fx_rate", "cash_balance_usd", "reason"],
      rows: [[2114, "ACC-88213", "XPF", "412,000.00", "null", "null", "no FX rate for XPF on the date"], [7802, "ACC-90017", "XPF", "88,000.00", "null", "null", "no FX rate for XPF on the date"], [12090, "ACC-90455", "XPF", "1,200.00", "null", "null", "no FX rate for XPF on the date"]] },
    flow: 3, dagTask: 4, column: "STG2:stg_eod_positions:dq_status_cd", registry: "the file loaded whole; the rows are marked FAIL in staging with the reason", i360: "Held rows per interface and date with the reason code; the three rows, with their currency, one click away." },
  { id: "dbt-001", engine: "dbt", kind: "Transformation tests", severity: "high", status: "failed", pipeline: "Account", dag: "swp_account_processing",
    rule: "unique(account_number)", expectation: "account_number is unique", observed: "12 duplicate account_numbers", threshold: "0 duplicates", bad: 12, total: 48210,
    message: "Duplicate account_number values in dim_account.", cause: "The account feed delivered the same account twice with different service tiers after a mid-day amendment; the dedupe key did not include the amendment sequence.",
    sample: [{ account_number: "ACC-71120", service_tier: "PRIORITY", amend_seq: 1 }, { account_number: "ACC-71120", service_tier: "STANDARD", amend_seq: 2 }],
    records: { table: "RAW_ACCOUNTS", registry: "FILE_REGISTRY_ID 4466", total: 48210, bad: ["ACCOUNT_NUMBER"], columns: ["FILE_ROW_NUMBER", "ACCOUNT_NUMBER", "SERVICE_TIER", "AMEND_SEQ", "reason"],
      rows: [[3310, "ACC-71120", "PRIORITY", "1", "same account_number as row 3311"], [3311, "ACC-71120", "STANDARD", "2", "same account_number as row 3310; later amendment"], [9017, "ACC-71544", "STANDARD", "1", "same account_number as row 9018"], [9018, "ACC-71544", "PRIORITY", "2", "same account_number as row 9017; later amendment"]], more: "8 more pairs" },
    flow: 4, dagTask: 5, column: "STG2:int_position:account_id", registry: "the file loaded whole; dbt's test on the merge key fails; the model does not publish", i360: "The failed test per model and date with the duplicate keys; nothing downstream builds until the merge key is fixed." },
  { id: "af-001", engine: "Airflow", kind: "Orchestration", severity: "critical", status: "failed", pipeline: "Fee", dag: "swp_fee_accrual",
    rule: "task sftp_to_billing", expectation: "task succeeds", observed: "failed (exit 1)", threshold: "0 failures", bad: 0, total: 0,
    message: "Fee accrual loader failed to deliver to the billing endpoint.", cause: "The billing endpoint rotated its key; the connection was refused with a host-key mismatch. No fee file was delivered.",
    sample: [{ leg: "outbound loader: submit", outcome: "connection refused", file_delivered: "no" }],
    records: { none: "Nothing was submitted, so SEI rejected no records. The 8,900 rows are still in the loader file, registered and unsent." },
    flow: 6, dagTask: 7, column: "DWH:IMDS holding:HOLDING_ID", registry: "the inbound day is complete; the outbound submission has no accepted status and ages towards STATUS_UNRESOLVED", i360: "Loader channel: the submission with no status, its age, and the task that failed; the inbound date is unaffected, which the page says." },
  { id: "soda-002", engine: "Soda", kind: "Monitoring", severity: "high", status: "failed", pipeline: "Fee", dag: "swp_fee_accrual",
    rule: "anomaly_detection(sum accrued_fee_usd)", expectation: "daily total within 3 standard deviations of the trailing 30 days", observed: "+412% against baseline", threshold: "3 standard deviations", bad: 47, total: 8900,
    message: "Fee accrual total spiked 412% above the 30-day baseline.", cause: "A fee schedule was loaded with basis points expressed as a percentage (0.75 entered as 75), inflating 47 accounts' fees.",
    sample: [{ account_number: "ACC-33021", fee_schedule_id: "FS-2211", rate_entered: "75.0", expected_rate: "0.75", accrued_fee_usd: "56,250.00" }, { account_number: "ACC-33044", fee_schedule_id: "FS-2211", rate_entered: "75.0", expected_rate: "0.75", accrued_fee_usd: "41,200.00" }],
    records: { table: "RAW_FEE_COMPUTATION", registry: "FILE_REGISTRY_ID 4472", total: 8900, bad: ["FEE_RATE"], columns: ["FILE_ROW_NUMBER", "ACCOUNT_NUMBER", "FEE_SCHEDULE_ID", "FEE_RATE", "expected", "ACCRUED_FEE_USD", "reason"],
      rows: [[412, "ACC-33021", "FS-2211", "75.0", "0.75", "56,250.00", "rate entered as a percentage, not basis points"], [413, "ACC-33044", "FS-2211", "75.0", "0.75", "41,200.00", "rate entered as a percentage, not basis points"], [418, "ACC-33102", "FS-2211", "75.0", "0.75", "12,750.00", "rate entered as a percentage, not basis points"]], more: "44 more rows on schedule FS-2211" },
    flow: 4, dagTask: 5, column: "STG2:int_position:quantity", registry: "the file loaded whole and every row passed its checks; the day's total is out of range", i360: "Variance: today against the trailing baseline per interface; the 47 rows and the schedule they share." },
  { id: "dbt-002", engine: "dbt", kind: "Transformation tests", severity: "medium", status: "warning", pipeline: "Positions", dag: "swp_positions_processing",
    rule: "relationships(account_number -> dim_account)", expectation: "every account_number exists in dim_account", observed: "8 orphan account_numbers", threshold: "0 orphans (warn)", bad: 8, total: 210544,
    message: "8 positions reference accounts not yet in dim_account.", cause: "The positions feed arrived before the account feed for 8 newly onboarded accounts: a load-ordering race, not bad data.",
    sample: [{ account_number: "ACC-99001", position_id: "P-5521", market_value_usd: "12,000.00" }, { account_number: "ACC-99002", position_id: "P-5522", market_value_usd: "8,400.00" }],
    records: { table: "RAW_EOD_POSITIONS", registry: "FILE_REGISTRY_ID 4471", total: 210544, bad: ["ACCOUNT_NUMBER"], columns: ["FILE_ROW_NUMBER", "ACCOUNT_NUMBER", "INSTRUMENT_ID", "QUANTITY", "MARKET_VALUE_USD", "reason"],
      rows: [[5521, "ACC-99001", "INS-2210", "400.00", "12,000.00", "account not yet in dim_account"], [5522, "ACC-99002", "INS-2210", "280.00", "8,400.00", "account not yet in dim_account"], [5523, "ACC-99003", "INS-0098", "1,000.00", "25,100.00", "account not yet in dim_account"]], more: "5 more rows, all new accounts" },
    flow: 4, dagTask: 5, column: "STG2:int_position:account_id", registry: "both files loaded; the join finds no account for 8 rows; a warning, the model publishes", i360: "Interface impact: positions depend on accounts for the same date; the 8 rows resolve when the account file is in." },
  { id: "ge-002", engine: "Great Expectations", kind: "Validation", severity: "medium", status: "failed", pipeline: "Corporate Actions", dag: "swp_corporate_actions",
    rule: "expect_column_values_to_be_in_set", expectation: "action_type in (DIVIDEND, SPLIT, MERGER, RIGHTS, SPINOFF)", observed: "5 rows with action_type = REORG", threshold: "0 unexpected", bad: 5, total: 3120,
    message: "Unmapped corporate action type REORG.", cause: "SEI introduced a new action type not yet in the accepted set or the mapping table; the rows were flagged for review.",
    sample: [{ asset_id: "US4581401001", action_type: "REORG", ex_date: "2026-07-02" }, { asset_id: "US0378331005", action_type: "REORG", ex_date: "2026-07-03" }],
    records: { table: "RAW_UPCOMING_ACTIVITIES", registry: "FILE_REGISTRY_ID 4468", total: 3120, bad: ["ACTION_TYPE"], columns: ["FILE_ROW_NUMBER", "ASSET_ID", "ACTION_TYPE", "EX_DATE", "reason"],
      rows: [[77, "US4581401001", "REORG", "2026-07-02", "not in the accepted set"], [78, "US0378331005", "REORG", "2026-07-03", "not in the accepted set"], [102, "US5949181045", "REORG", "2026-07-03", "not in the accepted set"]], more: "2 more rows" },
    flow: 3, dagTask: 4, column: "STG2:stg_eod_positions:currency_cd", registry: "the file loaded whole; the code is outside the accepted set in staging", i360: "Change control: a new code from SEI, caught at the door; the mapping table is the fix, and the rows wait for it." },
  { id: "evt-001", engine: "Event hub", kind: "Events", severity: "high", status: "failed", pipeline: "Intraday transactions", dag: "swp_transactions_events",
    rule: "required(transaction_currency)", expectation: "every pulled transaction carries its currency", observed: "2 of 412 events in box MB-2026-11-30-09:15 (partition 3) failed staging", threshold: "0 failures", bad: 2, total: 412,
    message: "2 transaction events in micro-batch MB-2026-11-30-09:15 (partition 3) failed: the rows pulled for them have no TRANSACTION_CURRENCY.",
    cause: "SEI published the two envelopes before its own enrichment set the currency; the pull returned the rows with the field empty. The other 410 events loaded; the two are held in the box with their reason until SEI republishes.",
    sample: [{ offset: "884,200", event_id: "EV-5531-884200", key: "TX-20261130-0412", status: "FAILED", reason: "TRANSACTION_CURRENCY empty" }, { offset: "884,204", event_id: "EV-5531-884204", key: "TX-20261130-0416", status: "FAILED", reason: "TRANSACTION_CURRENCY empty" }],
    records: { kind: "events", title: "Events in the box", unit: "events", table: "sdc.transactions · partition 3", registry: "box MB-2026-11-30-09:15", total: 412, bad: ["status"],
      columns: ["offset", "event_id", "entity", "key", "sequence", "event_ts", "status", "reason"],
      rows: [["884,198", "EV-5531-884198", "TRANSACTION", "TX-20261130-0410", "884,198", "09:14:52", "LOADED", ""], ["884,199", "EV-5531-884199", "TRANSACTION", "TX-20261130-0411", "884,199", "09:14:52", "LOADED", ""],
        ["884,200", "EV-5531-884200", "TRANSACTION", "TX-20261130-0412", "884,200", "09:14:53", "FAILED", "pulled row: TRANSACTION_CURRENCY empty; required in staging"], ["884,201", "EV-5531-884201", "TRANSACTION", "TX-20261130-0413", "884,201", "09:14:53", "LOADED", ""],
        ["884,202", "EV-5531-884202", "TRANSACTION", "TX-20261130-0414", "884,202", "09:14:55", "LOADED", ""], ["884,203", "EV-5531-884203", "TRANSACTION", "TX-20261130-0415", "884,203", "09:14:55", "LOADED", ""],
        ["884,204", "EV-5531-884204", "TRANSACTION", "TX-20261130-0416", "884,204", "09:14:56", "FAILED", "pulled row: TRANSACTION_CURRENCY empty; required in staging"], ["884,205", "EV-5531-884205", "TRANSACTION", "TX-20261130-0417", "884,205", "09:14:56", "LOADED", ""]],
      more: "404 more, all LOADED", note: "Offsets are the event hub's, so each event is found again by offset and key. Failed events stay in the box with their reason and replay when SEI republishes; nothing is dropped and nothing is invented." },
    flow: 4, dagTask: 4, column: "C:stg_transaction_header.transaction_currency", registry: "the box is held; 410 events loaded; 2 marked FAIL in staging with the reason", i360: "Events channel: the box, the partition, the offset and key of each failed event and why; replay from the box when SEI republishes." },
  { id: "evt-002", engine: "Event hub", kind: "Events", severity: "medium", status: "warning", pipeline: "Account changes", dag: "swp_account_events",
    rule: "sequence_complete(partition 1)", expectation: "no gap in the sequence before a box closes", observed: "gap at sequence 91,377; box open 41 min", threshold: "a box closes within 15 min", bad: 0, total: 58,
    message: "Account-change box MB-2026-11-27-16:40 (partition 1) was held open 41 minutes: sequence 91,377 had not arrived.",
    cause: "SEI's publisher retried a failed send out of order; the event arrived at 17:21 and the box closed. Nothing was lost and nothing loaded out of sequence; the lag was visible on the page while it lasted.",
    sample: [{ sequence: "91,376", event_id: "EV-2207-091376", status: "LOADED", at: "16:40:08" }, { sequence: "91,377", event_id: "EV-2207-091377", status: "MISSING until 17:21", at: "17:21:30" }, { sequence: "91,378", event_id: "EV-2207-091378", status: "WAITING on 91,377", at: "16:40:09" }],
    records: { kind: "events", title: "Events in the box", unit: "events", table: "sdc.accounts · partition 1", registry: "box MB-2026-11-27-16:40", total: 58, bad: ["status"],
      columns: ["offset", "event_id", "entity", "key", "sequence", "event_ts", "status", "reason"],
      rows: [["203,114", "EV-2207-091375", "ACCOUNT", "A-0917", "91,375", "16:40:07", "LOADED", ""], ["203,115", "EV-2207-091376", "ACCOUNT", "A-0342", "91,376", "16:40:08", "LOADED", ""],
        ["—", "EV-2207-091377", "ACCOUNT", "A-1188", "91,377", "17:21:30", "MISSING", "not published until 17:21; the box waited"], ["203,116", "EV-2207-091378", "ACCOUNT", "A-0342", "91,378", "16:40:09", "WAITING", "held behind the gap; loaded at 17:21"],
        ["203,117", "EV-2207-091379", "ACCOUNT", "A-2051", "91,379", "16:40:11", "WAITING", "held behind the gap; loaded at 17:21"]],
      more: "53 more, all LOADED", note: "A box closes only when its sequence is complete, so a late event never loads out of order. The gap, how long it held, and the events behind it are the record." },
    flow: 1, dagTask: 1, column: "S:SEQUENCE", registry: "the box stayed open; nothing loaded until the sequence was complete; closed 17:21", i360: "Events channel: the box, the missing sequence number, how long the partition stalled, and the events that waited behind it." },
  { id: "api-001", engine: "API gateway", kind: "API", severity: "high", status: "failed", pipeline: "Loader status callback", dag: "loader_status_callback",
    rule: "valid_status_transition", expectation: "every posted status is a value in the state machine and a legal transition for its submission", observed: "3 of 214 calls rejected", threshold: "0 rejected", bad: 3, total: 214,
    message: "3 of 214 status callbacks were rejected: two posted a status the hub does not know (PARTIAL); one tried to move a COMPLETED submission back to PROCESSING.",
    cause: "SEI released a new loader status word (PARTIAL for PARTIALLY_PROCESSED) without a contract change; the third call was a late retry of an earlier notification. The poller confirmed the true status of all three submissions, so no consumer waited.",
    sample: [{ time: "09:12:41", submission_id: "SUB-20261130-0003", posted: "PARTIAL", http: "400", reason: "status not in the state machine" }, { time: "10:47:02", submission_id: "SUB-20261130-0011", posted: "PARTIAL", http: "400", reason: "status not in the state machine" }, { time: "13:05:19", submission_id: "SUB-20261129-0007", posted: "PROCESSING", http: "409", reason: "COMPLETED is terminal; transition refused" }],
    records: { kind: "calls", title: "API calls on this date", unit: "calls", table: "POST /integration/v1/submissions/{id}/status", registry: "gateway log · 30 Nov", total: 214, bad: ["http", "outcome"],
      columns: ["time", "method", "route", "caller", "request", "http", "response", "ms", "outcome"],
      rows: [["09:12:38", "POST", "/submissions/SUB-20261130-0002/status", "sei-loader", "status=PROCESSING msg=M-10229", "202", "accepted; correlation SUB-20261130-0002", "31", "ACCEPTED"],
        ["09:12:41", "POST", "/submissions/SUB-20261130-0003/status", "sei-loader", "status=PARTIAL processed=1180 rejected=60 msg=M-10231", "400", "unknown status PARTIAL; expected one of PROCESSING, PARTIALLY_PROCESSED, COMPLETED, FAILED", "38", "REJECTED"],
        ["09:12:41", "POST", "/submissions/SUB-20261130-0004/status", "sei-loader", "status=COMPLETED processed=640 rejected=0 msg=M-10232", "202", "accepted; correlation SUB-20261130-0004", "29", "ACCEPTED"],
        ["10:47:02", "POST", "/submissions/SUB-20261130-0011/status", "sei-loader", "status=PARTIAL processed=2210 rejected=14 msg=M-10290", "400", "unknown status PARTIAL; expected one of PROCESSING, PARTIALLY_PROCESSED, COMPLETED, FAILED", "35", "REJECTED"],
        ["10:47:05", "POST", "/submissions/SUB-20261130-0012/status", "sei-loader", "status=COMPLETED processed=88 rejected=0 msg=M-10291", "202", "accepted; correlation SUB-20261130-0012", "27", "ACCEPTED"],
        ["13:05:19", "POST", "/submissions/SUB-20261129-0007/status", "sei-loader", "status=PROCESSING msg=M-10188 (retry)", "409", "COMPLETED is terminal; transition to PROCESSING refused", "33", "REJECTED"],
        ["13:05:20", "GET", "/submissions/SUB-20261129-0007", "poller", "poll", "200", "status=COMPLETED processed=1240 rejected=0", "44", "CONFIRMED"],
        ["13:06:00", "POST", "/submissions/SUB-20261130-0019/status", "sei-loader", "status=FAILED rejected=all msg=M-10302", "202", "accepted; correlation SUB-20261130-0019", "30", "ACCEPTED"]],
      more: "206 more, all 202", note: "Request and response are the gateway's summaries: ids, statuses, counts and the message id, never payload bodies. A rejected call is answered with the reason; the poller settles the submission's true status, so a bad callback never leaves a consumer waiting." },
    flow: 2, dagTask: 2, column: "C:submission_status.status", registry: "the three calls are recorded with their reason; no status was written; the poller confirmed each submission", i360: "API channel: every call with its request, response, latency and outcome; the rejected ones with the reason and the submission they were about." },
];
export const SEVERITY_COLOR = { critical: "#8e1b2b", high: "#cc3344", medium: "#e0a13d", low: "#5c7c94" };
