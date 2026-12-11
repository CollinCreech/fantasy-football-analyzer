# Fantasy Football Analyzer

A React and FastAPI dashboard for viewing private ESPN fantasy football league rosters and current-week scores.

## Features

- Select a league team and view its roster.
- Browse league standings by playoff seed, points for, or points against.
- Search players and filter by position.
- Compare both teams’ lineups, scores, and score margin in the current weekly matchup.
- Rank free agents and waiver players by recent fantasy points, filter by position, and compare them with your roster.
- See eligible start/sit swaps based on recent fantasy scoring.
- Compare how a hypothetical trade affects both teams’ starting lineups and roster depth.
- Find one-for-one and two-for-one trades across the league and preview their lineup impact.
- Display current-week actual fantasy points and a projection based on the previous three weeks, alongside ESPN’s projection when available.
- Review up to six completed weeks of fantasy scoring and a three-week rolling average.
- Open a player card for up to five recent games from [nflverse](https://nflverse.com/),
  with position-specific NFL stats for quarterbacks, running backs, receivers, tight ends, and kickers.
- Protect access with app login credentials and keep ESPN cookies on the backend.


## Project layout

```text
.github/workflows/  Automated frontend and backend checks
frontend/          React application
backend/           FastAPI application, configuration template, and tests
Dockerfile         Combined frontend/backend production image
```

## Local setup

Use Python 3.12 and Node.js 22. Run these commands from the repository root.

```bash
python3 -m venv backend/.venv
source backend/.venv/bin/activate
python -m pip install -r backend/requirements-dev.txt
cp backend/.env.example backend/.env
```

On Windows PowerShell, activate with `./backend/.venv/Scripts/Activate.ps1` and copy the template using `Copy-Item backend/.env.example backend/.env`.

Fill in `backend/.env` with your app login, league ID, season, and ESPN cookies.
See [backend configuration](backend/README.md) for cookie setup. Never commit real credentials.

Start the backend:

```bash
python -m uvicorn main:app --app-dir backend --reload
```

In a second terminal:

```bash
cd frontend
npm ci
npm start
```

Open http://localhost:3000. The frontend proxies API requests to port 8000.
API documentation is available at http://localhost:8000/docs. Sign in with your configured app credentials.

## Demo mode

To explore fictional teams and scores without ESPN credentials, set this
in `backend/.env` and restart the backend:

```dotenv
DEMO_MODE=true
```

Start the backend and frontend using the local setup instructions.
Demo mode allows access without app login and never contacts ESPN,
even when ESPN credentials are configured. Demo teams and fantasy scores
are fictional. Player game logs use public 2025 NFL stats from nflverse.

For a public Docker demo:

```bash
docker build -t fantasy-football-analyzer .
docker run --rm -e DEMO_MODE=true -p 8000:10000 fantasy-football-analyzer
```

Open http://localhost:8000.

To return to your private league, set `DEMO_MODE=false`, configure app
login and ESPN credentials, and restart the backend.

## Tests and build

Backend, from the repository root with the virtual environment activated:

```bash
cd backend
python -m unittest discover -v
```

Frontend, in a separate terminal from the repository root:

```bash
cd frontend
npm test -- --watchAll=false --runInBand
npm run build
```

GitHub Actions runs backend tests, frontend tests, and the frontend build on pushes and pull requests.

## Docker

From the repository root:

```bash
docker build -t fantasy-football-analyzer .
docker run --rm --env-file backend/.env -p 8000:10000 fantasy-football-analyzer
```

Open http://localhost:8000. The container serves both the built frontend and API.
Credentials are supplied at runtime; environment files are excluded from the image.

For hosted deployments, set the build context to the repository root and the Dockerfile path to `Dockerfile`. Configure the same environment variables through your hosting service and use HTTPS. The container listens on `PORT`, defaulting to 10000.


## Release versions

### 1.0.0

- League-wide Trade Finder ranks one-for-one and two-for-one offers by recent starter scoring gains.
- Trade previews show both teams’ lineup and roster depth changes. One-QB leagues get a positional check for one-for-one QB–RB offers.
- The redesigned dashboard brings together rosters, matchups, waivers, start/sit suggestions, trades, and standings in a responsive layout.
- Run with a private ESPN league or sample data in demo mode.

The app version lives in `frontend/package.json`. Use a minor bump for a
feature release and a patch bump for fixes. To update the package and lockfile
together, run `npm --prefix frontend version minor --no-git-tag-version`
or replace `minor` with `patch`.

Build and run the versioned Docker demo from the project root:

```bash
docker build -t fantasy-football-analyzer:1.0.0 .
docker run --rm -e DEMO_MODE=true -p 127.0.0.1:8080:10000 fantasy-football-analyzer:1.0.0
```

Open http://localhost:8080. Tag the release commit as `v1.0.0`.
