FROM node:22-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY server.cjs ./

ENV NODE_ENV=production
EXPOSE 5050

CMD ["npm", "start"]
