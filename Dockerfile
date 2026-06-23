# ── Stage 1: build the React frontend ──────────────────────────────────────
FROM node:22-bookworm-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ── Stage 2: runtime (API + built frontend on one port) ────────────────────
FROM node:22-bookworm-slim AS runtime
WORKDIR /app/backend

# Backend deps (prebuilt better-sqlite3 binary, no compiler needed). Prod only.
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/ ./

# Serve the built frontend from the API.
COPY --from=frontend /app/frontend/dist /app/frontend/dist

ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/app/data/app.db \
    FRONTEND_DIST=/app/frontend/dist \
    JWT_SECRET=docker-demo-secret-change-me \
    SUPER_ADMIN_USER=superadmin \
    SUPER_ADMIN_PASS=superadmin123

RUN mkdir -p /app/data
EXPOSE 3000

# Seed a fresh demo dataset, then start the server. `docker logs` shows the
# demo credentials. Restarting the container resets to the known demo state.
CMD ["sh", "-c", "node src/seed.js && node src/index.js"]
