# Feature Flags

A small multi-tenant feature-flag service. A super admin creates organizations,
each organization's admins manage their own flags, and end users see which
features are turned on for them. Flags can be switched on for a whole
organization or for individual users, so you can roll something out to one
person before everyone.

It's a backend API (Node/Express + SQLite) and one React app split into three
screens — super admin, org admin, and end user.

## Try it in 30 seconds

```bash
docker build -t feature-flags .
docker run -p 3000:3000 feature-flags
```

Open <http://localhost:3000>. The container seeds itself with two organizations,
a handful of users, and flags in every possible state. Each login screen has
**one-click demo buttons**, so you never have to type a password — pick an
account and you're in.

## Demo accounts

Everything below is created by the seed. All org passwords are `password123`;
the super admin is `superadmin` / `superadmin123`. On the login screens you can
just click these instead of typing.

| Screen | Account | What's interesting about them |
|--------|---------|-------------------------------|
| Super Admin | `superadmin` | Creates and lists organizations |
| Org Admin | `admin@acme.test` | Manages Acme Corp's flags |
| Org Admin | `admin@globex.test` | Manages Globex's flags |
| End User | `alice@acme.test` | Has `dark-mode` turned on **just for her** |
| End User | `bob@acme.test` | Has `priority-support` turned off **just for him** |
| End User | `carol@globex.test` | In a different org — sees Globex's flags only |

## What to try

1. Log in as **alice** — `dark-mode` shows as enabled even though it's off by
   default for the org. Log in as **bob** in another tab — for him it's off.
   That's per-user targeting.
2. Log in as **admin@acme.test**, open a flag's **Target** dialog, and flip a
   user on or off. Re-check that user's screen.
3. Notice `new-dashboard` is on for Acme but off for Globex — same key, two
   orgs, no leakage between them.

## How it works

There are three roles. The super admin uses fixed credentials from config and
only creates organizations. Org admins and end users sign up and belong to
exactly one organization.

A flag has an organization-wide default (on/off). On top of that, an admin can
add a per-user override. Resolving a flag for a user is simple:

```
override for (flag, user) exists?  → use it
otherwise                          → use the flag's org default
```

The organization a request belongs to always comes from the signed-in user's
token, never from the request body, and every query is scoped to it. So one
org can't read or change another org's flags — a cross-org request gets a 404,
not even a hint that the thing exists.

## Data model

```
organizations       id, name (unique)
roles               super_admin | org_admin | end_user   (seeded)
users               belongs to one org + one role, unique email, bcrypt hash
feature_flags       belongs to one org, unique (org_id, key), enabled default
flag_user_overrides one row per (flag, user) — wins over the flag default
audit_log           who changed what, per org
```

## API

Errors all come back as `{ "error": { "code", "message" } }`. Status codes:
`400` bad input, `401` bad/missing token, `403` wrong role, `404` not found
(including another org's resource), `409` duplicate.

| Method | Path | Who | Notes |
|--------|------|-----|-------|
| POST | `/api/auth/super-admin/login` | — | config credentials |
| POST | `/api/auth/signup` · `/api/auth/login` | — | org admin / end user |
| GET · POST | `/api/organizations` | public · super admin | list / create |
| GET · POST | `/api/flags` | org admin | list (with override counts) / create |
| PATCH · DELETE | `/api/flags/:id` | org admin | set default / delete |
| GET · PUT · DELETE | `/api/flags/:id/overrides/:userId` | org admin | per-user targeting |
| GET | `/api/users` · `/api/audit` | org admin | members / activity |
| GET | `/api/flags/check?key=` · `/api/flags/me` | end user | one flag / all flags, resolved |

## Running locally (without Docker)

Needs Node 20+.

```bash
npm run install:all                 # root + backend + frontend deps
cp backend/.env.example backend/.env
npm --prefix backend run seed       # load the demo data (optional)
npm run dev                         # API on :4000, web on :5173
```

In dev the Vite server proxies `/api` to the backend, so you still hit one URL
(<http://localhost:5173>).

## Tests

```bash
npm test
```

46 backend tests run on an in-memory database — no setup, no config. They cover
auth and role checks, cross-tenant isolation, the full flag and targeting
lifecycle, the seed, and the edge cases: malformed JSON, oversized and
over-length input, bad ids, duplicate keys, and every flag-resolution path.

## Decisions and trade-offs

- **Custom auth on purpose.** JWTs signed with `jsonwebtoken`, passwords hashed
  with bcrypt. No hosted auth provider — that was a constraint.
- **SQLite via better-sqlite3.** It's synchronous, fast, and needs no separate
  service, which keeps the Docker image to one container. For a bigger
  deployment you'd move to Postgres; the query layer is small and isolated.
- **The org list is public** so the signup dropdown can show it. That leaks org
  names. In production this would be an authenticated list or invite codes — I
  left it open so the demo is one click.
- **Out of scope:** rate limiting, refresh tokens, email verification, and
  percentage-based rollouts. Per-user targeting is in; percentage buckets are
  the obvious next step and would slot into the same resolve step.

## Layout

```
backend/    Express API, SQLite, seed, tests
frontend/   React app (Vite + shadcn/ui), three screens
Dockerfile  builds the web app and serves it from the API on one port
```
