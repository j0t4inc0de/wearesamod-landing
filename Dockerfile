# Stage 1: Build application
FROM node:20-alpine AS build-stage
ARG VITE_N8N_WEBHOOK_URL
ENV VITE_N8N_WEBHOOK_URL=$VITE_N8N_WEBHOOK_URL
ARG VITE_PAGO_FACIL_API_URL
ARG VITE_PAGO_FACIL_CHECKOUT_ENABLED=false
ENV VITE_PAGO_FACIL_API_URL=$VITE_PAGO_FACIL_API_URL
ENV VITE_PAGO_FACIL_CHECKOUT_ENABLED=$VITE_PAGO_FACIL_CHECKOUT_ENABLED
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Stage 2: Serve application using Nginx
FROM nginx:stable-alpine AS production-stage
ENV PAGO_FACIL_UPSTREAM=""
ENV NGINX_ENVSUBST_FILTER="^PAGO_FACIL_UPSTREAM$"
COPY --from=build-stage /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/templates/default.conf.template
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
