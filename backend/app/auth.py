import hashlib
import hmac
import secrets
import time
from collections import OrderedDict
from threading import Lock
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import delete

from app.core.database import get_db
from app.models import Staff, StaffSession
from sqlalchemy.orm import Session

Database = Annotated[Session, Depends(get_db)]
Bearer = Annotated[HTTPAuthorizationCredentials | None, Depends(HTTPBearer(auto_error=False))]
router = APIRouter()
DUMMY_HASH = "0" * 32 + ":" + "0" * 128
ATTEMPTS: OrderedDict[str, tuple[float, int]] = OrderedDict()
ATTEMPTS_LOCK = Lock()


def limit_login(request: Request):
    address = request.client.host if request.client else "unknown"
    now = time.monotonic()
    with ATTEMPTS_LOCK:
        while ATTEMPTS and next(iter(ATTEMPTS.values()))[0] <= now:
            ATTEMPTS.popitem(last=False)
        if address not in ATTEMPTS and len(ATTEMPTS) >= 4096:
            raise HTTPException(429, "Sign-in is busy. Please try again later.")
        deadline, count = ATTEMPTS.get(address, (now + 300, 0))
        if count >= 15:
            raise HTTPException(429, "Too many sign-in attempts. Try again in five minutes.")
        ATTEMPTS[address] = (deadline, count + 1)


def password_hash(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    key = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=32768, r=8, p=1, maxmem=64 * 1024 * 1024)
    return f"{salt}:{key.hex()}"


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def require_staff(db: Database, credentials: Bearer) -> StaffSession:
    session = db.get(StaffSession, digest(credentials.credentials)) if credentials else None
    if not session or session.expires <= int(time.time()):
        raise HTTPException(401, "Staff sign-in required", headers={"WWW-Authenticate": "Bearer"})
    return session


class Login(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=200)


@router.post("/login", dependencies=[Depends(limit_login)])
def login(payload: Login, db: Database, response: Response):
    account = db.get(Staff, payload.username.strip().lower())
    expected = account.password_hash if account else DUMMY_HASH
    if not hmac.compare_digest(expected, password_hash(payload.password, expected.split(":")[0])) or not account:
        raise HTTPException(401, "Incorrect username or password")

    now = int(time.time())
    db.execute(delete(StaffSession).where(StaffSession.expires <= now))
    token = secrets.token_urlsafe(32)
    db.add(StaffSession(token_hash=digest(token), username=account.username, expires=now + 8 * 3600))
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return {"token": token}


@router.post("/logout", status_code=204)
def logout(db: Database, session: Annotated[StaffSession, Depends(require_staff)]):
    db.delete(session)
    db.commit()
