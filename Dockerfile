# © 2026 aiaiaiai · aiaiaiai.org
# SPDX-License-Identifier: MPL-2.0
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY build.mjs catalog.mjs format.mjs style.css client.js train.png ./
COPY source/1.md ./source/1.md
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=1927 DB_FILE=/data/readers.sqlite
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/source/1.md ./source/1.md
COPY package.json app.mjs catalog.mjs format.mjs identity.mjs store.mjs server.mjs ./
RUN mkdir /data && touch /data/.volume-initialized && chown -R node:node /data && chmod 700 /data
USER node
EXPOSE 1927
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["node","-e","fetch('http://127.0.0.1:1927/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node","server.mjs"]
