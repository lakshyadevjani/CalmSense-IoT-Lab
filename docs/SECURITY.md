# Security and deployment notes

- Keep credentials and real records out of Git. The clean repository contains generated fixtures only.
- The private mode is a single-operator educational app, not a multi-tenant or medical-record system. The JSON file is not encrypted; secure its directory, backups and host. Do not store real patient data.
- Production requires a MongoDB session store and secure HTTP-only SameSite cookies; use one trusted HTTPS reverse proxy and configure the exact origin. Local development memory sessions are not production sessions.
- Requests are validated; scores and timestamps are calculated server-side. Mutations require a custom same-origin header. The browser-only demo cannot read/write private records.
- Rate limiting is in-process and designed for one server process. Multiple replicas sharing a file are not supported.
- Historical repository cleanup and credential rotation are separate from this clean source snapshot. Rotate any formerly exposed credential independently. Review the database and deployment before migrating.
