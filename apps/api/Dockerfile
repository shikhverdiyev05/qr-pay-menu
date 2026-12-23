FROM node:24-alpine AS build
WORKDIR /repo
RUN npm i -g pnpm@12.30.1
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile --ignore-scripts --filter @qrpay/api...
COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN pnpm --filter @qrpay/api build \
  && pnpm --filter @qrpay/api deploy --legacy --prod --ignore-scripts /out

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/node_modules node_modules
COPY --from=build /out/package.json ./
COPY --from=build /repo/apps/api/dist dist
USER node
EXPOSE 4000
# Indexes are built first, on every start: hosts without a pre-deploy step (Render free) need it,
# and it only creates what is missing. Stack traces point at the TypeScript sources.
CMD ["sh", "-c", "node dist/db-indexes.js && exec node --enable-source-maps dist/server.js"]
