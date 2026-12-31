# The official image, honkio/event-rsvps. To build your own:
#   docker build -t my-event-rsvps .
# What is built is the same for every processor, so it is built once, on the machine's own.
FROM --platform=$BUILDPLATFORM node:22.24.0-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN STANDALONE=1 npm run build
RUN node scripts/licenses.mjs > .next/standalone/THIRD_PARTY_LICENSES && cp LICENSE .next/standalone/
# Compiled code would run on one kind of processor only.
RUN test -z "$(find .next/standalone -name '*.node' -o -name '*.so*' | tee /dev/stderr)"

FROM node:22.24.0-alpine
# Fixes since the base image was made. And npm, which the app doesn't use, brings packages with flaws of their own.
RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
LABEL org.opencontainers.image.title="Headcount: event RSVPs by text" \
      org.opencontainers.image.description="Invite guests by text, see who is coming, and answer each of them. A free app for your own hosting, with HonkIO." \
      org.opencontainers.image.vendor="HonkIO" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.url="https://honkio.ca/flock/event-rsvps" \
      org.opencontainers.image.documentation="https://github.com/somecorp-dev/honkio-event-rsvps"
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
# Owned by root, so the app can't change its own code.
COPY --from=build /repo/.next/standalone ./
COPY --from=build /repo/.next/static ./.next/static
# Next.js puts pages it has made here.
RUN mkdir -p .next/cache && chown node .next/cache
USER node
EXPOSE 3000
CMD ["node", "server.js"]
