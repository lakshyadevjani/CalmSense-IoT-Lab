# CalmSense — IoT stress & wellness simulation

An educational IoT signal monitor that generates heart rate, galvanic skin response (GSR), oxygen saturation and temperature readings. It visualizes a weighted stress index using the original four-component heuristic. No physical sensors are connected; the score is not clinically validated and cannot diagnose stress or anxiety.

![CalmSense synthetic demo dashboard](docs/dashboard.png)

## Try the demo (no account, database or credentials)

**Hosted public simulation:** [Open CalmSense](https://lakshya-calmsense.onrender.com/demo). The Render free-tier service runs the same project dashboard with `HOST=0.0.0.0 npm run demo`, using `npm ci` and Node 24. It exposes no private operator API or reading store and may take time to wake from inactivity.

Requires Node.js 24 or newer.

```sh
npm ci
npm run demo
```

Open http://127.0.0.1:8000/demo. Choose a scenario, start or pause the simulator, generate individual samples, switch the trend chart, and export CSV. The demo starts with a deterministic teaching fixture and sends no readings to a server.

## Private operator mode

1. Copy `.env.example` to `.env` (never commit it). Set a fresh random 32+ character session secret, username, and password hash. Use `node create-password-hash.js` interactively; the password is not echoed.
2. Start with `node --env-file=.env server.js`, then visit http://127.0.0.1:8000.
3. For production, configure `NODE_ENV=production`, `MONGODB_URI`, HTTPS and a trusted reverse proxy. Set `TRUST_PROXY=1` only when exactly one trusted proxy exists, and set `APP_ORIGIN` to the public HTTPS origin. Supply a persistent private `DATA_FILE` and bind `HOST=0.0.0.0` only behind the proxy. MongoDB stores sessions, not sensor readings.

## Architecture

- **Browser:** shared deterministic generator, Canvas trend chart, weighted index breakdown, CSV export.
- **Express:** session login, explicit same-origin request checks, rate limiting, strict CSP, schema validation, timestamp and score recomputation.
- **Storage:** single-operator, atomic JSON writes (100 latest samples retained; latest 30 displayed). Paused simulation rejects new reading submissions.
- **Score:** normalized HR (30%), GSR (35%), inverse SpO₂ (20%) and temperature (15%), clamped per feature; the model outputs an integer 0–100. Bands are descriptive model bands only.

Browser demo and private operator mode are intentionally separate. The simulation is deterministic, not a diagnostic model. Do not enter personal or biomedical data.

## Tests

```sh
npm test          # model, storage, authorization and demo API tests
npm run test:mongo # requires disposable local MongoDB on port 27017
npm audit --omit=dev
```

The GitHub workflow runs both test suites with a disposable MongoDB service. See [security notes](docs/SECURITY.md).
