"""Integration 360 inside the CP 360 API: the vendored package mounts on a FastAPI app through
app/routers_integration360.py, finds its config in the vendored copy, keeps its store in the
configured database (SQLite here), and answers the routes the CP 360 UI reads. Run with a Python
that has fastapi, sqlalchemy, httpx and pyyaml: python api/test/test_integration360_embedded.py"""
import os
import sys
import tempfile

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "api"))

TMP = tempfile.mkdtemp()
os.environ["I360_STORE_URL"] = f"sqlite:///{TMP}/i360.db"
os.environ["I360_OBSERVE_EVERY_S"] = "0"
os.environ["I360_TIMEZONE"] = "UTC"
os.environ["I360_SECRETS_FILE"] = f"{TMP}/i360.env"
for k in ("I360_PIPELINES_FILE", "I360_RULES_FILE", "I360_TAXONOMY_FILE", "I360_SCHEMA_REGISTRY_FILE", "I360_ORACLE_DSN", "AIRFLOW_DB_URL", "AIRFLOW_API_URL", "I360_ADMIN_TOKEN"):
    os.environ.pop(k, None)

from fastapi import FastAPI  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

failed = 0


def ok(cond, msg, extra=None):
    global failed
    print(("ok   " if cond else "FAIL ") + msg + ("" if cond or extra is None else f"  -> {str(extra)[:300]}"))
    if not cond:
        failed += 1


import app.routers_integration360 as R  # noqa: E402

ok(R.status()["error"] is None, "the vendored routers mounted", R.status())
ok(os.environ["I360_PIPELINES_FILE"].endswith(os.path.join("api", "config", "integration360", "pipelines.yml")) and os.environ["I360_RULES_FILE"].endswith(os.path.join("api", "integration360", "config", "rules.yml")),
   "the deployment's own pipelines.yml wins over the vendored one; the other config files default to the vendored copies", os.environ["I360_PIPELINES_FILE"])

app = FastAPI()
app.include_router(R.router)
st = R.attach(app, start_scheduler=False)
ok(st["attached"] and st["error"] is None, "attach built the sources, the settings and the store on app.state", st)
ok(st["scheduler"] == 0 and app.state.scheduler is not None and app.state.scheduler._thread is None, "the in-process cycle stays off when I360_OBSERVE_EVERY_S is 0 (the Airflow DAG collects)")
ok(R.attach(app) is st, "attach is idempotent")

c = TestClient(app)
h = c.get("/integration360/health")
ok(h.status_code == 200 and h.json().get("ok") is True and "sources" in h.json(), "GET /integration360/health answers with the sources", h.text[:200])
e = c.get("/integration360/estate", params={"date": "2026-12-18"})
ok(e.status_code == 200 and len(e.json().get("pipelines", [])) > 0, "the estate lists the pipelines from the vendored pipelines.yml", e.text[:200])
p = c.get("/integration360/pipelines", params={"days": 14})
ok(p.status_code == 200 and "dags" in p.json(), "GET /integration360/pipelines has the console's contract")
col = c.get("/integration360/collection")
ok(col.status_code == 200 and col.json()["live_fallback"] is True and col.json()["reason"] == "nothing has been collected yet", "the collection ledger says nothing collected yet", col.text[:200])
cfg = c.get("/integration360/admin/config")
ok(cfg.status_code == 200 and any(x["key"] == "oracle" for x in cfg.json()["connectors"]) and cfg.json().get("writable") is False, "the admin page's config answers, read-only without I360_ADMIN_TOKEN", cfg.text[:200])
import time as _t  # noqa: E402
t0 = _t.time(); ad = c.get("/integration360/admin/status"); took = _t.time() - t0
ok(ad.status_code == 200 and len(ad.json()["connectors"]) == 15 and ad.json()["connectors"][0]["key"] == "store", "the admin status answers for every connector, the store first", ad.text[:200])
import integration360.admin as _adm  # noqa: E402
_orig = _adm.check
def _slow(key, transport=None):
    if key == "gateway":
        _t.sleep(3)
    return _orig(key, transport)
_adm.check = _slow
t0 = _t.time(); rows = _adm.check_all(timeout_s=1.0); took = _t.time() - t0
_adm.check = _orig
gw = next(r for r in rows if r["key"] == "gateway")
ok(gw["state"] == "failed" and "timed out" in gw["detail"] and took < 3, "a connector that hangs reports timed out and does not hold the others", (gw, round(took, 1)))
pl = c.get("/integration360/pipelines", params={"days": 14}).json()["pipelines"]
ok(pl["file-cash"]["dag_id"] == "bbh_file_ingestion" and pl["file-cash"]["transformation_dag_id"] == "bbh_transformation_dag" and pl["file-pos"]["dag_id"] == "bbh_file_ingestion" and pl["evt-txn"]["dag_id"] == "swp_transactions_events",
   "every file pipeline runs on the deployment's ingestion DAG with the transformation DAG beside it; the other channels keep their names", {k: v.get("dag_id") for k, v in pl.items()})
dag = c.get("/integration360/dag/swp_positions_processing")
ok(dag.status_code == 200 and dag.json()["available"] is False and "Airflow connectors are off" in dag.json()["reason"], "without Airflow the DAG endpoint says what to connect")
lv = c.get("/integration360/live/file-pos", params={"date": "2026-12-18"})
ok(lv.status_code == 200 and lv.json()["mode"] == "live" and lv.json()["status"] == "none", "the live read answers with nothing readable when no connector is on")
colr = c.post("/integration360/collect", json={"dates": ["2026-12-18"], "mode": "manual", "requested_by": "test"})
ok(colr.status_code == 200 and colr.json()["status"] == "succeeded", "a collection runs inside the CP 360 API and writes the ledger", colr.text[:200])
ok(c.get("/integration360/collection").json()["live_fallback"] is False, "after it, the ledger says collected")
hec = c.post("/services/collector/event", json={"event": {"kind": "run", "dag_id": "swp_positions_processing", "run_id": "r1", "state": "success"}})
ok(hec.status_code in (200, 401, 403), "the HEC collector path is mounted at the root", hec.status_code)
ok(c.get("/integration360/lineage/swp_positions_processing").status_code == 200, "the lineage route answers")

# the legacy CP 360-only router is not what is mounted: the ingest routes are the service's (202 on an unsigned accepted event)
ev = {"kind": "task", "dag_id": "swp_positions_processing", "run_id": "r1", "task_id": "x", "state": "success", "event_time": "2026-12-18T04:00:00+00:00"}
ing = c.post("/integration360/ingest/airflow", json=ev)
ok(ing.status_code in (202, 200), "the service's ingest route answers", ing.text[:200])

# when the package cannot import, the fallback answers the two routes the UI asks first with the reason
from fastapi import APIRouter  # noqa: E402
fr = APIRouter(); R._install_fallback(fr, "ModuleNotFoundError: No module named 'sqlalchemy'")
fapp = FastAPI(); fapp.include_router(fr); fc = TestClient(fapp)
fh = fc.get("/integration360/health")
ok(fh.status_code == 503 and fh.json()["mounted"] is False and "sqlalchemy" in fh.json()["error"] and "pip install" in fh.json()["fix"], "an unmounted package answers health with the reason and the fix")
ok(fc.get("/integration360/admin/config").status_code == 503, "and admin/config the same")

print(f"\n{'all embedded assertions pass' if not failed else str(failed) + ' assertion(s) failed'}")
sys.exit(1 if failed else 0)
