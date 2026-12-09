FROM node:22-alpine
WORKDIR /srv
COPY server/ ./server/
COPY app/ ./app/
ENV PORT=8080 DATA_DIR=/data TZ=Europe/Berlin
VOLUME /data
USER node
EXPOSE 8080
CMD ["node", "server/server.js"]
