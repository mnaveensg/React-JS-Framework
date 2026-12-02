# Build from the repository root so the SQL migrations are available:
#   docker build -f backend/Dockerfile -t access-control-api .
FROM node:25-alpine AS deps
WORKDIR /srv/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

FROM node:25-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /srv/backend
COPY --from=deps --chown=node:node /srv/backend/node_modules ./node_modules
COPY --chown=node:node backend/package.json ./package.json
COPY --chown=node:node backend/src ./src
# MIGRATIONS_DIR defaults to ../database/migrations, which resolves to this folder.
COPY --chown=node:node database/migrations /srv/database/migrations
RUN mkdir -p logs && chown node:node logs
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/v1/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "src/server.js"]
