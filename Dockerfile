FROM node:20-alpine@sha256:fb4cd12c85ee03686f6af5362a0b0d56d50c58a04632e6c0fb8363f609372293

WORKDIR /app

# Cài dependency trước để tận dụng layer cache
COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

EXPOSE 3000

# Giống MedBook: lần chạy đầu tự tạo schema và nạp dữ liệu mẫu. Có prisma/migrations
# → migrate deploy; chưa có (trước GL-104) → db push để container vẫn lên được.
# Dữ liệu demo được nạp thủ công trên DB mới, sau khi chạy migration.
CMD ["sh", "-c", "if [ -d prisma/migrations ]; then npx prisma migrate deploy; else npx prisma db push --skip-generate; fi && npm run start"]
