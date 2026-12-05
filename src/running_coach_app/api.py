"""FastAPI application with a public health check and compiled frontend."""

from __future__ import annotations

import os
import re
import json
from pathlib import Path
from typing import Final
from uuid import UUID

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi import Path as ApiPath
from starlette.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from .dashboard import load_plan
from .garmin_data import list_activities, load_activity, route_svg
from .progress_data import load_efforts, load_progress
from .other_data import load_other
from .training_data import (
    TrainingConflict,
    TrainingUnavailable,
    load_calendar,
    load_library,
    load_session,
    load_training_progress,
    load_workout,
    save_workout,
)

HEALTH_RESPONSE: Final[dict[str, str]] = {
    "status": "ok",
    "service": "running-coach",
    "api_version": "1",
}


def default_frontend_directory() -> Path:
    configured_root = os.environ.get("RUNNING_COACH_PROJECT_ROOT")
    project_root = (
        Path(configured_root).expanduser().resolve()
        if configured_root
        else Path(__file__).resolve().parents[2]
    )
    return project_root / "frontend" / "dist"


def training_response(loader, *args) -> JSONResponse:
    try:
        result = loader(*args)
    except TrainingUnavailable:
        raise HTTPException(status_code=503, detail="Training data is unavailable. Run the running data upgrade.") from None
    except TrainingConflict:
        raise HTTPException(status_code=409, detail="This workout log changed. Reload it before editing.") from None
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
    if result is None:
        raise HTTPException(status_code=404, detail="Training entry not found")
    return JSONResponse(result, headers={"Cache-Control": "private, no-store"})


async def training_write_payload(request: Request) -> dict:
    host = request.headers.get("host", "")
    origin = request.headers.get("origin")
    if not re.fullmatch(r"(?:127\.0\.0\.1|localhost)(?::[0-9]{1,5})?", host) or origin != f"http://{host}":
        raise HTTPException(status_code=403, detail="Workout logging requires the local dashboard origin")
    if request.headers.get("content-type", "").split(";", 1)[0].lower() != "application/json":
        raise HTTPException(status_code=415, detail="Use a JSON workout payload")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > 128 * 1024:
            raise HTTPException(status_code=413, detail="Workout log is too large")
        body.extend(chunk)
    try:
        result = json.loads(body)
    except (ValueError, UnicodeError, RecursionError):
        raise HTTPException(status_code=422, detail="Invalid workout JSON") from None
    if not isinstance(result, dict):
        raise HTTPException(status_code=422, detail="Use a JSON workout object")
    return result


def create_app(
    frontend_directory: Path | None = None, project_root: Path | None = None
) -> FastAPI:
    app = FastAPI(title="Running Coach", version="1", docs_url=None, redoc_url=None)
    root = project_root or Path(__file__).resolve().parents[2]

    @app.get("/api/health", response_class=JSONResponse)
    async def health() -> dict[str, str]:
        return dict(HEALTH_RESPONSE)

    @app.get("/api/plan", response_class=JSONResponse)
    async def plan() -> dict:
        try:
            return load_plan(root)
        except FileNotFoundError:
            raise HTTPException(
                status_code=503, detail="Private running data is unavailable"
            ) from None

    @app.get("/api/activities", response_class=JSONResponse)
    async def activities(
        sport: str | None = None,
        cursor: str | None = None,
        limit: int = Query(20, ge=1, le=50),
        start: str | None = None,
        end: str | None = None,
        verified: bool = False,
    ) -> dict:
        try:
            return list_activities(root, sport, cursor, limit, start, end, verified)
        except FileNotFoundError:
            raise HTTPException(
                status_code=503, detail="GarminDB activities are unavailable"
            ) from None
        except ValueError:
            raise HTTPException(
                status_code=400, detail="Invalid activity filter"
            ) from None

    @app.get("/api/progress", response_class=JSONResponse)
    async def progress(
        range: str = "3m", sport: str = "running", metric: str = "distance"
    ) -> dict:
        try:
            return load_progress(root, range, sport, metric)
        except FileNotFoundError:
            raise HTTPException(
                status_code=503, detail="GarminDB activities are unavailable"
            ) from None
        except ValueError:
            raise HTTPException(
                status_code=400, detail="Invalid progress filter"
            ) from None

    @app.get("/api/progress/efforts", response_class=JSONResponse)
    async def efforts() -> dict:
        try:
            return load_efforts(root)
        except FileNotFoundError:
            raise HTTPException(
                status_code=503, detail="GarminDB activities are unavailable"
            ) from None

    @app.get("/api/other", response_class=JSONResponse)
    async def other(range: str = "1m") -> dict:
        try:
            return load_other(root, range)
        except FileNotFoundError:
            raise HTTPException(
                status_code=503, detail="Local recovery data is unavailable"
            ) from None
        except ValueError:
            raise HTTPException(
                status_code=400, detail="Invalid recovery range"
            ) from None

    @app.get("/api/training/calendar")
    def training_calendar(month: str | None = None) -> JSONResponse:
        return training_response(load_calendar, root, month)

    @app.get("/api/training/library")
    def training_library() -> JSONResponse:
        return training_response(load_library, root)

    @app.get("/api/training/sessions/{session_id}")
    def training_session(session_id: int = ApiPath(ge=1, le=2**63 - 1)) -> JSONResponse:
        return training_response(load_session, root, session_id)

    @app.get("/api/training/logs/{workout_id}")
    def training_log(workout_id: UUID) -> JSONResponse:
        return training_response(load_workout, root, str(workout_id))

    @app.put("/api/training/logs/{workout_id}")
    @app.patch("/api/training/logs/{workout_id}")
    async def log_training(workout_id: UUID, request: Request) -> JSONResponse:
        payload = await training_write_payload(request)
        return await run_in_threadpool(training_response, save_workout, root, str(workout_id), payload, request.method == "PATCH")

    @app.get("/api/training/progress")
    def training_progress(
        exercise: str | None = Query(None, max_length=80), weeks: int = Query(12, ge=1, le=52)
    ) -> JSONResponse:
        return training_response(load_training_progress, root, exercise, weeks)

    @app.get("/api/activities/{activity_id}/route.svg")
    async def activity_route(activity_id: str) -> Response:
        try:
            svg = route_svg(root, activity_id)
        except FileNotFoundError:
            raise HTTPException(
                status_code=503, detail="GarminDB activities are unavailable"
            ) from None
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid activity ID") from None
        if svg is None:
            raise HTTPException(status_code=404, detail="Route unavailable")
        return Response(
            svg,
            media_type="image/svg+xml",
            headers={"Cache-Control": "private, no-store"},
        )

    @app.get("/api/activities/{activity_id}", response_class=JSONResponse)
    async def activity(activity_id: str) -> dict:
        try:
            result = load_activity(root, activity_id)
        except FileNotFoundError:
            raise HTTPException(
                status_code=503, detail="GarminDB activities are unavailable"
            ) from None
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid activity ID") from None
        if result is None:
            raise HTTPException(status_code=404, detail="Activity not found")
        return result

    static_directory = frontend_directory or default_frontend_directory()
    if static_directory.is_dir():
        index = static_directory / "index.html"

        @app.get("/plan", include_in_schema=False)
        @app.get("/progress", include_in_schema=False)
        @app.get("/training", include_in_schema=False)
        @app.get("/activities", include_in_schema=False)
        @app.get("/other", include_in_schema=False)
        async def frontend_page() -> FileResponse:
            return FileResponse(index, media_type="text/html")

        @app.get("/activities/{activity_id}", include_in_schema=False)
        async def frontend_activity(activity_id: str) -> FileResponse:
            if not re.fullmatch(r"garmin:[0-9]+", activity_id):
                raise HTTPException(status_code=404, detail="Page not found")
            return FileResponse(index, media_type="text/html")

        app.mount(
            "/", StaticFiles(directory=static_directory, html=True), name="frontend"
        )

    return app


app = create_app()
