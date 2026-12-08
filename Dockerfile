# One image for both services: the web app (default) and the flywheel keeper (`npm run keeper`).
FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts

COPY . .

# NEXT_PUBLIC_* values are baked into the browser bundle at build time.
ARG NEXT_PUBLIC_NETWORK=mainnet
ARG NEXT_PUBLIC_SITE_URL=https://shitcoinpad.fun
ARG NEXT_PUBLIC_PLATFORM_CONFIG
ARG NEXT_PUBLIC_RPC_URL
ARG NEXT_PUBLIC_QUOTE_MINT=
ENV NEXT_PUBLIC_NETWORK=$NEXT_PUBLIC_NETWORK \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_PLATFORM_CONFIG=$NEXT_PUBLIC_PLATFORM_CONFIG \
    NEXT_PUBLIC_RPC_URL=$NEXT_PUBLIC_RPC_URL \
    NEXT_PUBLIC_QUOTE_MINT=$NEXT_PUBLIC_QUOTE_MINT
RUN npm run build

ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
# Token list, burn history and uploaded images live here: mount a persistent volume.
VOLUME ["/app/data"]
EXPOSE 3000
CMD ["npm", "start"]
