from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import ValidationError
from sqlalchemy import select

from app.auth import Database, require_staff
from app.models import CONTENT_TYPES, Content, Input, OptionalText, Short, Submission

public = APIRouter()
admin = APIRouter(prefix="/admin", dependencies=[Depends(require_staff)])
Kind = Literal["services", "events", "news", "faq", "profile"]
SubmissionKind = Literal["help", "volunteer", "contact"]


def record(item):
    return {"id": item.id, **item.data}


def collection(kind, db):
    return db.scalars(select(Content).where(Content.kind == kind).order_by(Content.id.desc())).all()


@public.get("/content/{kind}")
def public_content(kind: Kind, db: Database):
    items = [record(item) for item in collection(kind, db)]
    if kind == "news":
        today = date.today().isoformat()
        return sorted((item for item in items if item["date"] <= today), key=lambda item: item["date"], reverse=True)
    if kind == "events":
        return sorted(items, key=lambda item: (item["date"], item["time"]))
    return items


@admin.get("/content/{kind}")
def admin_content(kind: Kind, db: Database):
    return [record(item) for item in collection(kind, db)]


def checked_content(kind, payload):
    try:
        return CONTENT_TYPES[kind].model_validate(payload).model_dump(mode="json")
    except ValidationError as error:
        raise HTTPException(422, error.errors(include_context=False, include_input=False)) from error


@admin.post("/content/{kind}", status_code=201)
def create_content(kind: Kind, payload: dict, db: Database):
    if kind == "profile" and collection(kind, db):
        raise HTTPException(409, "Edit the existing organization profile")
    item = Content(kind=kind, data=checked_content(kind, payload))
    db.add(item)
    db.commit()
    db.refresh(item)
    return record(item)


def find_content(kind, item_id, db):
    item = db.get(Content, item_id)
    if not item or item.kind != kind:
        raise HTTPException(404, "Content not found")
    return item


@admin.put("/content/{kind}/{item_id}")
def update_content(kind: Kind, item_id: int, payload: dict, db: Database):
    item = find_content(kind, item_id, db)
    item.data = checked_content(kind, payload)
    db.commit()
    db.refresh(item)
    return record(item)


@admin.delete("/content/{kind}/{item_id}", status_code=204)
def delete_content(kind: Kind, item_id: int, db: Database):
    db.delete(find_content(kind, item_id, db))
    db.commit()


class Message(Input):
    name: Short
    method: Literal["Email", "Phone call", "WhatsApp"]
    contact: Short
    subject: Short
    description: OptionalText = ""


@public.post("/submissions/{kind}", status_code=201)
def submit(kind: SubmissionKind, payload: Message, db: Database):
    item = Submission(kind=kind, **payload.model_dump())
    db.add(item)
    db.commit()
    return {"received": True}


@admin.get("/submissions")
def inbox(db: Database, response: Response):
    response.headers["Cache-Control"] = "no-store"
    items = db.scalars(select(Submission).order_by(Submission.id.desc())).all()
    return [
        {
            "id": item.id, "kind": item.kind, "name": item.name, "method": item.method,
            "contact": item.contact, "subject": item.subject, "description": item.description,
            "status": item.status, "created": item.created,
        }
        for item in items
    ]


class Review(Input):
    status: Literal["New", "In progress", "Approved", "Rejected", "Closed"]


@admin.patch("/submissions/{item_id}")
def review(item_id: int, payload: Review, db: Database):
    item = db.get(Submission, item_id)
    if not item:
        raise HTTPException(404, "Submission not found")
    if item.kind == "contact" and payload.status in {"Approved", "Rejected"}:
        raise HTTPException(422, "Contact messages do not require an approval decision")
    item.status = payload.status
    db.commit()
    return {"status": payload.status}
