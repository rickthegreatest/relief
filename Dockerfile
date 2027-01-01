FROM node:26-alpine
ENV NODE_ENV=production WELL_SPOTTED_DATA=/data
WORKDIR /app
COPY package.json LICENSE ./
# The only package, and only for "use": "anthropic"
RUN npm install --omit=dev --no-audit --no-fund --no-package-lock --no-save @anthropic-ai/sdk@^1.25.0 && npm cache clean --force && mkdir /data && chown node:node /data
COPY bin bin
COPY src src
COPY site site
USER node
VOLUME /data
EXPOSE 3600
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- "http://127.0.0.1:${WELL_SPOTTED_PORT:-3600}/health" || exit 1
ENTRYPOINT ["node", "bin/well-spotted.js"]
CMD ["serve"]
