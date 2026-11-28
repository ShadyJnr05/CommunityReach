from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, HttpUrl, TypeAdapter, field_validator
from sqlalchemy import JSON, DateTime, Index, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base

Short = Annotated[str, Field(min_length=1, max_length=160)]
Long = Annotated[str, Field(min_length=1, max_length=8000)]
OptionalText = Annotated[str, Field(max_length=500)]


class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class Illustrated(Input):
    image: OptionalText = ""

    @field_validator("image")
    @classmethod
    def validate_image(cls, value):
        if value.startswith("/api/v1/images/"):
            UUID(value.rsplit("/", 1)[1])
        elif value:
            TypeAdapter(HttpUrl).validate_python(value)
        return value


class Service(Illustrated):
    title: Short
    description: Long
    eligibility: OptionalText = ""
    location: OptionalText = ""
    hours: OptionalText = ""
    access: OptionalText = ""
    contact: OptionalText = ""
    availability: Literal["Available", "Limited availability", "Unavailable"] = "Available"


class Event(Input):
    title: Short
    description: Long
    date: date
    time: OptionalText = ""
    location: Short
    registration: OptionalText = ""
    status: Literal["Scheduled", "Cancelled"] = "Scheduled"


class Update(Illustrated):
    title: Short
    description: Long
    date: date
    author: Short


class FAQ(Input):
    title: Short
    description: Long


class Profile(Input):
    title: Short
    description: Long
    audience: Short
    email: OptionalText = ""
    phone: OptionalText = ""
    address: OptionalText = ""
    hours: OptionalText = ""


CONTENT_TYPES = {"services": Service, "events": Event, "news": Update, "faq": FAQ, "profile": Profile}


class Content(Base):
    __tablename__ = "content"
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(20), index=True)
    data: Mapped[dict] = mapped_column(JSON)


class Staff(Base):
    __tablename__ = "staff"
    username: Mapped[str] = mapped_column(String(80), primary_key=True)
    password_hash: Mapped[str] = mapped_column(String(200))


class StaffSession(Base):
    __tablename__ = "staff_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    username: Mapped[str] = mapped_column(String(80), index=True)
    expires: Mapped[int]


class Submission(Base):
    __tablename__ = "submissions"
    __table_args__ = (Index("uq_volunteer_opportunity", "volunteer_id", "opportunity_id", unique=True),)
    volunteer_id: Mapped[int | None]
    opportunity_id: Mapped[int | None]
    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(160))
    method: Mapped[str] = mapped_column(String(20))
    contact: Mapped[str] = mapped_column(String(160))
    subject: Mapped[str] = mapped_column(String(160))
    description: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default="New")
    created: Mapped[datetime] = mapped_column(DateTime(), server_default=func.now())


class Volunteer(Base):
    __tablename__ = "volunteers"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(160), unique=True)
    name: Mapped[str] = mapped_column(String(160))
    password_hash: Mapped[str] = mapped_column(String(200))


class VolunteerSession(Base):
    __tablename__ = "volunteer_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    volunteer_id: Mapped[int]
    expires: Mapped[int]
