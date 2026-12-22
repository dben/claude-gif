FROM node:22-alpine AS build
WORKDIR /app
COPY server/package.json server/package-lock.json ./
RUN npm ci
COPY server/ ./
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/dist/server.cjs ./
USER 1000
EXPOSE 3000
CMD ["node", "server.cjs"]
