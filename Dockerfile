# syntax=docker/dockerfile:1

# --- Frontend: сборка статики (React + Vite) ---
FROM node:26-alpine AS frontend
WORKDIR /src/frontend
RUN npm install -g pnpm@12.30.1
COPY frontend/package.json frontend/pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY frontend/ ./
RUN pnpm run build

# --- Backend: сборка Go-бинарника ---
FROM golang:1.27.5-alpine AS backend
WORKDIR /src/backend
COPY backend/go.mod ./
RUN go mod download
COPY backend/ ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/app .

# --- Runtime: один образ — nginx (статика + прокси /api, /health) и Go backend ---
FROM alpine:3.23
RUN apk add --no-cache nginx supervisor
COPY docker/nginx.conf /etc/nginx/http.d/default.conf
COPY docker/supervisord.conf /etc/supervisord.conf
COPY --from=frontend /src/frontend/dist /usr/share/nginx/html
COPY --from=backend /out/app /usr/local/bin/app
EXPOSE 80
CMD ["supervisord", "-c", "/etc/supervisord.conf"]
