from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import settings

# The engine manages connections; pool_pre_ping drops dead ones automatically.
engine = create_engine(settings.database_url, pool_pre_ping=True)

# Each request gets its own session (a short conversation with the database).
SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    """Base class for CommunityReach database models."""


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
