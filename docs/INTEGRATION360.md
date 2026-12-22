# Integration 360 inside CP 360

Integration 360 is a feature of CP 360, not a second system. The `integration360` package is vendored under
`api/integration360` (from the Integration360 repository; see `api/integration360/VENDORED.md`) and the CP 360 API mounts it
at `/integration360/...`, so the UI's two pages read it through the same `/api` the rest of CP 360 uses:

| Page | What it is | Reads |
|---|---|---|
| Integration 360 - Run | the estate, each pipeline's history, run pages with the deployed DAG, column lineage with the day's bad data, the collection ledger, live reads | `/api/integration360/pipelines`, `/history`, `/runs`, `/findings`, `/dag`, `/lineage`, `/collection`, `/live` |
| Integration 360 - Admin | one card per connector: the store, the Oracle control, stage 2 and target connections, the Airflow metadata database or REST API, the dbt artifacts, the log forwarder, the schema registry, alerts | `/api/integration360/admin/config`, `/admin/status`, `/admin/test/{key}`, `/admin/config` (POST, needs `I360_ADMIN_TOKEN`) |

## How it is wired

`api/app/routers_integration360.py` does three things when the API starts:

1. points the package at its vendored config (`pipelines.yml`, `rules.yml`, `taxonomy.yml`, `schema_registry.yml`) unless the
   `I360_*_FILE` variables say otherwise, and at a writable secrets file (`I360_SECRETS_FILE`, default `/tmp/i360.env`);
2. loads that secrets file (what the Admin page saved), builds the settings and the sources, creates the `i360_*` and
   `int360_*` tables in the store when they are missing, and puts both on `app.state` for the mounted routers;
3. starts the in-process collection cycle only when `I360_OBSERVE_EVERY_S` is above zero.

The store is the CP 360 database: `I360_STORE_URL` falls back to `CP_CATALOG_DB_DSN`. Set `I360_STORE_URL` to keep it elsewhere.
The API log says `Integration 360 attached: store=... sources_on=[...]` on a good start, or `Integration 360 not attached: ...`
with the reason.

## The DAGs this deployment runs

Airflow here runs two DAGs: `bbh_file_ingestion`, every 15 minutes in the overnight window, which loads whatever files are in
landing for every pipeline, and `bbh_transformation_dag`, the dbt build. The vendored `pipelines.yml` names the designed DAGs,
so this deployment carries its own `api/config/integration360/pipelines.yml`, which the bridge prefers and a refresh of the
vendored package does not touch. In it every file pipeline runs on `bbh_file_ingestion` with `transformation_dag_id:
bbh_transformation_dag`. A pipeline's run for a date is the ingestion run whose window covers its files' load timestamps in the
registry, since the DAG itself carries no business date; verdicts and history are kept per pipeline, so sharing the DAG does not
merge the pipelines. When the event, API and outbound DAGs exist, put their names in the same file.

## What the hub's code says, and what Integration 360 does with it

From the hub repository's documentation (static review, December 2026):

| In the hub | What Integration 360 does |
|---|---|
| `bbh_file_ingestion`: config-driven schedule, one active run, business date restored per work item | runs matched to a pipeline and date by the registry's load timestamps, since the run carries no business date |
| `bbh_transformation_dag`: `build_stg`, `build_int`, `build_imds`, `generate_docs`, one business date in `YYYYMMDD`, a separate `target/` and `logs/` per stage | the transformation DAG is matched by the business date in its run conf; the dbt reader reads `<dag>/<stage>/target/` as well as `<dag>/target/`; the stage selectors `tag:stg`, `tag:int`, `tag:imds` resolve to models through the manifest |
| the ingestion handoff triggers the transformation after a clean load | a date whose transformation never ran shows `dbt_build` as not run on the DAG drawing and the transformation DAG absent on the run page |
| `FILE_REGISTRY` unique on (`FILE_NAME`, `BUSINESS_DATE`); a re-delivery resets the row and counts a retry | the corrections ledger remembers the row before and after, which the registry itself cannot |
| loader error codes `FILE_EMPTY` to `QUARANTINE_MOVE_FAILED` | each has a class, a meaning and a fix in the taxonomy; the exceptions panel shows them |
| `DATE_CONTROL` recheck, DQ failure persistence, reconciliation persistence and date-control advancement are not in the active stage sequence yet | the gate reads `DATE_CONTROL` as it is; the reconciliation is computed here, not read from the hub; when those land, the hub's own rows become the source |
| dbt: staging as views, intermediate as incremental merge, the IMDS marts in per-group schemas, the warehouse dimensions over the enrichment link | the deployment's `pipelines.yml` names each IMDS mart with its own schema owner; the warehouse marts are left out until their connection is decided |
| two generic loaders in the repository | the Airflow-side one (with the error codes above) is the one the taxonomy follows |

## Filling it

- **Initial load, once.** From a laptop with the connectors configured, in the api folder with the same environment the API
  has: `python -c "from integration360.cli import main; main(['collect','--since-days','60','--mode','initial'])"`. Or trigger the
  Airflow DAG below with conf `{"since_days": 60, "mode": "initial"}`.
- **Nightly.** The `integration360_collect` DAG (in the Integration360 repository under `integration/airflow/`) posts one
  request per business date to `POST /integration360/collect`. Its `I360_API_URL` Airflow Variable is the CP 360 API's in-cluster
  address, `http://cp-catalog-api.<namespace>.svc:8000`, with the shared secret or token the API has.
- **Callbacks and the log forwarder** post to the same API: `/integration360/ingest/airflow`, `/ingest/dbt`, `/ingest/events`,
  and the HEC path `/services/collector/event`.

The collection ledger (`GET /api/integration360/collection`) says what was last collected and by whom. When it is failed, partial
or older than thirty hours, the Run page shows "Reading the connectors live" and a run page for an uncollected date reads Airflow
and the Oracle schemas directly, marked NOT COLLECTED, until the date is collected.

## File ingestion view

On Integration 360 - Run, the switch beside the search box opens **File ingestion**: the file registry over a window (14 to 93
days) read live from the control schema through `GET /api/integration360/files/summary`. It shows daily health with the success
rate and received-to-archived latency, expected against received on business days only, the error codes by count, the files
most often failing, recurring failures, retries at or above the threshold, files received days after their business date,
archived files whose counts disagree, the empty files rejected although FILE_SCHEMA_CONFIG now allows zero rows, and the
coverage both ways. The thresholds are the `files:` block of the vendored `rules.yml`.

## Dependencies

`api/requirements.txt` carries what the package needs beside FastAPI: sqlalchemy, httpx, PyYAML, sqlglot (column lineage) and
psycopg (the Airflow metadata database). The Dockerfile copies `api/integration360` next to `app`.

## Keeping the copy current

Change Integration 360 in its own repository, run its tests there, then from this repository:

    scripts/sync-integration360.sh /path/to/Integration360
    /path/to/a/python/with/fastapi api/test/test_integration360_embedded.py

The embedded test mounts the vendored package on a bare FastAPI app with a SQLite store and checks the routes the UI reads.
The previous CP 360-only ingest routes are kept, unmounted, in `api/app/_legacy_integration360_router.py` for reference.
