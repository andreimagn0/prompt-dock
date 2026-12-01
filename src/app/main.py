import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from time import perf_counter

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

import app.models
from app.api.v1.routes import api_router
from app.core.database import Base, engine
from app.core.security_headers import SecurityHeadersMiddleware
from app.core.settings import settings


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("app.request")


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Create missing tables when the server starts.

    This runs at startup rather than on import so that importing the app
    (for example during test collection) does not need a live database.
    Connection errors still propagate and stop the server from starting.
    """

    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    lifespan=lifespan,
)


# Middleware added later wraps the ones added earlier, so the order of
# requests passing through is: security headers -> trusted host -> request
# logging -> CORS -> routes.

# Only the listed origins may call the API from a browser. Settings refuses
# "*" because credentials (the login cookie) are allowed.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def log_requests(request: Request, call_next):
    # Log the method, path and status only. Query strings, headers, cookies
    # and bodies can carry passwords or tokens, so they are never logged.
    start_time = perf_counter()

    try:
        response = await call_next(request)
    except Exception:
        logger.exception(
            "Request failed: %s %s",
            request.method,
            request.url.path,
        )
        raise

    duration = perf_counter() - start_time

    logger.info(
        "%s %s -> %s (%.3fs)",
        request.method,
        request.url.path,
        response.status_code,
        duration,
    )

    return response


@app.exception_handler(RequestValidationError)
async def validation_error_without_input(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    """Same 422 body as FastAPI's default, minus each error's "input".

    The default echoes the submitted value, and for a missing field the whole
    request body, which would send passwords back in the response.
    """

    errors = [
        {key: value for key, value in error.items() if key != "input"}
        for error in exc.errors()
    ]
    return JSONResponse(status_code=422, content={"detail": jsonable_encoder(errors)})


# Reject requests whose Host header is not ours (host header injection).
app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.trusted_hosts)
app.add_middleware(SecurityHeadersMiddleware)


app.include_router(api_router, prefix="/api/v1")
