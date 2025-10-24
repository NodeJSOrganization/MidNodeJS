FROM node:22

WORKDIR /app

COPY package*.json ./

RUN npm ci || npm install

COPY . .

ENV NODE_ENV=production

EXPOSE 4002

CMD ["npm", "run", "dev"]
