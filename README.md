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

   Replace the placeholder `SECRET_KEY` with a long random secret. The `POSTGRES_*` values are local development credentials. Change them if you like, but keep the password free of `@`, `:`, and `/`. Do not commit `.env` to GitHub.

3. Build and start PostgreSQL, the API, and the frontend:

   ```bash
   docker compose up --build
   ```

   PostgreSQL starts first. The API waits until the database is healthy, adds the sample data, and then starts. The frontend starts once the API is up.

4. Open the app:

   - Frontend: `http://localhost:3000`
   - API docs (FastAPI): `http://localhost:8000/docs`
   - PostgreSQL: `localhost:5432` (user, password, and database name from `.env`)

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

- The API reaches PostgreSQL at the Docker hostname `db`. Compose builds this URL from the `POSTGRES_*` values in `.env`: `postgresql+psycopg://promptdock:promptdock@db:5432/promptdock`. It overrides the `DATABASE_URL` in `.env`, which is only for running the API outside Docker.
- The frontend runs in your browser, so it calls the API at `http://localhost:8000/api/v1` (`NEXT_PUBLIC_API_URL`). The value is built into the frontend, so run `docker compose up --build` after changing it.
- If port 5432 is already in use on your machine, set `POSTGRES_PORT` in `.env` to another port such as `5433`. This only changes the port on your machine. The API still uses `db:5432`.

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

Open `.env` and replace the placeholder `SECRET_KEY` with a secure secret. Do not commit `.env` to GitHub.

Make sure `ALLOWED_ORIGINS` in `.env` includes `http://localhost:3000`. Otherwise the browser blocks requests from the frontend.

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

Fill your local database with sample categories, users, and skills:

```bash
PYTHONPATH=src uv run python -m app.seed
```

Run it from the project folder, not from `src/`. It is safe to run more than once.

It creates two users you can log in with:

| Username | Password |
|---|---|
| `alice` | `password123` |
| `bob` | `password123` |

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

The tests cover authentication, users, categories, skills, community features, database behavior, repositories, schemas, and settings.

Run the frontend tests from the `frontend/` folder with:

```bash
npm test
```

The frontend tests use Jest and React Testing Library and live in `frontend/src/__tests__/`.

The UI tests use Playwright and live in `frontend/e2e/`. They run in a real browser against the running app, so start it first with `docker compose up --build`. Then, from the `frontend/` folder:

```bash
npx playwright install chromium
npm run test:e2e
```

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

The database tables are created when the application starts. The automated tests use a temporary SQLite database, so they do not need PostgreSQL running.

## Authentication and Security

Passwords are hashed before being stored. Password hashes are not included in API responses.

Users need a valid JWT to access protected routes. Users can only edit or delete their own skills.

The application also includes CORS configuration and request logging. Logs include the request method, path, status code, and processing time, but do not include passwords or JWT tokens.

## Team Workflow

Each team member works on a separate branch. Changes are tested and submitted through a pull request before being merged into `main`.

To update your local copy:

```bash
git checkout main
git pull
```