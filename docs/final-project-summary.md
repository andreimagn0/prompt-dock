# Prompt Dock: Final Project Summary

Repository: https://github.com/andreimagn0/prompt-dock

## What it is

Prompt Dock is a website for sharing AI prompts and skills. Anyone can browse skills by category or search for them. After signing up, users can post their own skills, keep them public or private, and save versions as they improve them. They can also rate, comment on, and save other people's skills, or fork one to get their own copy to change. Each user has a profile page with their skills, their saved skills, and their account settings.

## Features

- Sign up, log in, and log out, with a confirmation before logging out
- Browse, search, and filter skills by category
- Create, edit, and delete your own skills
- Rate, comment on, and save skills
- Fork a skill and save versions of your own skills
- Profile with your skills, saved skills, and settings to change your username, email, or password, or delete your account
- Layouts for both mobile and desktop

## How it is built

- **Frontend:** Next.js with React and TypeScript, styled with Tailwind CSS and ShadCN UI. All API calls go through one Axios client in `frontend/src/api/`, and login state lives in a React context.
- **Backend:** FastAPI, managed with UV. It is split into routes, services, and repository layers, with Pydantic checking every request.
- **Database:** PostgreSQL through SQLAlchemy.
- **Running it:** Docker Compose starts the database, API, frontend, and a Caddy proxy that serves everything over HTTPS at `https://localhost`. The database is filled with sample users, skills, ratings, comments, and forks, so every feature can be tried right away.

## Testing

- **Backend:** pytest, about 97% coverage, plus tests that run against a real PostgreSQL database.
- **Frontend:** Jest and React Testing Library unit tests, above the 50% coverage target.
- **End to end:** Playwright tests in a real browser against the full Docker app. They cover login, logout, sign up, browsing, search, creating and deleting a skill, comments, and the mobile menu.

## Extra credit

- **Figma:** the site follows our Figma design.
- **Docker Compose:** the whole app runs with one command.
- **UI tests:** Playwright end-to-end tests.
- **Unit and integration tests:** Jest, React Testing Library, and pytest.
- **Security:**
  - The app runs over HTTPS, and the README explains how to deploy it on a real domain.
  - The login token is kept in an `HttpOnly` cookie instead of local storage, so page scripts cannot read it.
  - Passwords are hashed with Argon2.
  - All input is validated.
  - Logins are locked for 15 minutes after 5 wrong passwords.
  - Users can only change their own data.
  - Security headers are on.
  - Passwords and tokens are never logged.

One change from the assignment's examples: the assignment suggests keeping the token in local storage. We used an `HttpOnly` cookie instead, because any script on the page can read local storage.

## Who did what

- **Jay (jayM-11):**
  - Authentication on both ends: user models, password hashing, JWT, login and register routes, auth state, protected pages, and moving the token into an `HttpOnly` cookie
  - Set up the frontend
  - First Docker setup and the Playwright tests
  - Logout confirmation, account settings, and the login lockout
  - README, this summary, and the submission package
- **Andrei (andreimagn0):**
  - Backend structure and settings, the database models, and the category and skill routes
  - Moved the frontend to Next.js
  - Frontend category pages, skill pages, and skill create, edit, and delete
  - The move to PostgreSQL, the full Docker Compose setup, and HTTPS with Caddy
  - Security hardening, the fork and rating logic, account settings, and the sample data
- **Fadi (FS0609):**
  - Community features: comments, ratings, saved skills, forks, and versions, on both backend and frontend
  - Test coverage reporting, plus tests for ratings, forks, the fork list, and comments
- **Isha (ishashkr):**
  - CORS and request logging on the backend
  - The first setup and API documentation

## How to run it

See the README. With Docker it is:

```bash
cp .env.example .env
docker compose up --build
```

Then open `https://localhost` and log in as `alice` with the password `password123`.
