import argparse
import getpass

from sqlalchemy import delete

from app.auth import password_hash
from app.core.database import SessionLocal
from app.models import Staff, StaffSession


def main():
    parser = argparse.ArgumentParser(description="Create or reset a CommunityReach staff account")
    parser.add_argument("username")
    username = parser.parse_args().username.strip().lower()
    if not username or len(username) > 80:
        parser.error("Enter a username of 1 to 80 characters.")
    password = getpass.getpass("Password (at least 12 characters): ")
    if not 12 <= len(password) <= 200 or password != getpass.getpass("Confirm password: "):
        parser.error("Enter matching passwords of 12 to 200 characters.")
    with SessionLocal.begin() as db:
        db.merge(Staff(username=username, password_hash=password_hash(password)))
        db.execute(delete(StaffSession).where(StaffSession.username == username))
    print(f"Staff account ready: {username}")


if __name__ == "__main__":
    main()
