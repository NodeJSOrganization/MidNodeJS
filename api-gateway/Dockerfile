FROM node:18

WORKDIR /app

COPY api-gateway/package*.json ./api-gateway/

WORKDIR /app/api-gateway
RUN npm ci || npm install

WORKDIR /app
COPY api-gateway ./api-gateway
COPY src ./src   

ENV NODE_ENV=development
EXPOSE 4000

WORKDIR /app/api-gateway
CMD ["npm", "run", "dev"]
