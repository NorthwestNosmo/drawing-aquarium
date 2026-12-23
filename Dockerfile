# Drawing Aquarium: a tiny image (~50 MB). No npm install needed: the server has no dependencies.
FROM node:22-alpine

WORKDIR /app
COPY package.json server.js ./
COPY public ./public

# Drawings and settings live in /data: mount a volume there so they survive updates.
ENV PORT=8080 DATA_DIR=/data NODE_ENV=production
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/info" >/dev/null || exit 1

CMD ["node", "server.js"]
