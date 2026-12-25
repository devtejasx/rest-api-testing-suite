# Public demo

Live at **https://rest-api-testing-suite.vercel.app**. Sign in with the **Tester**
button on the login page to start real test runs.

| Part | Where it runs |
| --- | --- |
| Web page | Vercel, built from this folder with `VITE_DEMO=true` |
| API | A container on Vercel, built from `Dockerfile.demo` |
| Database | Neon Postgres (free plan), `rest-api-testing-suite-db` |

`vercel.json` connects them: `/api/*` goes to the API, everything else to the page.

## How the demo differs from a local setup

- The admin password is random and private, so the login page offers only Tester
  and Viewer. It is saved as `SEED_ADMIN_PASSWORD` in the Vercel project settings.
- A note at the top of every page says which numbers are sample data.
- Anyone can create an account and check their own API under **My APIs**. Keep
  `ALLOW_PRIVATE_APIS` unset here. Changing `JWT_SECRET` makes saved APIs unreadable.
- `TRUST_PROXY=1` gives each visitor their own rate limit.
- HTML reports are temporary and disappear when the container sleeps. Run results
  stay in the database.

## Publishing a change

```bash
vercel deploy --prod
```

The container does not run migrations. If you added one, apply it first:

```bash
vercel env run -e production -- sh -c 'cd backend && DATABASE_URL="$DATABASE_URL_UNPOOLED" npx prisma migrate deploy'
```

## Taking it down

Delete the `rest-api-testing-suite` project and the `rest-api-testing-suite-db`
database in Vercel.
