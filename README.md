# REST API Testing Suite

[![API Tests](https://github.com/devtejasx/rest-api-testing-suite/actions/workflows/api-tests.yml/badge.svg)](https://github.com/devtejasx/rest-api-testing-suite/actions/workflows/api-tests.yml)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20-339933?logo=nodedotjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?logo=prisma&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![Newman](https://img.shields.io/badge/Newman-91%20assertions%20passing-F6C915?logo=postman&logoColor=black)
![License](https://img.shields.io/badge/License-MIT-green)

A full-stack, production-quality SaaS dashboard for managing and monitoring
automated REST API testing — with a live backend, PostgreSQL, a Postman/Newman
test suite and CI. The UI is inspired by Vercel, GitHub, Postman and Railway.

- **Frontend** — React 19 · TypeScript · Vite · Tailwind · shadcn/ui · TanStack Query · Recharts · Framer Motion
- **Backend** — Node.js · Express · TypeScript · PostgreSQL · Prisma · JWT · Zod · Winston · Swagger
- **Quality** — Postman collection + Newman (CLI/HTML/JUnit) + GitHub Actions
- **Ops** — Docker + docker-compose (Postgres + backend + frontend)

**[Try the live demo](https://rest-api-testing-suite.vercel.app)**. Sign in with the **Tester** button to start real test runs.

---

## Project Overview

The dashboard manages Postman-style API collections, runs test executions,
records reports, streams application logs, and surfaces Docker + GitHub Actions
status. The frontend consumes the backend's REST API through a typed service +
mapper layer, so the UI renders **live data from PostgreSQL** — with loading,
error and empty states throughout.

## Documentation

| Doc | Contents |
| --- | -------- |
| [docs/SETUP.md](docs/SETUP.md) | Local setup for new developers |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System + data-model diagrams, request lifecycle |
| [docs/FOLDER_STRUCTURE.md](docs/FOLDER_STRUCTURE.md) | Annotated folder layout + conventions |
| [docs/TESTING.md](docs/TESTING.md) | Postman/Newman testing strategy |
| [docs/DOCKER.md](docs/DOCKER.md) | Docker workflow and commands |
| [docs/CICD.md](docs/CICD.md) | CI/CD pipeline explained |
| [docs/DEMO.md](docs/DEMO.md) | How the public demo is hosted and updated |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Contribution + architecture rules |
| [INTEGRATION.md](INTEGRATION.md) | How the frontend and backend connect |

## Architecture

```mermaid
flowchart LR
  subgraph Client
    UI["React + Vite SPA<br/>TanStack Query"]
  end
  subgraph API["Express API (TypeScript)"]
    R[Routes] --> C[Controllers]
    C --> S[Services]
    S --> Repo[Repositories]
    Repo --> ORM[(Prisma)]
  end
  DB[("PostgreSQL")]
  QA["Postman + Newman"]

  UI -- "Axios / JSON<br/>{ success, data }" --> R
  ORM --> DB
  QA -- "asserts" --> R
```

Request flow: **HTTP → middleware (helmet, cors, rate-limit, logger, validate,
auth) → routes → thin controllers → services (business logic) → repositories
(Prisma) → PostgreSQL**. A global error handler normalizes every failure into
`{ success:false, message, errors }`.

## Folder Structure

```
rest-api-testing-suite/
├── src/                       # Frontend (React)
│   ├── components/            # ui/ (shadcn), common/, charts/, layout/
│   ├── pages/                 # one file per route
│   ├── hooks/                 # TanStack Query hooks
│   ├── services/              # axios client, api.types, mappers, *.service
│   ├── layouts/  routes/  types/  utils/
├── backend/                   # Backend (Express + Prisma)
│   ├── src/
│   │   ├── config/ controllers/ middleware/ routes/
│   │   ├── services/ repositories/ validators/
│   │   ├── utils/ types/ prisma/ seed/
│   │   ├── app.ts  server.ts
│   ├── prisma/                # schema.prisma, migrations/, seed.ts
│   ├── Dockerfile  docker-compose.yml  docker-entrypoint.sh
├── postman/                   # Postman collection + environment
├── reports/                   # Newman CLI/HTML/JUnit output
├── .github/workflows/         # api-tests.yml (CI)
├── Dockerfile                 # Frontend image (nginx)
├── docker-compose.yml         # Root: db + backend + frontend
└── INTEGRATION.md
```

## Tech Stack

| Layer     | Technologies                                                                 |
| --------- | ---------------------------------------------------------------------------- |
| Frontend  | React 19, TypeScript, Vite, Tailwind, shadcn/ui, React Router, TanStack Query, Axios, Recharts, Framer Motion |
| Backend   | Node.js, Express, TypeScript, PostgreSQL, Prisma, JWT, bcryptjs, Zod, Winston, Helmet, CORS, Morgan, Swagger |
| Testing   | Postman, Newman (htmlextra + JUnit reporters)                                |
| DevOps    | Docker, docker-compose, GitHub Actions                                       |

## Installation

```bash
git clone https://github.com/devtejasx/rest-api-testing-suite.git
cd rest-api-testing-suite

# Frontend deps (also provides Newman)
npm install

# Backend deps
cd backend && npm install && npm run prisma:generate && cd ..
```

## Environment Variables

**Frontend** (`.env`, see `.env.example`):

| Variable            | Description                | Default                   |
| ------------------- | -------------------------- | ------------------------- |
| `VITE_API_BASE_URL` | Backend API base URL       | `http://localhost:8080/api` |

The API URL can also be changed at runtime from the **Settings** page.

**Backend** (`backend/.env`, see `backend/.env.example`): `PORT`, `CORS_ORIGIN`,
`DATABASE_URL`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`,
`RATE_LIMIT_*`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`.

## Docker Setup (one command)

Starts PostgreSQL, the backend (migrations + seed run automatically), and the
frontend:

```bash
docker compose up --build
# frontend → http://localhost:3000
# backend  → http://localhost:8080/api
# docs     → http://localhost:8080/api/docs
```

Postgres data persists in the `pgdata` volume; the backend waits for the DB
health check before starting.

## Database Migration

```bash
cd backend
npm run prisma:migrate     # create/apply a dev migration
npm run prisma:deploy      # apply committed migrations (CI/prod)
npm run prisma:studio      # browse data
```

An initial migration is committed at `backend/prisma/migrations/`.

## Seed Command

```bash
cd backend
npm run seed
```

Fills an **empty** database with 3 users (Admin, Tester, Viewer), 5 collections
and 20 made-up past executions, so the charts have something to show. If the
database already has data, nothing changes. Admin login: `admin@rats.dev` /
`Admin@12345`.

To delete everything and start again:

```bash
npm run seed:reset                                               # local
docker compose exec backend node dist/seed/run.js --reset        # Docker
```

## Running Locally (without Docker)

Requires a local PostgreSQL matching `backend/.env` `DATABASE_URL`.

```bash
# Terminal 1 — backend
cd backend
npm run prisma:deploy && npm run seed
npm run dev                # http://localhost:8080

# Terminal 2 — frontend
npm run dev                # http://localhost:5173
```

## API Documentation

Interactive Swagger UI is served at **`http://localhost:8080/api/docs`** and
documents every endpoint. Key routes (base `…/api`, also mounted at `…/api/v1`):

| Method | Endpoint             | Auth | Purpose                    |
| ------ | -------------------- | ---- | -------------------------- |
| POST   | `/auth/register`     | —    | Create account (JWT)       |
| POST   | `/auth/login`        | —    | Log in (JWT)               |
| GET    | `/dashboard`         | —    | Aggregated metrics + charts|
| GET    | `/collections`       | —    | List (search/paginate)     |
| GET/POST/PUT/DELETE | `/collections/:id` | writes: ✅ | CRUD          |
| POST   | `/executions/run`    | Admin, Tester | Run a collection  |
| GET    | `/executions[/:id]`  | —    | Execution history          |
| GET    | `/reports[/:id]`     | —    | Reports + details          |
| GET    | `/logs`              | Admin | Application log stream    |
| GET    | `/my-apis`           | Signed in | Your own APIs         |
| POST   | `/my-apis`           | Signed in | Add an API to check   |
| POST   | `/my-apis/:id/run`   | Signed in | Check it now          |
| DELETE | `/my-apis/:id`       | Signed in | Delete it             |
| GET    | `/docker`, `/github` | —    | Infra status (mocked)      |

### Running collections

Each collection is linked to one or more folders of the Postman file through its
`folders` field, and runs only those. **Test Execution** in the dashboard (or
`POST /executions/run`) starts a real Newman run against the live API and saves
the results. A run cannot start another run, and a collection cannot run twice at
the same time; both return `409`.

### Check your own API

Anyone who creates an account can add their own API on the **My APIs** page and
check whether it works. There are two ways:

- **Web address:** enter only the address. It passes if it answers with a
  success code. Specific requests and expected status codes can be added.
- **Postman file:** upload an exported collection. A small one to start from is
  [`public/example.postman_collection.json`](public/example.postman_collection.json).
  Status-code and response-time checks are used. Scripts are never run, because
  they are a stranger's code, and the page lists whatever was left out.

Each user sees only their own APIs (up to 10), and saved keys are encrypted with
`JWT_SECRET`. Private addresses such as `localhost` are refused, so the server
can't be used to reach its own network. To check APIs on your own computer, set
`ALLOW_PRIVATE_APIS=true` in `backend/.env`. Never do that on a public server.

### Logs

Every API response, login, execution and server-side error is persisted to a
`logs` table and exposed read-only at `GET /logs`, which the **Log Viewer** page
consumes. Entries include user emails, so only Admins can read them:

| Query param | Values                                            | Default |
| ----------- | ------------------------------------------------- | ------- |
| `type`      | `REQUEST` · `AUTH` · `EXECUTION` · `ERROR` · `SYSTEM` | all |
| `level`     | `info` · `warn` · `error`                          | all     |
| `page`      | positive integer                                   | `1`     |
| `pageSize`  | positive integer (max `200`)                       | `50`    |

Logs are written at runtime rather than seeded, so the viewer fills up as you
use the app. The UI adds client-side search on top of the type/level filters.

## Running Newman

Start the backend (e.g. `docker compose up`), then:

```bash
npm run test:api        # CLI + HTML + JUnit reports → reports/
npm run test:api:cli    # CLI only
```

Reports are written to `reports/newman-report.html` and `reports/newman-report.xml`.

## API Test Results

Latest Newman run against the dockerized backend:

| Metric              | Result |
| ------------------- | ------ |
| Requests            | 36     |
| Assertions          | 91     |
| Failures            | **0**  |
| Avg. response time  | ~22ms  |

Every endpoint is covered with assertions for status codes, JSON schema,
required fields, response time, `Content-Type`, authentication and error
responses. See [docs/TESTING.md](docs/TESTING.md) for the full strategy.

## Running GitHub Actions

The workflow at `.github/workflows/api-tests.yml` runs on every `push` and
`pull_request`: it boots the stack with docker-compose, waits for the backend,
runs Newman, uploads reports as artifacts, and fails if any assertion fails.

Run it locally with [`act`](https://github.com/nektos/act):

```bash
act -j api-tests            # requires Docker + act
```

## Deployment

- **Backend + DB** — deploy `backend/` via its Dockerfile to any container host
  (Railway, Render, Fly.io, ECS). Provide `DATABASE_URL`, `JWT_SECRET`,
  `CORS_ORIGIN`; the entrypoint applies migrations on boot and seeds the
  database if it is empty. Collections need the `postman/` folder mounted at
  `/app/postman`, as in `docker-compose.yml`.
- **Frontend** — the root Dockerfile builds a static nginx image; or deploy
  `dist/` to any static host (Vercel/Netlify). Set `VITE_API_BASE_URL` to the
  deployed backend.

## Screenshots

### Dashboard
![Dashboard](docs/screenshots/dashboard.png)

### Collections
![Collections](docs/screenshots/collections.png)

### Executions
![Executions](docs/screenshots/executions.png)

### Reports
![Reports](docs/screenshots/report-detail.png)

### Newman test report
![Newman report](docs/screenshots/newman.png)

### GitHub Actions
![GitHub Actions](docs/screenshots/github-actions.png)

### Docker containers
![Docker containers](docs/screenshots/docker.png)

## Future Improvements

- WebSocket/SSE stream for live execution progress from the real runner.
- Real Docker Engine (`dockerode`) and GitHub REST integrations.
- Refresh tokens + role-based admin UI and a frontend login screen.
- Jest + Supertest unit/integration tests alongside the Newman suite.
- Server-side pagination/sorting wired to the collections list.
