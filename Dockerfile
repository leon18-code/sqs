FROM node:22-alpine
WORKDIR /srv
COPY server/ ./server/
COPY app/ ./app/
ENV PORT=8080 DATA_DIR=/data TZ=Europe/Berlin
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 8080
CMD ["node", "server/server.js"]
