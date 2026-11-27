# ---------- Build do front-end ----------
FROM node:22-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---------- Build da API ----------
FROM node:22-alpine AS backend
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build && npm prune --omit=dev

# ---------- Imagem final ----------
FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=3333 \
    DATABASE_PATH=/app/data/apoia-ai.db \
    STATIC_DIR=/app/public
WORKDIR /app/backend

COPY --from=backend /app/backend/package.json /app/backend/openapi.yaml ./
COPY --from=backend /app/backend/node_modules ./node_modules
COPY --from=backend /app/backend/dist ./dist
COPY --from=frontend /app/frontend/dist /app/public

# Roda como usuário sem privilégios; só a pasta de dados é gravável.
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node

EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3333/api/health || exit 1

CMD ["node", "dist/server.js"]
