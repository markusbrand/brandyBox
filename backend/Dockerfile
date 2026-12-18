# Brandy Box backend + optional web SPA (multi-stage). Build from repository root:
#   docker build -f backend/Dockerfile .

FROM node:22-bookworm AS webbuild
WORKDIR /web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM python:3.11-slim

WORKDIR /app

COPY backend/requirements.lock .
RUN pip install --no-cache-dir -r requirements.lock

COPY backend/app/ ./app/
RUN printf '#!/bin/sh\nexec python -m app.cli.doctor "$@"\n' > /usr/local/bin/brandybox-doctor && chmod +x /usr/local/bin/brandybox-doctor

COPY --from=webbuild /web/dist ./web_dist

ENV BRANDYBOX_STATIC_DIST_PATH=/app/web_dist

EXPOSE 8080

# Trust X-Forwarded-Proto / X-Forwarded-Host from the reverse proxy (e.g. Cloudflare Tunnel → Docker).
# Without this, OAuth redirect_uri can be http://internal:8080 while Google expects your public https URL.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8080", "--proxy-headers", "--forwarded-allow-ips", "*"]
