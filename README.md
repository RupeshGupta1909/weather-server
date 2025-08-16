Weather Microservice (Node.js + MySQL + Cron)

Two endpoints that serve weather from your own DB cache for many users while staying under OpenWeather One Call 3.0 daily limits. A cron/trigger fetches provider data once per zone and stores it. Requests never fan out to the provider.

- GET `/weather/current?lat={}&lon={}`
- GET `/weather/forecast?lat={}&lon={}&days=5`
- POST `/weather/fetch-now` (manual trigger for fetch job)

Data model uses MySQL spatial types to map user location to a zone. Zones are seeded from a district GeoJSON boundary into ~200 hex cells.

Note: Using One Call 3.0 requires a separate subscription and activation in your OpenWeather account. A 401 Unauthorized indicates missing activation/subscription or wrong key. See FAQ: https://openweathermap.org/faq#error401 and docs: https://openweathermap.org/api/one-call-3

Requirements

- Node.js 18+
- npm 9+
- MySQL 8.0 (SRID 4326) — via Docker or a local install

Environment

Copy and edit `.env`:

```
cp .env.example .env
```

Required variables:
- OPENWEATHER_API_KEY — your OpenWeather key (must be subscribed/activated for One Call 3.0)
- DB_HOST DB_PORT DB_USER DB_PASSWORD DB_NAME
- PORT — API port (default 3000)
- FETCH_INTERVAL_HOURS — e.g., 3 or 4
- CONCURRENCY — parallel fetch limit (e.g., 8)
- MAX_CALLS_PER_DAY — provider quota guard (default 2000)

Run with Docker (recommended)

This repo ships a `docker-compose.yml` that runs MySQL 8 and Adminer UI.

1) Start services
```
docker compose up -d
```

2) Install deps, run DB migrations, seed zones
```
npm i
npm run migrate
npm run seed:zones
```

3) Start API (cron runs every 3h by default)
```
npm start
# http://localhost:3000/health
```

4) Trigger an immediate fetch (optional)
```
curl -X POST http://localhost:3000/weather/fetch-now -H 'Content-Type: application/json' -d '{}'
```

5) Browse DB with Adminer (UI)
- Open: http://localhost:8080
- System: MySQL
- Server: mysql
- Username: root
- Password: from `.env` (default `secret`)
- Database: weather_service

Run without Docker (local MySQL)

1) Install MySQL 8.0 locally and create a user/db that matches `.env`.

2) Install deps, migrate, seed
```
npm i
npm run migrate
npm run seed:zones
```

3) Start API
```
npm start
```

API usage

- Current weather (from DB cache)
```
curl "http://localhost:3000/weather/current?lat=24.15&lon=75.25"
```

- Forecast (next 5 days by default)
```
curl "http://localhost:3000/weather/forecast?lat=24.15&lon=75.25&days=5"
```

- Manual fetch for all zones (prunes older rows and keeps last 2 per zone)
```
curl -X POST http://localhost:3000/weather/fetch-now -H 'Content-Type: application/json' -d '{}'
```

Responses include `asOf` and `validUntil` so clients can manage freshness. Requests never call the provider; everything is served from DB.

Zones seeding

- Put your district boundary GeoJSON at `data/mandsaur.geojson` (WGS84/EPSG:4326). The repo includes a placeholder; replace it for production accuracy.
- The script builds a hex grid and clips to boundary, targeting ~200 zones (configurable via `TARGET_ZONES`).
- Re-running the script is idempotent (UPSERT on unique zone name).

Commands:
```
npm run seed:zones
```

Spatial notes

- All geometries use SRID 4326 (WGS84). Store points as `POINT(lon lat)`.
- Zone lookup uses `ST_Contains(polygon, POINT(lon,lat))` with a spatial index.

Provider calls and limits

- Fetch job calls OpenWeather once per zone; one response includes current and 8-day daily forecast.
- Concurrency is limited (`CONCURRENCY`).
- A quota guard (optional) can cap calls per day via `provider_quota`.
- Error 401 causes include missing One Call 3.0 subscription/activation, missing/incorrect key. Verify with a direct request once subscribed:
```
curl "https://api.openweathermap.org/data/3.0/onecall?lat=24.2&lon=75.25&appid=YOUR_KEY"
```

Common issues

- 401 from One Call 3.0: ensure subscription to “One Call API 3.0 (One Call by Call)” and wait up to ~2 hours for activation. Also confirm you’re not swapping lat/lon.
- No data for `/weather/*`: seed zones, trigger a fetch, and check DB connectivity.

Useful scripts

- `npm run migrate` — creates tables and indexes
- `npm run seed:zones` — generates and upserts zones
- `npm run fetch:now` — manual fetch for all zones
- `npm start` — start API + cron

License / Terms

- Ensure your usage complies with OpenWeather’s terms and subscription limits.


