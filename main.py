import hashlib
import logging
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from starlette.exceptions import HTTPException
from starlette.middleware.gzip import GZipMiddleware

import config
from db_main import SessionLocal
from functionalities.geocoding import router as geocoding_router
from functionalities.monitoring import record_error
from routers import account, admin, insights, items, pickups, support

log = logging.getLogger("ecocollect")
FRONTEND = Path(__file__).parent / "frontend"

app = FastAPI(title="EcoCollect", debug=False, docs_url=None if config.IS_PRODUCTION else "/docs", redoc_url=None,
              openapi_url=None if config.IS_PRODUCTION else "/openapi.json")
app.state.pages = {"/"} | {f"/{p.name}" for p in FRONTEND.glob("*.html")}

# Old addresses keep working.
MOVED = {"/recyclables.html": "/Recyclables.html", "/help&faq.html": "/help.html", "/profile.html": "/settings.html",
         "/comingsoon.html": "/", "/test.html": "/signup_choice.html", "/ecopointsasliye.html": "/ecopoints.html",
         "/leaderboardasliye.html": "/leaderboard.html", "/reportselasliye.html": "/reports.html",
         "/index.html": "/", "/frontend/login.html": "/login.html", "/frontend/index.html": "/"}

CSP = ("default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
       "font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; "
       "frame-ancestors 'none'")


@app.middleware("http")
async def protect(request: Request, call_next):
    path = request.url.path
    if path in MOVED:
        return RedirectResponse(MOVED[path] + (f"?{request.url.query}" if request.url.query else ""), 301)
    # CSRF: a change must come from our own pages. Browsers always send Origin on cross-site requests,
    # and other sites can't add the custom header without our permission.
    if path.startswith("/api/") and request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("origin")
        same_host = origin and urlsplit(origin).netloc == request.headers.get("host")
        if (origin and not same_host and origin not in config.ALLOWED_ORIGINS) \
                or request.headers.get("x-requested-with") != "EcoCollect":
            return JSONResponse({"detail": "This request was blocked for your safety."}, 403)
        if int(request.headers.get("content-length") or 0) > 7 * 1024 * 1024:
            return JSONResponse({"detail": "That is too large."}, 413)
    try:
        response = await call_next(request)
    except Exception as exc:
        log.exception("Unhandled error on %s", path)
        record_error("server", path, f"{type(exc).__name__}")
        response = JSONResponse({"detail": "Something went wrong on our side. Please try again."}, 500) \
            if path.startswith("/api/") else FileResponse(FRONTEND / "500.html", 500)
    headers = response.headers
    if not path.startswith(("/docs", "/openapi")):
        headers["Content-Security-Policy"] = CSP
    headers["X-Content-Type-Options"] = "nosniff"
    headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    headers["Permissions-Policy"] = "geolocation=(self), camera=(self), microphone=()"
    if config.IS_PRODUCTION:
        headers["Strict-Transport-Security"] = "max-age=31536000"
    if path.startswith("/api/"):
        headers.setdefault("Cache-Control", "no-store")
    elif path.startswith(("/assets/fonts/", "/assets/film/")) and response.status_code in (200, 206, 304):
        headers["Cache-Control"] = "public, max-age=31536000, immutable"
    else:
        headers["Cache-Control"] = "no-cache"  # always check for a newer version
    return response


app.add_middleware(GZipMiddleware, minimum_size=800)


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    if exc.status_code == 404 and not request.url.path.startswith("/api/"):
        return FileResponse(FRONTEND / "404.html", 404)
    return JSONResponse({"detail": exc.detail}, exc.status_code, headers=exc.headers)


@app.exception_handler(RequestValidationError)
async def invalid(_: Request, exc: RequestValidationError):
    """One readable sentence, plus the field, so the form can point at it."""
    first = exc.errors()[0]
    field = next((str(p) for p in reversed(first["loc"]) if isinstance(p, str) and p != "body"), "")
    message = first["msg"].removeprefix("Value error, ")
    label = field.replace("_", " ").capitalize()
    return JSONResponse({"detail": f"{label}: {message}" if label else message, "field": field}, 422)


@app.get("/healthz", include_in_schema=False)
def health():
    with SessionLocal() as db:
        db.execute(text("select 1"))
    return {"ok": True}


for module in (account, items, pickups, insights, support, admin):
    app.include_router(module.router)
app.include_router(geocoding_router)
TYPES = {".html": "text/html", ".xml": "application/xml", ".txt": "text/plain"}


@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
@app.api_route("/{name}", methods=["GET", "HEAD"], include_in_schema=False)
def page(request: Request, name: str = "index.html"):
    """Pages, robots.txt and sitemap.xml. __SITE__ becomes the public address, which search engines need in full."""
    file = FRONTEND / name
    if file.suffix not in TYPES or file.parent != FRONTEND or not file.is_file():
        raise HTTPException(404)
    body = file.read_text(encoding="utf-8").replace("__SITE__", config.PUBLIC_URL)
    etag = f'W/"{hashlib.sha256(body.encode()).hexdigest()[:24]}"'
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers={"ETag": etag})
    return Response(body, media_type=TYPES[file.suffix], headers={"ETag": etag})


app.mount("/", StaticFiles(directory=FRONTEND), name="frontend")
