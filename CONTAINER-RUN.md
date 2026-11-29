# Container runtime

The Docker image starts with node server.js, not the local npm start command that requires a .env file. Existing .dockerignore rules exclude .env and SQLite files. Settings and persistent data are supplied at runtime.

## Local Codespaces workflow

Keep using the existing npm start workflow and your private .env. This update does not edit the real .env, authentication rules, dependencies, CI or the existing database.

## Standalone Docker workflow (development/test)

Build from the repository root:

    docker build -t fip-club-events .
    docker volume create fip-club-events-data

Create a private runtime environment file outside the repository, containing actual SESSION_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and PUBLIC_BASE_URL values. GEMINI_API_KEY is optional. Do not include DB_PATH or PORT in that file when using the defaults below. Do not put any real values in Dockerfile or .env.example.

Run (replace the environment file path with your own):

    docker run --rm --name fip-club-events -p 3000:3000 --env-file /absolute/path/private-runtime.env --mount type=volume,source=fip-club-events-data,target=/data fip-club-events

The image sets NODE_ENV=production, PORT=3000 and DB_PATH=/data/database.sqlite. The named volume preserves the database across container replacement. Do not delete the volume unless you intend to delete its data. Migrations run at startup. Production does not seed demo users/events; an empty event list on the first run is expected. The application still requires Google OAuth credentials at startup. Register the callback for the exact public URL used to open the application.

Check readiness:

    curl -fsS http://localhost:3000/health

The response should be {"status":"ok"}. Stop with docker stop fip-club-events.

## Earlier verification boundary (28 November 2026)

The direct Node startup command was exercised from a temporary working directory with no .env, injected test credentials and a temporary SQLite database; health, migrations and no production seed data were checked. The user subsequently built the actual image successfully in Codespaces and launched fip-container-check with injected settings and a named volume. On 28 November 2026, curl http://localhost:3002/health returned {"status":"ok"}. A container stop was then requested; final stop status was not visible in the last supplied screenshot. A successful build alone does not verify runtime startup or persistent storage. Deployment and the full FIP rubric remain separate review items.

## Azure production checkpoint — 29 November 2026

Actual hosting is now documented in [AZURE-DEPLOYMENT.md](AZURE-DEPLOYMENT.md): https://fip-club-events-273223008.austriaeast.cloudapp.azure.com . The cloud deployment binds a private VM data directory at `/data`, instead of the standalone named data volume above. Caddy has its own persistent certificate volumes, and only it publishes 80/443. The application port is not public.

The private import checked all six migrations and 11 table digests/counts. User terminal output confirms an actual VM reboot preserved all table snapshots; both services restarted automatically and HTTPS health passed. A separate earlier Codespaces checker verified container restart/replacement persistence. No new fresh SMTP/MCP production call or full host-update audit is claimed by these checks.
