"""All settings come from environment variables (or a local .env file)."""
import os
import secrets

from dotenv import load_dotenv

load_dotenv()


def _bool(name: str, default: bool) -> bool:
    value = os.getenv(name)
    if value is None or value.strip() == "":
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


ENVIRONMENT = os.getenv("ENVIRONMENT", "development").strip().lower()
IS_PRODUCTION = ENVIRONMENT == "production"

DB_URL = (os.getenv("DB_URL") or "").strip().strip('"')
if not DB_URL:
    raise RuntimeError("DB_URL is missing. Copy .env.example to .env and fill it in.")
if DB_URL.startswith("postgres://"):
    DB_URL = "postgresql://" + DB_URL[len("postgres://"):]

SECRET_KEY = (os.getenv("SECRET_KEY") or "").strip()
if len(SECRET_KEY) < 32:
    if IS_PRODUCTION:
        raise RuntimeError("SECRET_KEY must be set to at least 32 random characters in production.")
    # Development only: a new key each start, so everyone is logged out on restart.
    print("WARNING: SECRET_KEY is missing or short. Using a temporary key for this run.")
    SECRET_KEY = secrets.token_urlsafe(48)

PUBLIC_URL = (os.getenv("PUBLIC_URL") or "http://127.0.0.1:8000").rstrip("/")
ALLOWED_ORIGINS = {PUBLIC_URL} | {
    o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()
}

SESSION_MINUTES = int(os.getenv("SESSION_MINUTES", "120"))
SESSION_REMEMBER_DAYS = int(os.getenv("SESSION_REMEMBER_DAYS", "14"))

SMTP_HOST = os.getenv("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SENDER_EMAIL = (os.getenv("SENDER_EMAIL") or "").strip().strip('"')
APP_PASSWORD = (os.getenv("APP_PASSWORD") or "").strip().strip('"').replace(" ", "")
BREVO_API_KEY = (os.getenv("BREVO_API_KEY") or "").strip()
# "smtp" sends real email. "brevo" sends it over HTTPS, for hosts that block SMTP (Render's free plan does). "console" prints it in the terminal, for development only.
EMAIL_MODE = os.getenv("EMAIL_MODE", "smtp").strip().lower()
if EMAIL_MODE == "console" and IS_PRODUCTION:
    raise RuntimeError("EMAIL_MODE=console is not allowed in production: it prints login codes.")

REQUIRE_EMAIL_VERIFICATION = _bool("REQUIRE_EMAIL_VERIFICATION", True)
CONTACT_EMAIL = (os.getenv("CONTACT_EMAIL") or SENDER_EMAIL).strip()
# How many proxies in front of the app may set X-Forwarded-For (Render: 1).
TRUSTED_PROXIES = int(os.getenv("TRUSTED_PROXIES") or ("1" if IS_PRODUCTION else "0"))
# Used for times written in emails and notifications. The website uses each visitor's own time zone.
TIMEZONE = os.getenv("TIMEZONE", "Asia/Beirut")
