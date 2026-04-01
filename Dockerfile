FROM node:22-slim

# Installer PostgreSQL
RUN apt-get update && apt-get install -y postgresql postgresql-client && rm -rf /var/lib/apt/lists/*

# Dossier de travail
WORKDIR /app

# Copier le backend
COPY server/ ./server/
COPY dist/ ./dist/

# Installer les dépendances
RUN cd server && npm install --production

# Script de démarrage
RUN echo '#!/bin/bash\n\
service postgresql start\n\
su - postgres -c "psql -c \\"CREATE USER boutique WITH PASSWORD '\''boutique123'\'';\\" 2>/dev/null || true"\n\
su - postgres -c "psql -c \\"CREATE DATABASE boutique_manager OWNER boutique;\\" 2>/dev/null || true"\n\
cd /app/server && node server.js\n\
' > /app/start.sh && chmod +x /app/start.sh

EXPOSE 3002

CMD ["/app/start.sh"]
