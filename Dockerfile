ARG IMAGE_TAG=1.5.0

# Static assets are shared across target architectures.
FROM --platform=$BUILDPLATFORM oven/bun:${IMAGE_TAG} AS client
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY client ./client
COPY .env vite.config.js jsconfig.json ./
RUN bun run build:client

FROM oven/bun:${IMAGE_TAG} AS production
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile

FROM production AS server
COPY server ./server
COPY resource/seed.sql ./resource/seed.sql
COPY jsconfig.json ./
RUN bun run build:server

FROM oven/bun:${IMAGE_TAG}
WORKDIR /app
COPY --from=production /app/node_modules ./node_modules
COPY --from=server /app/dist/baguni ./dist/baguni
COPY --from=client /app/dist/public ./dist/public
COPY resource ./resource
COPY .env package.json jsconfig.json ./
EXPOSE 80
CMD ["./dist/baguni"]
