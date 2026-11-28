import hmac
import secrets
import time
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from app.auth import Bearer, Database, DUMMY_HASH, digest, limit_login, password_hash
from app.models import Short, Submission, Volunteer, VolunteerSession
from app.opportunities import get_opportunity

router = APIRouter(tags=["volunteers"])


class Credentials(BaseModel):
    email: str = Field(max_length=160, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: str = Field(min_length=1, max_length=200)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, value):
        return value.strip().lower() if isinstance(value, str) else value


class Registration(Credentials):
    name: Short
    password: str = Field(min_length=8, max_length=200, pattern=r"[\p{P}\p{S}]")

    @field_validator("name")
    @classmethod
    def check_name(cls, value):
        if not value.strip():
            raise ValueError("Enter your name")
        return value.strip()


def start_session(account, db, response):
    token = secrets.token_urlsafe(32)
    now = int(time.time())
    db.execute(delete(VolunteerSession).where(VolunteerSession.expires <= now))
    db.add(VolunteerSession(token_hash=digest(token), volunteer_id=account.id, expires=now + 8 * 3600))
    db.commit()
    response.headers["Cache-Control"] = "no-store"
    return {"token": token}


@router.post("/register", status_code=201, dependencies=[Depends(limit_login)])
def register(payload: Registration, db: Database, response: Response):
    account = Volunteer(name=payload.name, email=payload.email, password_hash=password_hash(payload.password))
    db.add(account)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Unable to register this email. Try signing in.")
    return start_session(account, db, response)


@router.post("/login", dependencies=[Depends(limit_login)])
def login(payload: Credentials, db: Database, response: Response):
    account = db.scalar(select(Volunteer).where(Volunteer.email == payload.email))
    expected = account.password_hash if account else DUMMY_HASH
    if not hmac.compare_digest(expected, password_hash(payload.password, expected.split(":")[0])) or not account:
        raise HTTPException(401, "Incorrect email or password")
    return start_session(account, db, response)


def require_volunteer(db: Database, credentials: Bearer):
    session = db.get(VolunteerSession, digest(credentials.credentials)) if credentials else None
    if not session or session.expires <= time.time():
        raise HTTPException(401, "Please sign in to your volunteer account")
    return session


Session = Annotated[VolunteerSession, Depends(require_volunteer)]


@router.post("/logout", status_code=204)
def logout(db: Database, session: Session):
    db.delete(session)
    db.commit()


@router.get("/applications")
def history(db: Database, session: Session, response: Response):
    response.headers["Cache-Control"] = "no-store"
    rows = db.scalars(select(Submission).where(Submission.volunteer_id == session.volunteer_id).order_by(Submission.id.desc()))
    return [{"id": r.id, "opportunity_id": r.opportunity_id, "title": r.subject, "status": r.status, "created": r.created} for r in rows]


class Application(BaseModel):
    opportunity_id: int | None = Field(default=None, gt=0)
    description: str = Field(default="", max_length=500)


@router.post("/applications", status_code=201)
def apply(payload: Application, db: Database, session: Session):
    account = db.get(Volunteer, session.volunteer_id)
    title = get_opportunity(payload.opportunity_id, db).title if payload.opportunity_id else "General volunteer interest"
    db.add(Submission(kind="volunteer", volunteer_id=account.id, opportunity_id=payload.opportunity_id or 0,
                      name=account.name, method="Email", contact=account.email, subject=title, description=payload.description))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "You already applied for this opportunity")
    return {"received": True}
