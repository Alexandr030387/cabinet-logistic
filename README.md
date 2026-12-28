# Calgary Dispatch

## Development

Prerequisites: Node.js, npm, and Docker Desktop.

```sh
npm install
npm run dev
```

`npm run dev` starts PostgreSQL and Redis with Docker Compose, then starts Vite. The app is available at `http://localhost:3000` unless Vite selects another port.

## Commands

- `npm run dev` — start PostgreSQL, Redis, and the development app
- `npm start` — start the same infrastructure and development app
- `npm run build` — start PostgreSQL and Redis, then create a production build
- `npm test` — run the test suite

## Data services

PostgreSQL stores dispatch jobs and truck state. Redis caches dispatch reads for 60 seconds and PostgreSQL remains the source of truth.

Default local connection values:

- PostgreSQL: `postgresql://logistic:logistic@127.0.0.1:5433/logistic`
- Redis: `redis://127.0.0.1:6380`

Copy `.env.example` to `.env` to override `DATABASE_URL` or `REDIS_URL`.
