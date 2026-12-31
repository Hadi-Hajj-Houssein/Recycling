"""Email. Secrets come from the environment; nothing here is logged except failures."""
import logging
import smtplib
from email.message import EmailMessage

import httpx

import config

log = logging.getLogger("ecocollect.mail")
outbox: list[EmailMessage] = []  # filled only when EMAIL_MODE=memory (automated tests)


def send(to: str, subject: str, text: str) -> bool:
    msg = EmailMessage()
    msg["Subject"], msg["From"], msg["To"] = subject, f"EcoCollect <{config.SENDER_EMAIL or 'noreply@localhost'}>", to
    msg.set_content(text + "\n\nEcoCollect\n" + config.PUBLIC_URL)
    if config.EMAIL_MODE == "memory":
        outbox.append(msg)
        return True
    if config.EMAIL_MODE == "console":
        print(f"\n--- email to {to}: {subject}\n{text}\n---\n", flush=True)
        return True
    if config.EMAIL_MODE == "brevo":
        return _brevo(to, subject, msg.get_content())
    if not config.SENDER_EMAIL or not config.APP_PASSWORD:
        log.error("Email not sent: SENDER_EMAIL or APP_PASSWORD is missing")
        return False
    try:
        with smtplib.SMTP(config.SMTP_HOST, config.SMTP_PORT, timeout=12) as server:
            server.starttls()
            server.login(config.SENDER_EMAIL, config.APP_PASSWORD)
            server.send_message(msg)
        return True
    except Exception as exc:  # a mail failure must never break the page
        log.error("Email not sent: %s", type(exc).__name__)
        return False


def _brevo(to: str, subject: str, text: str) -> bool:
    if not config.SENDER_EMAIL or not config.BREVO_API_KEY:
        log.error("Email not sent: SENDER_EMAIL or BREVO_API_KEY is missing")
        return False
    try:
        httpx.post("https://api.brevo.com/v3/smtp/email", headers={"api-key": config.BREVO_API_KEY}, timeout=12, json={
            "sender": {"name": "EcoCollect", "email": config.SENDER_EMAIL}, "to": [{"email": to}],
            "subject": subject, "textContent": text}).raise_for_status()
        return True
    except httpx.HTTPError as exc:
        log.error("Email not sent: %s", type(exc).__name__)
        return False
