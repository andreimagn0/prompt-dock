# Prompt Dock

Prompt Dock is a website where users can create, discover, save, rate, and share AI prompts and skills.

The backend uses FastAPI, SQLAlchemy, PostgreSQL, Pydantic, JWT authentication, password hashing, and pytest.

The frontend uses Next.js (App Router), React, TypeScript, Axios, Tailwind CSS, ShadCN UI, Jest, and React Testing Library.

## Run with Docker

This is the quickest way to run the whole app. You only need Docker with Docker Compose.

1. Clone the repository and enter the project folder:

   ```bash
   git clone https://github.com/andreimagn0/prompt-dock.git
   cd prompt-dock
   ```

2. Create your environment file:

   ```bash
   cp .env.example .env
   ```

   The defaults work for local development as they are. The placeholder `SECRET_KEY` is only accepted while `ENVIRONMENT=development`. The `POSTGRES_*` values are local development credentials. Change them if you like, but keep the password free of `@`, `:`, and `/`. Do not commit `.env` to GitHub.

3. Build and start PostgreSQL, the API, the frontend, and the Caddy HTTPS proxy:

   ```bash
   docker compose up --build
   ```

   PostgreSQL starts first. The API waits until the database is healthy, adds the sample data, and then starts. The frontend and Caddy start once the API is up.

4. Open the app:

   - App: `https://localhost` (`http://localhost` redirects here)
   - API: `https://localhost/api/v1`
   - API docs (FastAPI): `https://localhost/docs`
   - PostgreSQL: `localhost:5432`, from your machine only (user, password, and database name from `.env`)

   The first time, the browser warns that the certificate is not trusted. See [Local HTTPS certificate](#local-https-certificate).

To stop the services, press Ctrl+C, or run this from another terminal:

```bash
docker compose down
```

Your data is kept in the `postgres-data` volume, so it is still there the next time you run `docker compose up`.

To reset the database, remove the volume as well:

```bash
docker compose down -v
```

The next `docker compose up` creates an empty database and adds the sample data again.

How the services connect:

```text
browser ──https://localhost──► caddy (ports 80, 443)
                                 ├─ /api/*, /docs, /openapi.json ─► api:8000 ─► db:5432
                                 └─ everything else ─────────────► web:3000
```

- Caddy is the only service published on ports 80 and 443. It ends HTTPS and forwards requests to the API and frontend over the internal Docker network. The API (8000) and frontend (3000) are not published on your machine.
- The frontend is built with `NEXT_PUBLIC_API_URL=/api/v1`, a same-origin path. The browser calls `https://localhost/api/v1/...`, so there are no mixed-content or CORS problems. The value is built into the frontend, so run `docker compose up --build` after changing it. Only set `PUBLIC_API_URL` in `.env` if the API is served from a different HTTPS origin.
- The API reaches PostgreSQL at the Docker hostname `db`. Compose builds this URL from the `POSTGRES_*` values in `.env`: `postgresql+psycopg://promptdock:promptdock@db:5432/promptdock`. It overrides the `DATABASE_URL` in `.env`, which is only for running the API outside Docker.
- PostgreSQL is published on `127.0.0.1` only, for running the API outside Docker. If port 5432 is already in use on your machine, set `POSTGRES_PORT` in `.env` to another port such as `5433`. This only changes the port on your machine. The API still uses `db:5432`.
- If your `.env` was created before HTTPS was added, it may still contain `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`. Docker no longer reads that value, so you can delete it.

### Local HTTPS certificate

For `localhost`, Caddy creates its own certificate authority (CA) and signs the certificate with it. Your browser and `curl` do not know this CA, so they show a warning such as "Your connection is not private". This is expected for local development.

You can either:

- Accept the warning in the browser for `https://localhost`, or
- Trust Caddy's local CA on your machine. Copy the root certificate out of the container:

  ```bash
  docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-local-root.crt
  ```

  Then add it to your system trust store (on macOS, open it in Keychain Access and set it to "Always Trust"). Only do this on your own development machine. The file is ignored by git; do not commit it.

The CA and certificates are stored in the `caddy-data` Docker volume, so they stay the same between restarts. `docker compose down -v` deletes them, and Caddy creates a new CA on the next start.

For command-line checks, use `curl -k` to skip certificate verification:

```bash
curl -I http://localhost                      # 308 redirect to https://localhost/
curl -k https://localhost                     # frontend
curl -k https://localhost/api/v1/categories   # API through the proxy
curl -k https://localhost/api/v1/users/me     # 401 without a login
```

The Playwright tests also run against `https://localhost` and ignore the local certificate.

### Production domain and secrets

To deploy with a real domain, point the domain's DNS at the server, make sure ports 80 and 443 are reachable from the internet, and set these values in the server's `.env`:

```bash
ENVIRONMENT=production
SECRET_KEY=<output of: python -c "import secrets; print(secrets.token_urlsafe(48))">
POSTGRES_PASSWORD=<a new strong password, without @ : />

SITE_ADDRESS=promptdock.example.com
CADDY_TLS=admin@example.com              # an email address: Caddy gets a Let's Encrypt certificate
ALLOWED_HOSTS=promptdock.example.com
ALLOWED_ORIGINS=https://promptdock.example.com
```

- With `ENVIRONMENT=production`, the API refuses to start if `SECRET_KEY` is missing, shorter than 32 bytes, or one of the placeholder values. It also refuses `*` in `ALLOWED_HOSTS`.
- `ALLOWED_ORIGINS` never accepts `*`, because the API allows the login cookie on cross-origin requests.
- `ALLOWED_HOSTS` must include the domain in `SITE_ADDRESS`. Requests with any other `Host` header get a 400 response.
- The login cookie is marked `Secure` in Docker (`COOKIE_SECURE=true`) and in production.
- Keep `.env` out of git and backups that others can read. Rotating `SECRET_KEY` logs every user out.
- After HTTPS works on the real domain, consider enabling the `Strict-Transport-Security` line in `Caddyfile`. Leave it off for `localhost`.
- The API container runs the seed on every start. With `ENVIRONMENT=production` it skips itself and adds nothing, but remove the seed step from the `api` command in `docker-compose.yml` before deploying publicly anyway. See [Sample Data](#sample-data).

## Setup without Docker

You will need Python 3.12 or newer, `uv`, Node.js with `npm`, and a running PostgreSQL server.

Clone the repository and enter the project folder:

```bash
git clone https://github.com/andreimagn0/prompt-dock.git
cd prompt-dock
```

Install the dependencies:

```bash
uv sync
```

Create a local environment file:

```bash
cp .env.example .env
```

The placeholder `SECRET_KEY` works while `ENVIRONMENT=development`. Replace it for anything shared or deployed. Do not commit `.env` to GitHub.

Make sure `ALLOWED_ORIGINS` in `.env` includes `http://localhost:3000` and `ALLOWED_HOSTS` includes `localhost`. Otherwise the browser blocks requests from the frontend, or the API answers with 400.

This setup runs over plain HTTP on `localhost`, without Caddy. The frontend calls the API directly at `http://localhost:8000/api/v1` (`NEXT_PUBLIC_API_URL` in `frontend/.env.local`), and the login cookie is not marked `Secure` while `ENVIRONMENT=development`.

The API connects to PostgreSQL using `DATABASE_URL` in `.env`. The easiest way to get a matching database is to start only the database container:

```bash
docker compose up -d db
```

## Run the Backend

Start the server with:

```bash
uv run uvicorn --app-dir src app.main:app --reload
```

The backend runs at:

```text
http://127.0.0.1:8000
```

The interactive API documentation is available at:

```text
http://127.0.0.1:8000/docs
```

## Sample Data

The seed adds presentation data so every feature can be shown right away: discovery, saving, rating, commenting, versioning, and forking. Docker Compose runs it automatically each time the API container starts. To run it yourself against the database in `DATABASE_URL`:

```bash
PYTHONPATH=src uv run python -m app.seed
```

Run it from the project folder, not from `src/`. With Docker, run it inside the API container instead:

```bash
docker compose exec api sh -c "PYTHONPATH=src uv run --no-dev python -m app.seed"
```

It is safe to run more than once. Each record is looked up first and only created if it is missing, so a second run prints `Seed data already present. Nothing added.` It never updates or deletes existing rows: if you change a demo password, edit a seeded skill, or change a rating, the seed leaves it alone. It only runs when `ENVIRONMENT` is a local value (`development`, `dev`, `local`, `test`, `testing`) and skips itself otherwise.

Demo accounts. **Development only:** these passwords are public, so never seed a shared or deployed database.

| Username | Email | Password |
|---|---|---|
| `alice` | `alice@example.com` | `password123` |
| `bob` | `bob@example.com` | `password123` |
| `carol` | `carol@example.com` | `password123` |

Passwords are stored as Argon2 hashes, the same as accounts created through sign up.

What a fresh database gets:

| Data | Count | Examples |
|---|---|---|
| Categories | 10 | Coding & Technology, Cooking & Recipes, each with a description |
| Skills | 15 | 14 public; `Interview prep coach` is private to alice |
| Skill versions | 5 | `Code review checklist` (bob) has versions 1 to 3; `Meeting notes to action items` (carol) has 1 and 2 |
| Forks | 3 | bob's `Plan 5 vegetarian dinners from my fridge`, carol's unchanged `Tone control for emails (Fork)`, alice's `Code review checklist for Python` |
| Ratings | 21 | From all three users. Nobody rates their own skill |
| Saved skills | 9 | Three per user, shown on each profile |
| Comments | 9 | Including a short back-and-forth on `Code review checklist` |

Dates are spread over the past few weeks so sorting by newest or oldest shows a difference. To start again from a clean database with Docker, run `docker compose down -v` and then `docker compose up --build` (this deletes all local data; see [Existing databases](#existing-databases)).

## Run the Frontend

In a second terminal, go to the frontend folder and install the dependencies:

```bash
cd frontend
npm install
```

Create a local environment file:

```bash
cp .env.example .env.local
```

Start the frontend with:

```bash
npm run dev
```

The frontend runs at:

```text
http://localhost:3000
```

The backend needs to be running at the same time.

## Run the Tests

Run all tests with:

```bash
uv run pytest
```

The tests cover authentication, users, categories, skills, community features, database behavior, repositories, schemas, settings, and the sample data seed.

Most tests use a temporary SQLite database. `tests/test_postgres.py` checks foreign-key and deletion behavior, and that the seed can run twice without duplicates, against PostgreSQL and is skipped unless `TEST_DATABASE_URL` is set. Each test creates its own schema and drops it afterwards, but point it at a separate test database, not your development one:

```bash
TEST_DATABASE_URL=postgresql+psycopg://user:password@localhost:5432/promptdock_test uv run pytest tests/test_postgres.py
```

Run the frontend tests from the `frontend/` folder with:

```bash
npm test
```

The frontend tests use Jest and React Testing Library and live in `frontend/src/__tests__/`.

The UI tests use Playwright and live in `frontend/e2e/`. They run in a real browser against the running app at `https://localhost`, so start it first with `docker compose up --build`. Then, from the `frontend/` folder:

```bash
npx playwright install chromium
npm run test:e2e
```

### Test Coverage

Coverage reports can be generated for both the backend and frontend.

**Backend coverage** (run from the project root):

```bash
uv run pytest --cov=app --cov-report=term-missing
```

This runs the backend tests and displays a coverage summary, including lines that were missed.

**Frontend coverage** (run from the `frontend/` folder):

```bash
npm run test:coverage
```

This runs the frontend Jest tests and displays statements, branches, functions, and lines covered.

Generated coverage reports are ignored by Git and are not included in commits.

## Main Features

The API currently supports:

- User registration and login
- JWT authentication, stored in an `httpOnly` cookie
- User profiles
- Category browsing
- Public skill discovery
- Creating, updating, and deleting skills
- Ratings and comments
- Reports
- Saved skills
- Skill version history
- Skill forks

API endpoints use the `/api/v1` prefix.

On the frontend, the community features live on each skill's page. Users can rate a skill, comment on it, save it, fork their own copy, and, if they own it, save a snapshot of the current version. Saved skills also show up on the profile page.

### Forks and ratings

- `POST /community/forks` with `{"original_skill_id": 1}` copies the skill for the logged-in user and records the fork in one transaction. The copy gets the original's description, content, category, and visibility, the title plus ` (Fork)`, and `parent_skill_id` set to the original. Ratings, comments, saves, versions, and ownership are not copied. Users may fork their own skills and may fork the same skill more than once.
- Sending `forked_skill_id` as well links a skill the user already owns as a fork instead of creating a copy. A skill can only be a fork once (`409`).
- `GET /community/skills/{skill_id}/rating` returns the logged-in user's own rating for the skill, or `null` if they haven't rated it.
- `PUT /community/skills/{skill_id}/rating` with `{"value": 1-5}` creates the user's rating or replaces it. Each user has one rating per skill, enforced by a database constraint. The value must be a whole number from 1 to 5. `average_rating` on the skill reflects the change straight away.
- Both endpoints need a login (`401`). A missing skill, or someone else's private skill, returns `404`, the same as `GET /skills/{id}`.

### Account settings

- `PUT /users/me` changes the logged-in user's `username`, `email`, and/or password. Every request needs `current_password` (`401` if wrong). Send `new_password` to change the password; it is hashed before it is stored. The profile page's Settings tab has New password and Confirm new password fields; leaving them blank keeps the current password. Fields not sent are left alone, and `id`, `password_hash`, `created_at`, and other unknown fields are ignored. A username or email that belongs to someone else returns `409`. The response is the usual user object (`id`, `username`, `email`, `created_at`) and never includes a password or hash.
- Passwords chosen at registration or as a new password must be 8 to 128 characters (`422` otherwise). The frontend forms check the same limits. Logging in and `current_password` are not length-checked, so accounts created before this rule can still sign in.
- Changing the password does not log out existing sessions. Tokens issued before the change keep working until they expire.
- `DELETE /users/me` deletes the logged-in user in one transaction and clears the login cookie. Their skills, comments, ratings, saved skills, versions, and fork records go with it, along with other users' comments, ratings, saves, and fork records on their skills. Copies other users forked from their skills are kept, with `parent_skill_id` set to `null`. If the database fails partway, nothing is deleted and the API returns `500` with a generic message.

## Project Structure

The backend lives in `src/app/`:

```text
src/app/
├── api/
├── core/
├── models/
├── repository/
├── routes/
├── schemas/
├── services/
└── main.py

tests/
```

The main folders are:

- `models`: Database models
- `schemas`: Request and response validation
- `repository`: Database queries
- `services`: Application logic
- `routes`: API endpoints
- `core`: Settings, authentication, and database setup
- `tests`: Automated tests

The frontend lives in `frontend/src/`:

```text
frontend/src/
├── __tests__/
├── api/
├── app/
│   ├── (auth)/
│   ├── (main)/
│   │   └── (protected)/
│   └── layout.tsx
├── components/
└── context/
```

- `__tests__`: Frontend tests
- `api`: Axios client and one file per area (`auth.ts`, `users.ts`, `skills.ts`, `categories.ts`, `community.ts`)
- `app`: Pages. Each folder is a URL, and each page file is named `page.tsx`
- `app/(auth)`: Full-width pages (login and sign up)
- `app/(main)`: Pages inside the centered container
- `app/(main)/(protected)`: Pages that need a login
- `components`: Shared UI. `ui/` holds the ShadCN components and `layout/` holds the navbar and app shell
- `context`: Login state (`AuthContext`)

Folders in parentheses are route groups. They share a layout but do not appear in the URL.

To call the backend, add a function to the matching file in `api/` and import `api` from `./api`. It adds the login token automatically. Use `getErrorMessage(error)` to show API errors to users.

To add a page, create a folder in `app/` with a `page.tsx` inside it. Pages that need a login go inside `(main)/(protected)/`. Pages that use state or hooks need `"use client"` as their first line.

## Database

The project uses PostgreSQL. Outside Docker, the default database URL is:

```text
postgresql+psycopg://promptdock:promptdock@localhost:5432/promptdock
```

Inside Docker Compose, the API uses the hostname `db` instead of `localhost`.

The database tables are created when the application starts. Most automated tests use a temporary SQLite database, so they do not need PostgreSQL running. See [Run the Tests](#run-the-tests) for the PostgreSQL tests.

### Existing databases

Tables are created with SQLAlchemy's `create_all()`, which only creates tables that are missing. It never changes a table that already exists, so a model change does not reach a database created before that change. That includes the `postgres-data` Docker volume.

The fork and rating update (#83) changed the `forks` table: its foreign keys now use `ON DELETE CASCADE`, and a check stops a skill from being recorded as a fork of itself. A database created before that keeps the old table. The app still behaves correctly because SQLAlchemy cascades the deletes itself, but the database won't enforce the new rules. Update it in one of two ways.

**Keep your data: run this SQL once.** For example, with Docker: `docker compose exec -T db psql -U promptdock -d promptdock < upgrade.sql`.

```sql
BEGIN;
ALTER TABLE forks
    DROP CONSTRAINT forks_original_skill_id_fkey,
    DROP CONSTRAINT forks_forked_skill_id_fkey,
    DROP CONSTRAINT forks_user_id_fkey,
    ADD CONSTRAINT forks_original_skill_id_fkey
        FOREIGN KEY (original_skill_id) REFERENCES skills (id) ON DELETE CASCADE,
    ADD CONSTRAINT forks_forked_skill_id_fkey
        FOREIGN KEY (forked_skill_id) REFERENCES skills (id) ON DELETE CASCADE,
    ADD CONSTRAINT forks_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    ADD CONSTRAINT ck_fork_not_self
        CHECK (original_skill_id <> forked_skill_id);
COMMIT;
```

If a fork row already points at its own skill, the check fails and nothing changes. Delete that row and run the SQL again.

**Start over: recreate the development volume.**

```bash
docker compose down -v
docker compose up --build -d
```

> **Warning:** `-v` deletes the `postgres-data` volume, which holds every user, skill, comment, rating, and fork in your local database. It also deletes the `caddy-data` volume, so Caddy makes a new local certificate and you need to trust it again. Only do this on a development machine whose data you don't need.

## Authentication and Security

Passwords are hashed before being stored. Password hashes are not included in API responses.

Users need a valid JWT to access protected routes. Users can only edit or delete their own skills.

Security settings:

- **Secrets:** outside development, the API will not start without a strong `SECRET_KEY` (see [Production domain and secrets](#production-domain-and-secrets)). Startup errors name the setting that is wrong but never print its value.
- **CORS:** only the origins in `ALLOWED_ORIGINS` may call the API from a browser. Wildcards are refused because credentials are allowed.
- **Trusted hosts:** the API only answers to the hosts in `ALLOWED_HOSTS`.
- **Security headers:** the API, the Next.js app, and Caddy send `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and a `Permissions-Policy` that turns off camera, microphone, geolocation, payment, and USB access. There is no `Content-Security-Policy` yet, because Next.js needs nonces for its inline scripts.
- **Cookies:** the login cookie is `HttpOnly` and `SameSite=Lax`, and `Secure` behind HTTPS.
- **Validation errors:** `422` responses keep FastAPI's `{"detail": [...]}` format but leave out each error's `input`, which would otherwise repeat the submitted value, or the whole request body for a missing field, including passwords.
- **Logs:** request logs include the method, path, status code, and processing time only. Query strings, headers, cookies, bodies, passwords, and JWTs are not logged.

### Dependency audit

`npm audit --omit=dev` (packages used by the running app) reports no vulnerabilities. `npm audit` still reports moderate warnings in development-only packages: `glob` and `minimatch` pulled in by Jest 30.5 (through `test-exclude` and `@jest/reporters`). The only automatic fix (`npm audit fix --force`) downgrades Jest, so it was not applied. These packages run only during tests and are not part of the production build.

## Team Workflow

Each team member works on a separate branch. Changes are tested and submitted through a pull request before being merged into `main`.

To update your local copy:

```bash
git checkout main
git pull
```