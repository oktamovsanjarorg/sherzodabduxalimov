# syntax=docker/dockerfile:1
# Bitta build bosqichi va uchta runtime target: app (api va bot), web (nginx + Mini App)

FROM node:22-bookworm-slim AS deps
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/bot/package.json apps/bot/
COPY apps/miniapp/package.json apps/miniapp/
COPY apps/admin/package.json apps/admin/
COPY packages/db/package.json packages/db/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
RUN pnpm install --frozen-lockfile
# Prisma klienti node_modules ichiga yoziladi: shu bosqichda yaratilsa, quyidagi katta qatlam sxema o'zgarmaguncha bir xil qoladi
COPY packages/db/prisma packages/db/prisma
RUN pnpm --filter @onatili/db exec prisma generate

FROM deps AS build
# Brauzer xato hisobotida ko'rinadigan versiya (CI commit SHA beradi)
ARG APP_VERSION=""
ENV APP_VERSION=$APP_VERSION
COPY . .
RUN pnpm build
# Runtime uchun node_modules'siz nusxa: har commit'da faqat shu kichik qatlam o'zgaradi
RUN mkdir /out && tar -C /app --exclude=node_modules --exclude=.turbo --exclude=./apps/miniapp --exclude=./apps/admin -cf - . | tar -C /out -xf -

# --- api, bot va video worker uchun umumiy runtime ---
FROM node:22-bookworm-slim AS app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates ffmpeg && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app
# Og'ir qatlam (node_modules): deploy'lar orasida o'zgarmaydi, server uni qayta tortmaydi
COPY --from=deps /app /app
COPY --from=build /out /app
# Video volume uchun: named volume birinchi ulanishda shu egalikni oladi
RUN mkdir -p /data/media && chown -R node:node /data/media
USER node

# --- Mini App statik fayllari ---
FROM nginx:1.27-alpine AS web
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/miniapp/dist /usr/share/nginx/html
COPY --from=build /app/apps/admin/dist /usr/share/nginx/html/admin
