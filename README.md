# Fantasy Football Analyzer

**[Try the live demo](https://fantasy-football-analyzer-dp5l.onrender.com/)** · Sample league data, no sign-in required.

A React and FastAPI dashboard for managing an ESPN fantasy football team. Find trades across your league, preview how an offer affects both lineups, and compare your roster with available players. Use your private ESPN league or try the app with sample data.

## Features

- **Trade Finder** searches for one-for-one and two-for-one deals across the league. Filter by players you want to send or receive, rank offers by your team’s gain or by the gain for both teams, and preview changes to each starting lineup and roster depth.
- **Roster and player cards** show current-week scores, recent scoring history, projections, and NFL game logs from [nflverse](https://nflverse.com/).
- **Lineup and waiver tools** suggest eligible start/sit swaps, rank available players by recent fantasy scoring, and compare waiver targets with your roster.
- **Matchups and standings** show weekly lineups, scores, and margins, plus league rankings by playoff seed, points for, or points against.

## Run with Docker

From the repository root, build the image:

```bash
docker build -t fantasy-football-analyzer .
```

### Demo mode

Explore fictional teams and fantasy scores without an ESPN account. Player game logs use public 2025 NFL stats.

```bash
docker run --rm -e DEMO_MODE=true \
  -p 127.0.0.1:8080:10000 fantasy-football-analyzer
```

### Private ESPN league

Copy `backend/.env.example` to `backend/.env` if you don't already have one. Set `DEMO_MODE=false` and configure your app login, ESPN league ID, season, and cookies. Keep `backend/.env` out of Git. See the [backend configuration guide](backend/README.md) for details.

```bash
docker run --rm --env-file backend/.env \
  -p 127.0.0.1:8080:10000 fantasy-football-analyzer
```

Open [localhost:8080](http://localhost:8080) after starting either container. In private league mode, sign in with the app credentials you configured.

For a hosted deployment, build from the repository root using the included `Dockerfile`, supply environment variables through your hosting service, and use HTTPS. The container listens on `PORT`, which defaults to `10000`.

## Local development

Use Python 3.12 and Node.js 22. Run the following commands from the repository root.

```bash
python3 -m venv backend/.venv
source backend/.venv/bin/activate
python -m pip install -r backend/requirements-dev.txt
```

On Windows PowerShell, activate the environment with `./backend/.venv/Scripts/Activate.ps1`.

Create `backend/.env` as described above, or set `DEMO_MODE=true` in that file to use sample data. Start the backend:

```bash
python -m uvicorn main:app --app-dir backend --reload
```

In a second terminal, start the frontend:

```bash
npm --prefix frontend ci
npm --prefix frontend start
```

Open the [dashboard](http://localhost:3000) or the [API documentation](http://localhost:8000/docs). The frontend proxies API requests to port `8000`.

## Tests and build

From the repository root, with the Python virtual environment active:

```bash
python -m unittest discover -s backend -v
npm --prefix frontend test -- --watchAll=false --runInBand
npm --prefix frontend run build
```

GitHub Actions runs these checks on pushes and pull requests. The React app lives in `frontend/`, the FastAPI app lives in `backend/`, and the production Docker image serves both.

## Release

[Version 1.0.0](https://github.com/CollinCreech/fantasy-football-analyzer/tree/v1.0.0) includes league-wide trade discovery, before-and-after lineup previews, and the redesigned dashboard. The app version is tracked in `frontend/package.json`.
