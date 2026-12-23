FROM mcr.microsoft.com/playwright:v1.57.0-noble
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=optional
COPY . .
ENV HOST=0.0.0.0
CMD ["npm","start"]
