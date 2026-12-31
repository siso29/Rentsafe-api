# RentSafe API

Shared NestJS backend for the RentSafe rental housing discovery and tenant management platform (Dire Dawa, Ethiopia).

## Stack
- NestJS `12.x` + TypeScript `6.x` (ESM)
- Prisma ORM `7.10.1` + `@prisma/adapter-pg`
- PostgreSQL `16-alpine` (Docker Compose, bound to `127.0.0.1:5432`)
- Vitest + Supertest

## Local Setup
```powershell
npm install
Copy-Item .env.example .env
docker compose up -d
npx prisma validate
npx prisma generate
npx prisma migrate dev
```

Stop containers **without** deleting data:
- `docker compose stop` — preserves containers, network, and volume.
- `docker compose down` — removes containers/network while preserving `rentsafe_pgdata`. Never pass `-v` unless intentionally wiping local data.

## Domain Entities (Unit 07C)
- `User` (`TENANT`, `LANDLORD`, `ADMIN`) — `Restrict` on owned properties and rental applications; `Cascade` on favorites.
- `Property` (`APARTMENT`, `HOUSE`, `ROOM`, `STUDIO`; `DRAFT`, `AVAILABLE`, `RESERVED`, `RENTED`, `ARCHIVED`; `Decimal(12,2)` ETB rent with `CHECK > 0`, `bedrooms >= 0`, `bathrooms >= 0`).
- `PropertyImage` (`storageKey` unique, `(propertyId, position)` unique, `position >= 0`, `Cascade` on property delete).
- `Favorite` (`(userId, propertyId)` unique, `Cascade` on user/property delete).
- `RentalApplication` (`PENDING`, `ACCEPTED`, `REJECTED`, `WITHDRAWN`; `(userId, propertyId)` unique; `Restrict` on user/property delete to preserve history). Note: an accepted application is **not** a signed lease.

## Verification Commands
```powershell
npm run lint
npx tsc --noEmit
npm run test
npm run test:e2e
npm run build
```

## Endpoints
- `GET /api/health` — Process liveness check (does not check DB readiness)
- `GET /api/docs` / `GET /api/docs-json` — Swagger OpenAPI (non-production only)

## Current Limitations
Authentication, RBAC, property CRUD, favorites, and application endpoints are **not yet implemented** (Unit 07D+).
