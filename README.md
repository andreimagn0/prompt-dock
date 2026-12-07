# Prompt Dock

Prompt Dock is a website for sharing AI prompts and skills. Users can browse and search skills by category, create their own, and save, rate, comment on, fork, and version skills made by others.

- **Frontend:** Next.js, React, TypeScript, Tailwind CSS, ShadCN UI, Axios
- **Backend:** FastAPI, SQLAlchemy, Pydantic, UV
- **Database:** PostgreSQL
- **Tests:** pytest, Jest, React Testing Library, Playwright
- **Run:** Docker Compose, with Caddy for HTTPS

## Run with Docker

You only need Docker with Docker Compose.

```bash
git clone https://github.com/andreimagn0/prompt-dock.git
cd prompt-dock
cp .env.example .env
docker compose up --build
```

The defaults in `.env` work for local use. Do not commit `.env`.

Once it is running, open:

- App: `https://localhost`
- API: `https://localhost/api/v1`
- API docs: `https://localhost/docs`

The first time, the browser warns that the certificate is not trusted. Caddy makes its own certificate for `localhost`, so this is expected. Accept the warning to continue.

The database starts with sample data. You can log in with any of these accounts:

| Username | Password |
|---|---|
| `alice` | `password123` |
| `bob` | `password123` |
| `carol` | `password123` |

To stop the app, press Ctrl+C or run `docker compose down`. Your data is kept for next time. To start over with a fresh database, run `docker compose down -v` and then `docker compose up --build` again.

### Upgrading PostgreSQL

The database runs PostgreSQL 19. Earlier versions of this project used PostgreSQL 17 with a volume called `postgres-data`. A newer major version cannot read an older data folder, so the data is moved with a dump and restore. The old volume is never touched, so you can go back to it if anything fails.

If you don't need your existing data, skip this and run `docker compose up --build`. You will get a fresh database with the sample data.

1. Dump the old database. If you have not pulled the update yet and the old stack is running:

   ```bash
   docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' > promptdock-backup.sql
   ```

   If you already pulled the update, start PostgreSQL 17 on the old volume and dump from it. The volume is named after the project folder, so check the name with `docker volume ls`. Replace `promptdock` with your `POSTGRES_USER` and `POSTGRES_DB` if you changed them.

   ```bash
   docker compose down
   docker run -d --name promptdock-old-db -v prompt-dock_postgres-data:/var/lib/postgresql/data postgres:17-alpine
   until docker exec promptdock-old-db pg_isready -U promptdock; do sleep 1; done
   docker exec promptdock-old-db pg_dump -U promptdock -d promptdock --clean --if-exists > promptdock-backup.sql
   docker rm -f promptdock-old-db
   ```

2. Stop the old stack and start only the new database, so the API does not add sample data before the restore. `--wait` returns once the database is ready:

   ```bash
   docker compose down
   docker compose up -d --wait db
   ```

3. Restore the dump, then start everything:

   ```bash
   docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -q -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < promptdock-backup.sql
   docker compose up --build
   ```

4. Once you have checked your data, remove the old volume and the dump:

   ```bash
   docker volume rm prompt-dock_postgres-data
   rm promptdock-backup.sql
   ```

The new volume is mounted at `/var/lib/postgresql` (not `/var/lib/postgresql/data`), as PostgreSQL 18 and later images expect. Each major version keeps its data in its own folder there.

## How it fits together

```text
browser ──https://localhost──► caddy
                                 ├─ /api, /docs ─► api (FastAPI) ─► db (PostgreSQL)
                                 └─ everything else ─► web (Next.js)
```

Caddy handles HTTPS and is the only service open to your machine, apart from PostgreSQL on `localhost:5432`. The API waits for the database, adds the sample data, and then starts.

## Run without Docker

You need Python 3.15+, `uv` 0.13 or newer, Node.js 26 (LTS), and PostgreSQL. The easiest way to get the database is `docker compose up -d db`.

Backend, from the project folder:

```bash
cp .env.example .env
uv sync
uv run uvicorn --app-dir src app.main:app --reload
```

To add the sample data:

```bash
PYTHONPATH=src uv run python -m app.seed
```

Frontend, in a second terminal:

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

The app runs at `http://localhost:3000` and the API at `http://localhost:8000`.

## Tests

Backend, from the project folder:

```bash
uv run pytest
uv run pytest --cov=app        # with coverage
```

Most backend tests use a temporary SQLite database. `tests/test_postgres.py` runs against PostgreSQL and is skipped unless `TEST_DATABASE_URL` points at a separate test database.

Frontend, from the `frontend/` folder:

```bash
npm test
npm run test:coverage          # with coverage
```

End-to-end tests use Playwright and run against the Docker app, so start it first:

```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

## Features

- Sign up, log in, and log out (with a confirmation)
- Browse skills, search them by title, description, category, or tag, and filter by category and tags
- Sort by newest, recently updated, highest rated, or most popular; the search, filters, sort, and page stay in the URL so results can be shared
- Create, edit, and delete your own skills, public or private, with up to 10 tags
- Rate, comment on, and save skills
- Fork a skill to get your own copy, and save versions of your skills
- Profile page with your skills, saved skills, and account settings (change username, email, or password, or delete your account)
- Works on mobile and desktop

### Install a public skill into an AI tool

The installer downloads only public skill records and writes their prompt text as a Markdown file. It supports Claude Code, Cursor, and Codex targets. Review a skill before using it; exported prompts are plain text and do not run code.

```bash
node scripts/promptdock-skill.mjs install \
  --api-base https://promptdock.example/api/v1 \
  --skill-url https://promptdock.example/skills/42 \
  --provider codex \
  --dir .
```

The command creates `.codex/skills/<skill-name>/SKILL.md`. Use `claude` to create `.claude/skills/<skill-name>/SKILL.md`, or `cursor` to create `.cursor/rules/<skill-name>.mdc`. `--dir` defaults to the current directory. For a local server, pass its API base URL (for example `http://localhost:8000/api/v1`). The exported front matter records the source URL and skill version and omits account data.

To download a portable file and print the provider install command instead of writing into a tool directory, use `export` with `--output PATH`:

```bash
node scripts/promptdock-skill.mjs export \
  --api-base https://promptdock.example/api/v1 \
  --skill-url https://promptdock.example/skills/42 \
  --provider cursor \
  --output ./downloads/research.mdc
```

Run the installer tests with `node --test scripts/promptdock-skill.test.mjs`.

## Security

- Passwords are hashed with Argon2 and never returned by the API.
- The login token is a JWT kept in an `HttpOnly` cookie, so page scripts cannot read it. It is not stored in local storage.
- After 5 wrong passwords, that username is blocked from that IP address for 15 minutes.
- Users can only change or delete their own skills, comments, and account.
- The API only accepts requests from the origins and hosts listed in `.env`, and checks all input with Pydantic.
- Security headers are sent by the API, the frontend, and Caddy.
- Passwords, tokens, and request bodies are not written to the logs.

### Deploying with HTTPS

To run on a real domain, point the domain at the server and set these in `.env`:

```bash
ENVIRONMENT=production
SECRET_KEY=<a long random value>
POSTGRES_PASSWORD=<a new strong password>
SITE_ADDRESS=promptdock.example.com
CADDY_TLS=admin@example.com
ALLOWED_HOSTS=promptdock.example.com
ALLOWED_ORIGINS=https://promptdock.example.com
```

Caddy then gets a real certificate from Let's Encrypt. In production the API refuses to start with a weak or placeholder `SECRET_KEY`, and the sample data is not added.

## Project structure

```text
src/app/          FastAPI backend
  routes/         API endpoints
  services/       app logic
  repository/     database queries
  models/         database tables
  schemas/        request and response checks
  core/           settings, login, database setup
tests/            backend tests

frontend/src/
  app/            pages (each folder is a URL)
  components/     shared UI, including the ShadCN components
  api/            Axios calls to the backend
  context/        login state
  __tests__/      frontend tests
frontend/e2e/     Playwright tests
```
