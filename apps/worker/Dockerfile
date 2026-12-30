FROM node:24-bookworm-slim AS manifests
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/worker/package.json apps/worker/
COPY packages/contracts/package.json packages/contracts/
COPY packages/library/package.json packages/library/

FROM manifests AS build
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
RUN ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm ci --no-audit --no-fund \
    --include-workspace-root=false \
    --workspace=@laterbox/contracts --workspace=@laterbox/library --workspace=@laterbox/worker
COPY tsconfig.base.json tsconfig.node.json ./
COPY packages/contracts/tsconfig.json packages/contracts/
COPY packages/contracts/src packages/contracts/src/
COPY packages/library/tsconfig.json packages/library/
COPY packages/library/src packages/library/src/
COPY apps/worker/tsconfig.json apps/worker/
COPY apps/worker/src apps/worker/src/
RUN npm run build -w @laterbox/contracts \
    && npm run build -w @laterbox/library \
    && npm run build -w @laterbox/worker \
    && npm run models -w @laterbox/worker

FROM manifests AS production-dependencies
RUN ONNXRUNTIME_NODE_INSTALL_CUDA=skip npm ci --omit=dev --no-audit --no-fund \
    --include-workspace-root=false \
    --workspace=@laterbox/contracts --workspace=@laterbox/library --workspace=@laterbox/worker

FROM node:24-bookworm-slim AS runtime
WORKDIR /app
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates ffmpeg \
    && rm -rf /var/lib/apt/lists/*
COPY --from=production-dependencies /app/ /app/
COPY --from=build /app/packages/contracts/dist/ packages/contracts/dist/
COPY --from=build /app/packages/library/dist/ packages/library/dist/
COPY --from=build /app/apps/worker/dist/ apps/worker/dist/
COPY --from=build /app/apps/worker/models/ apps/worker/models/
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787
EXPOSE 8787
USER node
CMD ["node", "apps/worker/dist/main.js"]
