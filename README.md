# Midland Backend

Simple Express + MongoDB backend for Midland clone.

Setup

1. Copy `.env.example` to `.env` and set `MONGO_URI` and `JWT_SECRET`.
2. Install dependencies: `npm install`.
3. Run in development: `npm run dev`.

API

- POST /api/auth/signup { name, email, password }
- POST /api/auth/signin { email, password }
- POST /api/auth/signout

Both signin and signup set an httpOnly cookie named `token` containing the JWT. Replace MONGO_URI in `.env` with your connection string.

Admin and roles

- The `User` model has a `role` field with values `user` (default) or `admin`.
- To create an admin via the signup endpoint, include `adminSecret` in the request body and set the same secret in environment as `ADMIN_SECRET`.

Example admin signup request body:

```
{ "name": "Admin", "email": "admin@example.com", "password": "strongPass123", "adminSecret": "your_admin_secret_here" }
```

There is also a `requireAuth` middleware (checks JWT cookie) and a `requireAdmin` middleware to protect admin-only routes.

OTP verification

- To avoid fake accounts, signup now requires an OTP verification step.
- Flow:
  1.  POST `/api/auth/request-otp` with { email } — the server generates a 6-digit OTP and stores it (expires in 10 minutes). If SMTP is configured via env vars, it will email the OTP.
  2.  POST `/api/auth/signup` with { name, email, password, otp } — the server verifies the otp for that email and completes the signup.

Env vars for SMTP are documented in `.env.example`.

## Creating an admin from the CLI

A small helper script is provided to create an admin user directly using your `MONGO_URI` and the backend models.

Run from the repo root (ensure `backend/.env` is configured with `MONGO_URI` and `ADMIN_SECRET`):

```
node ./backend/scripts/create-admin.js --name "Admin" --email admin@example.com --password "strongPass123" --adminSecret supersecretadminkey
```

If you omit arguments the script will prompt interactively. The script requires `ADMIN_SECRET` to be set either in `backend/.env` or passed via `--adminSecret`.
