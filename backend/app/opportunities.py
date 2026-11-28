from datetime import date as CalendarDate
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import String, Text, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.core.database import Base, get_db
from app.auth import require_staff

router = APIRouter(tags=["opportunities"])


class Opportunity(Base):
    __tablename__ = "opportunities"

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(120))
    location: Mapped[str] = mapped_column(String(120))
    description: Mapped[str] = mapped_column(Text)
    date: Mapped[CalendarDate | None]
    time: Mapped[str | None] = mapped_column(String(60))
    volunteers: Mapped[int | None]
    requirements: Mapped[str | None] = mapped_column(Text)
    contact: Mapped[str | None] = mapped_column(String(160))


class OpportunityCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=120)
    location: str = Field(min_length=1, max_length=120)
    description: str = Field(min_length=1, max_length=2000)
    date: CalendarDate | None = None
    time: str | None = Field(default=None, max_length=60)
    volunteers: int | None = Field(default=None, ge=1, le=100000)
    requirements: str | None = Field(default=None, max_length=2000)
    contact: str | None = Field(default=None, max_length=160)


class OpportunityRead(OpportunityCreate):
    model_config = ConfigDict(from_attributes=True)

    id: int


Database = Annotated[Session, Depends(get_db)]


@router.get("/opportunities", response_model=list[OpportunityRead])
def list_opportunities(db: Database):
    return db.scalars(select(Opportunity).order_by(Opportunity.id.desc())).all()


@router.post("/opportunities", response_model=OpportunityRead, status_code=201, dependencies=[Depends(require_staff)])
def create_opportunity(payload: OpportunityCreate, db: Database):
    opportunity = Opportunity(**payload.model_dump())
    db.add(opportunity)
    db.commit()
    db.refresh(opportunity)
    return opportunity


def get_opportunity(item_id, db):
    opportunity = db.get(Opportunity, item_id)
    if not opportunity:
        raise HTTPException(404, "Opportunity not found")
    return opportunity


@router.put("/opportunities/{item_id}", response_model=OpportunityRead, dependencies=[Depends(require_staff)])
def update_opportunity(item_id: int, payload: OpportunityCreate, db: Database):
    opportunity = get_opportunity(item_id, db)
    for key, value in payload.model_dump().items():
        setattr(opportunity, key, value)
    db.commit()
    db.refresh(opportunity)
    return opportunity


@router.delete("/opportunities/{item_id}", status_code=204, dependencies=[Depends(require_staff)])
def delete_opportunity(item_id: int, db: Database):
    from sqlalchemy import update
    from app.models import Submission
    db.execute(update(Submission).where(Submission.opportunity_id == item_id).values(opportunity_id=None))
    db.delete(get_opportunity(item_id, db))
    db.commit()

