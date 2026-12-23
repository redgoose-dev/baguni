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
COPY resource ./resource
COPY jsconfig.json ./
RUN bun run build:server

FROM gcr.io/distroless/cc-debian13@sha256:d3060f1f46d2e4b2e11b5dfc1244df4402ec9f3e3cc2ecca5eae6bd1ee76890a AS runtime
WORKDIR /app
COPY --from=production /app/node_modules ./node_modules
COPY --from=server /app/dist/baguni ./dist/baguni
COPY --from=client /app/dist/public ./dist/public
COPY .env ./
EXPOSE 80
ENTRYPOINT ["/app/dist/baguni"]
CMD ["serve"]

# Only the test runner needs a separate Bun executable.
FROM runtime AS test
COPY --from=production /usr/local/bin/bun /usr/local/bin/bun
ENTRYPOINT ["/usr/local/bin/bun"]
CMD ["tests/aot-smoke.js"]

FROM runtime AS release
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD ["/app/dist/baguni", "healthcheck"]
