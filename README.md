# EcoCollect

People log their recyclables, choose a collection company and schedule a pickup. Companies accept or decline requests and confirm the real weight, which is when Ecopoints are given.

Python 3.12, FastAPI, SQLAlchemy, Alembic and PostgreSQL. The website is plain HTML, CSS and JavaScript in `frontend/`, served by the same app, with no build step.

## Run it on your computer

You need Python 3.12 and a PostgreSQL database of your own. Do not use the live database for development.

```powershell
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
Copy-Item .env.example .env
```

Fill in `DB_URL` and `SECRET_KEY` in `.env`, then:

```powershell
alembic upgrade head
python -m scripts.create_admin you@example.com
uvicorn main:app --reload
```

Open http://127.0.0.1:8000. With `EMAIL_MODE=console`, emails and codes are printed in the terminal.

## Settings

All settings are environment variables, explained in [.env.example](.env.example). Secrets are never written in the code.

| Name | Needed on the live site | Meaning |
|---|---|---|
| `DB_URL` | yes | PostgreSQL address |
| `SECRET_KEY` | yes | At least 32 random characters. Changing it logs everyone out |
| `ENVIRONMENT` | yes | `production` |
| `PUBLIC_URL` | yes | Full address of the site, no slash at the end |
| `EMAIL_MODE` | yes | `brevo` or `smtp`. `console` is refused in production |
| `SENDER_EMAIL` | yes | The address emails come from |
| `BREVO_API_KEY` | with `brevo` | From your Brevo account |
| `APP_PASSWORD`, `SMTP_HOST`, `SMTP_PORT` | with `smtp` | Gmail needs an app password |
| `CONTACT_EMAIL` | no | Receives contact form messages |

## Tests

The tests erase the database they use, so they only accept a local one with `test` in its name.

```powershell
$env:TEST_DB_URL = "postgresql://postgres:password@localhost:5432/ecocollect_test"
python -m pytest -q
```

`tests/test_journey.py` covers sign-up, logging an item, requesting, accepting, collecting and points. GitHub runs all tests on every push.

## Deploy on Render

1. Back up the database (below).
2. Set the variables from the table in the service's Environment page. Render's free plan blocks SMTP, so use `EMAIL_MODE=brevo` there, or a paid plan with `smtp`.
3. Build command: `pip install -r requirements.txt`
4. Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`
5. Health check path: `/healthz`
6. Update the database before the new code goes live. From your computer, with `DB_URL` set to the live database:

```powershell
alembic current
alembic upgrade head
```

If `alembic current` prints no version but the tables already exist, run `alembic stamp 8f7fc3e76a26` once before the upgrade. That tells Alembic the old tables are in place. Do not do this on an empty database.

The upgrade keeps all existing accounts. Items that already had a company become pickups. Existing companies stay approved, but customers see them only after they fill in their materials.

7. Create an admin with `python -m scripts.create_admin`, then approve new companies at `/admin.html`.

## Backups

```powershell
python -m scripts.backup
```

This writes a file to `backups/`, which git ignores. It holds personal data, so store it privately. It needs `pg_dump` at the same version as the database or newer. To restore into an empty database:

```powershell
pg_restore --no-owner -d "postgresql://user:password@localhost:5432/empty_database" backups\file.dump
```

## Errors and visits

Errors on the server and in browsers, and daily page counts without cookies or IP addresses, are on the admin page. `/healthz` can be watched by any uptime service.

## Where things are

| Folder | What |
|---|---|
| `routers/` | The API |
| `functionalities/` | Login, limits, email, photos, impact, error records |
| `models/`, `alembic/` | Database tables and their changes |
| `frontend/assets/css/site.css` | The design system |
| `design-system/ecocollect/MASTER.md` | The rules every page follows |
| `frontend/assets/js/pages/home.js`, `film.js` | The homepage scroll story and the film player |
| `frontend/assets/film/` | The film: `w` for laptops, `x` for 4K, `p` for phones. Cached for a year, so give a changed file a new name |
| `frontend/assets/js/vendor/` | GSAP 3.15.1 and ScrollTrigger, under the [GSAP standard licence](https://gsap.com/standard-license) |
| `functionalities/impact.py` | Impact factors, from EPA WARM version 16 |

Fonts: Mozilla Headline and Instrument Sans, under the SIL Open Font License (texts in `frontend/assets/fonts/`).
