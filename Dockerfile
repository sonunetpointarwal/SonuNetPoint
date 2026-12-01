FROM node:24-slim

WORKDIR /app

# Install build tools only if needed for native SQLite fallback, keep image slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*

COPY server/package*.json ./server/
RUN npm --prefix server ci --omit=dev

COPY package.json ./
COPY server/src ./server/src
COPY web ./web
COPY admin ./admin
COPY scripts ./scripts

RUN mkdir -p /app/server/data /app/server/tmp_uploads \
  && chmod 700 /app/server/tmp_uploads

ENV NODE_ENV=production
ENV PORT=3000
ENV TRUST_PROXY=true

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/src/index.js"]
