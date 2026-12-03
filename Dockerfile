# ── Étape 1 : build de l'application ──
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .

# Valeurs figées dans le build (Vite). En production, front et API sur le même domaine :
#   VITE_API_URL=/api  (appels API et fichiers relayés par nginx, voir nginx/default.conf.template)
ARG VITE_API_URL=/api
ARG VITE_API_URL_PORTAIL
ARG VITE_API_PROXY_URL
ARG VITE_SOCKET_URL
ENV VITE_API_URL=$VITE_API_URL \
    VITE_API_URL_PORTAIL=$VITE_API_URL_PORTAIL \
    VITE_API_PROXY_URL=$VITE_API_PROXY_URL \
    VITE_SOCKET_URL=$VITE_SOCKET_URL

RUN npm run build

# ── Étape 2 : serveur nginx ──
FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
# Modèle : BACKEND_URL y est remplacé au démarrage du conteneur (mécanisme « templates » de l'image nginx)
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
RUN rm -f /etc/nginx/conf.d/default.conf && chmod -R a+rX /usr/share/nginx/html
ENV BACKEND_URL=http://backend:6060
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
