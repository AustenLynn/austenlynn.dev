# syntax=docker/dockerfile:1

# ---- build the static site ------------------------------------------------
FROM node:24-alpine AS build
WORKDIR /app
ENV ASTRO_TELEMETRY_DISABLED=1

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY astro.config.mjs tsconfig.json ./
COPY public ./public
COPY src ./src
# The post-build check for TODO(owner) placeholders.
COPY lib/todos.mjs ./lib/
COPY scripts/check-todos.mjs ./scripts/

# The public origin and the contact function address are baked into the pages.
ARG SITE_URL=https://austenlynn.dev
ARG PUBLIC_CONTACT_ENDPOINT=
# Only CI review builds set this; the deploy never does (see check-todos.mjs).
ARG ALLOW_TODO=
ENV SITE_URL=${SITE_URL} PUBLIC_CONTACT_ENDPOINT=${PUBLIC_CONTACT_ENDPOINT}
RUN ALLOW_TODO=${ALLOW_TODO} npm run build

# ---- serve it ---------------------------------------------------------------
# The unprivileged image runs Nginx as a non-root user on port 8080.
FROM nginxinc/nginx-unprivileged:stable-alpine

# Used by the Content-Security-Policy so the browser may post the form.
ARG PUBLIC_CONTACT_ENDPOINT=
ENV CONTACT_ORIGIN=${PUBLIC_CONTACT_ENDPOINT}

# Where Nginx forwards /api/vitals (empty: accepted and dropped). The local
# resolver setting lets Nginx look up the function's address at run time.
ARG VITALS_ENDPOINT=
ENV VITALS_ENDPOINT=${VITALS_ENDPOINT} NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1

USER root
RUN rm -f /etc/nginx/conf.d/default.conf
USER nginx

COPY docker/site.conf.template /etc/nginx/templates/site.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
