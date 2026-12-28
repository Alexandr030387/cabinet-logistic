# Calgary Dispatch

## Development

Prerequisite: Node.js 22 or newer and npm.

```sh
npm install
npm run dev
```

`npm run dev` starts Vite and initializes a local SQLite database. The app is available at `http://localhost:3000`.

## Commands

- `npm run dev` — start the development app
- `npm start` — start the development app
- `npm run build` — create a production build
- `npm test` — run the test suite

## Data

The app uses a file-backed SQLite database shared by the scheduler and installer views. Dispatch changes persist across reloads in `data/cabinet-logistic.sqlite`.

Set `SQLITE_PATH` to store the database elsewhere:

```powershell
$env:SQLITE_PATH = "C:\data\cabinet-logistic.sqlite"
npm run dev
```
