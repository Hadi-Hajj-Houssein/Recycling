"""
Server-side reverse geocoding proxy (free, via OpenStreetMap Nominatim).

Why this sits on the backend instead of the browser calling Nominatim directly:
- Nominatim's usage policy requires a real, identifying User-Agent. Browsers
  refuse to let JS set that header, so a direct client-side call can't comply
  properly — a server-side call can.
- It centralizes the "max 1 request/second" limit across every user of your
  app instead of trusting each browser to behave.
- It lets you cache repeat lookups and validate/round coordinates before
  anything reaches the database.

Precision: requests zoom=18 (building level) instead of city level, and
assembles the location string from the most specific component Nominatim
returns (house number + road) down to the least specific (country), so two
different addresses in the same city no longer collapse into an identical
string.

Setup:
    pip install httpx
    # In your main FastAPI app file:
    from geocoding import router as geocoding_router
    app.include_router(geocoding_router)

Before going to production:
    - Replace USER_AGENT below with your real app name + a contact email.
      Nominatim will block/throttle requests that don't identify a real app.
"""
import time
import asyncio
from typing import Annotated

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from functionalities.auth import get_curr_user_id

router = APIRouter(prefix="/geo", tags=["geocoding"])

NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse"
USER_AGENT = "EcoCycle/1.0 (ecocycle0000@gmail.com)"

# ── Rate limiting (Nominatim allows ~1 req/sec, shared across ALL your users) ──
_last_request_time = 0.0
_MIN_INTERVAL = 1.05
_lock = asyncio.Lock()

# ── Tiny in-memory cache ──
# Rounded to 4 decimal places (~11m grid) rather than 3 (~111m) — coarser
# rounding was collapsing genuinely different addresses onto the same cached
# result, which looked like the location "wasn't updating."
_CACHE_TTL = 60 * 60 * 24  # 24h
_cache: dict[tuple, tuple[float, dict]] = {}


def _cache_key(lat: float, lon: float) -> tuple:
    return (round(lat, 4), round(lon, 4))


class ReverseGeocodeRequest(BaseModel):
    latitude: Annotated[float, Field(ge=-90, le=90)]
    longitude: Annotated[float, Field(ge=-180, le=180)]


def _format_address(address: dict) -> str:
    """Build a concise location string, preferring the most specific detail
    Nominatim gave us (house number + street) down to the least specific
    (country), skipping whichever pieces are missing."""
    street = " ".join(filter(None, [address.get("house_number"), address.get("road")])).strip()
    locality = street or address.get("neighbourhood") or address.get("suburb")

    city = (
        address.get("city")
        or address.get("town")
        or address.get("village")
        or address.get("municipality")
        or address.get("county")
    )
    state = address.get("state")
    country = address.get("country")

    parts = []
    if locality and locality != city:
        parts.append(locality)
    if city:
        parts.append(city)
    elif state:
        parts.append(state)
    if country:
        parts.append(country)

    return ", ".join(parts)


async def _throttled_get(params: dict) -> dict:
    global _last_request_time
    async with _lock:
        wait = _MIN_INTERVAL - (time.monotonic() - _last_request_time)
        if wait > 0:
            await asyncio.sleep(wait)
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                NOMINATIM_URL,
                params=params,
                headers={"User-Agent": USER_AGENT, "Accept-Language": "en"},
            )
        _last_request_time = time.monotonic()
    resp.raise_for_status()
    return resp.json()


@router.post("/reverse")
async def reverse_geocode(
    payload: ReverseGeocodeRequest,
    user_id: int = Depends(get_curr_user_id),
):
    """Turn lat/lng into a human-readable, building-level location string."""
    key = _cache_key(payload.latitude, payload.longitude)
    cached = _cache.get(key)
    if cached and (time.time() - cached[0] < _CACHE_TTL):
        return cached[1]

    try:
        data = await _throttled_get({
            "format": "jsonv2",
            "lat": payload.latitude,
            "lon": payload.longitude,
            "zoom": 18,           # building level, not city level
            "addressdetails": 1,
        })
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Location lookup timed out, please try again")
    except httpx.HTTPStatusError:
        raise HTTPException(status_code=502, detail="Location lookup failed, please try again later")
    except httpx.RequestError:
        # DNS/connection failures land here, not in the two branches above —
        # without this, an outage upstream would surface as a raw 500.
        raise HTTPException(status_code=502, detail="Could not reach the location service, please try again later")

    address = data.get("address") or {}
    formatted = _format_address(address)

    if not formatted:
        # Structured address came back empty (happens in sparsely-mapped
        # areas) — fall back to a trimmed version of Nominatim's own
        # free-form name instead of giving up and returning nothing.
        display_name = data.get("display_name") or ""
        formatted = ", ".join(part.strip() for part in display_name.split(",")[:3] if part.strip())

    result = {
        "location": formatted or None,
        "latitude": payload.latitude,
        "longitude": payload.longitude,
    }
    _cache[key] = (time.time(), result)
    return result