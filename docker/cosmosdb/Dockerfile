FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400

WORKDIR /opt/cosmosdb

RUN npm install -g @zeit/cosmosdb-server ts-node

CMD ["sh", "-c", "cosmosdb-server -p 3000"]
