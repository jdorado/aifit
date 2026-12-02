"""Device sessions: a cookie minted only after a verified Privy sign-in.

The token is random, stored as a SHA-256 hash, expires after 90 days (renewed by
every GET /v1/device/me) and is revoked by deleting its document. A cookie
resolves to the same verified Privy subject that minted it.
"""
import hashlib
import os
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import Response

COOKIE = "aifit_device"
LIFETIME = timedelta(days=90)
# The app origin proxies the device endpoints so Safari sees a first-party
# Set-Cookie (it caps cookies set by a differently addressed server at 7 days);
# the cookie is scoped to the site so credentialed calls to the API host carry it.
COOKIE_DOMAIN = os.getenv("AIFIT_DEVICE_COOKIE_DOMAIN", "").strip() or None


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def set_cookie(response: Response, token: str) -> None:
    response.set_cookie(COOKIE, token, max_age=int(LIFETIME.total_seconds()), path="/",
                        domain=COOKIE_DOMAIN, httponly=True, secure=True, samesite="lax")


def clear_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE, path="/", domain=COOKIE_DOMAIN, httponly=True, secure=True, samesite="lax")


async def ensure_indexes(db) -> None:
    await db.device_sessions.create_index("token_hash", unique=True)
    await db.device_sessions.create_index("expires_at", expireAfterSeconds=0)


async def mint(db, subject: str, email: str | None) -> str:
    token = secrets.token_urlsafe(32)
    now = datetime.now(UTC)
    await db.device_sessions.insert_one({
        "token_hash": _digest(token), "subject": subject, "email": email,
        "created_at": now, "expires_at": now + LIFETIME,
    })
    return token


async def lookup(db, token: str | None, *, renew: bool = False) -> dict | None:
    """The live session for a cookie token, or None when unknown, revoked or expired."""
    if not isinstance(token, str) or not token:
        return None
    now = datetime.now(UTC)
    query = {"token_hash": _digest(token), "expires_at": {"$gt": now}}
    if renew:
        return await db.device_sessions.find_one_and_update(
            query, {"$set": {"expires_at": now + LIFETIME, "last_seen_at": now}})
    return await db.device_sessions.find_one(query)


async def revoke(db, token: str | None) -> None:
    if isinstance(token, str) and token:
        await db.device_sessions.delete_one({"token_hash": _digest(token)})
