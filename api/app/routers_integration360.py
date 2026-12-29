"""Integration 360 inside the CP 360 API.

The `integration360` package (vendored under api/integration360, see its VENDORED.md) is the whole
service: adapters for Airflow, dbt, the Oracle control, stage 2 and target schemas; the verdict,
gate, reconciliation and gap engines; the collection ledger; column lineage; the connector admin.
This module mounts its routers on the CP 360 app and gives them what they expect on app.state, so
there is one API, one database and one deployment. The UI reaches it at /api/integration360/...

What `attach(app)` does, once, at import of the CP 360 app:
  * defaults the package's config files to the vendored copies (I360_PIPELINES_FILE and friends),
    its store to the CP 360 database (I360_STORE_URL falls back to CP_CATALOG_DB_DSN inside the
    package), and its secrets file to a writable path (I360_SECRETS_FILE, default /tmp/i360.env);
  * loads that secrets file (what Admin saved) into the environment, builds Settings and Sources,
    creates the store tables when they are missing, and puts both on app.state;
  * starts the in-process collection cycle when I360_OBSERVE_EVERY_S is above zero (0 when the
    integration360_collect Airflow DAG is the collector).

The previous CP 360-only ingest routes (the same paths, a smaller contract) live on in
_legacy_integration360_router.py for reference and are no longer mounted.
"""
from __future__ import annotations

import logging
import os
from pathlib import Path

from fastapi import APIRouter

log = logging.getLogger("cp.api.integration360")

HERE = Path(__file__).resolve().parent
PKG = HERE.parent / "integration360"           # api/integration360, vendored

router = APIRouter()
_state: dict = {"attached": False, "error": None}


LOCAL = HERE.parent / "config" / "integration360"   # api/config/integration360: this deployment's own copies, which win over the vendored ones


def _defaults() -> None:
    cfg = PKG / "config"
    for env, name in (("I360_PIPELINES_FILE", "pipelines.yml"), ("I360_RULES_FILE", "rules.yml"), ("I360_TAXONOMY_FILE", "taxonomy.yml"), ("I360_DATASETS_FILE", "datasets.yml"),
                      ("I360_SCHEMA_REGISTRY_FILE", "schema_registry.yml")):
        if not os.environ.get(env, "").strip():
            os.environ[env] = str(LOCAL / name) if (LOCAL / name).exists() else str(cfg / name)
    if not os.environ.get("I360_SECRETS_FILE", "").strip():
        os.environ["I360_SECRETS_FILE"] = os.environ.get("I360_SECRETS_FILE_DEFAULT", "/tmp/i360.env")


def _mount() -> None:
    """The package's routers onto this module's router: the API under /integration360 and the HEC collector path at the root."""
    from integration360.api import api, hec
    router.include_router(api)
    router.include_router(hec)


def _install_fallback(r: APIRouter, error: str) -> None:
    """When the package cannot be imported (a dependency missing from the API's environment, usually), answer the two routes
    the UI asks first with the reason, so the Admin page says what to install instead of "not reachable"."""
    from fastapi.responses import JSONResponse
    body = {"ok": False, "mounted": False, "error": error,
            "fix": "install the API's dependencies (pip install -r api/requirements.txt: sqlalchemy, httpx, PyYAML, sqlglot, psycopg) and restart the API"}

    @r.get("/integration360/health")
    def health_not_mounted():
        return JSONResponse(body, status_code=503)

    @r.get("/integration360/admin/config")
    def admin_not_mounted():
        return JSONResponse(body, status_code=503)


try:
    _defaults()
    _mount()
except Exception as e:  # noqa: BLE001
    _state["error"] = f"{type(e).__name__}: {e}"
    log.warning("Integration 360 routers not mounted: %s", _state["error"])
    _install_fallback(router, _state["error"])


DATAPOINT_MODULE = "datapoint_values"


def value_guard(request):
    """The gate on data point values: CP 360's module entitlement, server-side. Returns the user for the audit line."""
    from .security import current_user, enforcing, require_module
    if not enforcing():
        return current_user(request)
    return require_module(DATAPOINT_MODULE)(request)


def attach(app, start_scheduler: bool | None = None) -> dict:
    """Give the mounted routers their Sources and Settings on app.state; create the store; start the cycle. Idempotent."""
    if _state["attached"]:
        return _state
    try:
        from integration360.adapters import build
        from integration360.admin import load_env_file
        from integration360.config import reset_settings, settings
        from integration360.engine.scheduler import Scheduler
        from integration360.store import db
        if load_env_file():
            reset_settings()
        s = settings()
        db.engine()                                   # creates the i360_* tables when they are missing
        src = build(s)
        app.state.settings = s
        app.state.sources = src
        # data point values (holdings, amounts) are read live behind CP 360's own entitlement: the datapoint_values module,
        # granted per person by a security administrator. With enforcement off the open user passes, as everywhere else.
        app.state.value_guard = value_guard
        sch = Scheduler(src)
        app.state.scheduler = sch
        if start_scheduler if start_scheduler is not None else s.observe_every_s > 0:
            sch.start()
        _state.update(attached=True, store=db.normalize_url(s.store_url).split("@")[-1] if "@" in str(s.store_url) else str(s.store_url),
                      sources={k: v.get("available") for k, v in src.status().items()}, scheduler=sch.every)
        log.info("Integration 360 attached: store=%s sources_on=%s", _state["store"], [k for k, v in _state["sources"].items() if v])
    except Exception as e:  # noqa: BLE001
        _state["error"] = f"{type(e).__name__}: {e}"
        log.warning("Integration 360 not attached: %s", _state["error"])
    return _state


def status() -> dict:
    return dict(_state)
