# Integration 360, vendored into the CP 360 API

This folder is a copy of the `integration360` package from the Integration360 repository
(`src/integration360` plus its `config/*.yml`), taken at commit `2714dde`. The CP 360 API mounts it
through `api/app/routers_integration360.py`, so Integration 360's API, admin, collection ledger,
lineage and live reads run inside the CP 360 API process, on the CP 360 database, with no second
service to deploy. The CP 360 UI's "Integration 360 - Run" and "Integration 360 - Admin" pages read
it at `/api/integration360/...`.

This deployment's own `pipelines.yml` lives in `api/config/integration360/` and wins over the vendored one (the bridge points
`I360_PIPELINES_FILE` there when it exists), so the real DAG names survive a refresh. Do not edit here. Change it in the Integration360 repository (its tests live there), then refresh
this copy:

    scripts/sync-integration360.sh /path/to/Integration360

and run `python api/test/test_integration360_embedded.py`.
