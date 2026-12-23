FROM node:24-slim AS builder
WORKDIR /etc/build
COPY . .
RUN npm ci --ignore-scripts && npm run build

FROM node:24-slim
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*
RUN groupadd -r myuser && useradd -r -g myuser myuser
WORKDIR /etc/opt/smtp2graph
COPY --from=builder /etc/build/dist ./
COPY ./start.sh /etc/opt/start.sh
# The queue and the logs exist in the image and belong to the user: a new named volume takes over their owner
RUN chmod 755 /etc/opt/start.sh && mkdir -p mailroot logs && chown -R myuser:myuser /etc/opt/smtp2graph
EXPOSE 587
USER myuser
CMD ["/etc/opt/start.sh"]
