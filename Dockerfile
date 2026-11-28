FROM node:22-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .

RUN mkdir -p /data
ENV NODE_ENV=production
ENV PORT=3000
ENV DB_PATH=/data/database.sqlite
EXPOSE 3000

# Container settings are injected at runtime; no .env file is copied into the image.
CMD ["node", "server.js"]
