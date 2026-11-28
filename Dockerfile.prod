# Multi-stage Dockerfile for Production Deployment
FROM node:20-alpine AS builder

WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=5050

COPY pbl-program-intelligence/package*.json ./
RUN npm ci --only=production

COPY pbl-program-intelligence/ ./
COPY --from=builder /app/client/dist ./public
COPY candidate_package/03_Grant_Reporting_Evidence/images ../candidate_package/03_Grant_Reporting_Evidence/images

EXPOSE 5050

CMD ["node", "server.js"]
