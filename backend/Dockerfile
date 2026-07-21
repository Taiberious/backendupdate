FROM node:18-alpine AS base
WORKDIR /app

# Install production dependencies only
FROM base AS deps
COPY package*.json ./
RUN npm ci --only=production

FROM base AS runner
COPY --from=deps /usr/local/lib/node_modules /usr/local/lib/node_modules
COPY . .
ENV NODE_ENV=production
EXPOSE 5000
CMD ["node", "server.js"]
