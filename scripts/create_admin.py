"""Create an admin, or set a new password for one:  python -m scripts.create_admin you@example.com"""
import getpass
import sys

from sqlalchemy import func, select

from db_main import SessionLocal
from functionalities.auth import hash_password
from models import Admin, Company, User


def main():
    if len(sys.argv) != 2 or "@" not in sys.argv[1]:
        sys.exit("Usage: python -m scripts.create_admin you@example.com")
    email = sys.argv[1].strip().lower()
    password = getpass.getpass("Password (12 characters or more): ")
    if len(password) < 12 or password != getpass.getpass("Repeat it: "):
        sys.exit("The passwords don't match, or are shorter than 12 characters.")
    with SessionLocal() as db:
        for model in (User, Company):
            if db.scalar(select(model.id).where(func.lower(model.email) == email)):
                sys.exit("That email already belongs to a user or company. Use another one.")
        admin = db.scalars(select(Admin).where(Admin.email == email)).first()
        if admin:
            admin.password, admin.token_version = hash_password(password), admin.token_version + 1
        else:
            db.add(Admin(email=email, password=hash_password(password)))
        db.commit()
    print("Done. Log in on the normal login page.")


if __name__ == "__main__":
    main()
