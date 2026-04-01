# Boutique Manager — Backend Plan

## Architecture
- **Serveur:** Node.js + Express
- **Base de données:** SQLite (simple, pas besoin de serveur DB)
- **Auth:** JWT (JSON Web Tokens)
- **API:** REST

## Endpoints

### Auth
- POST /api/auth/login
- POST /api/auth/register

### Produits
- GET /api/products
- POST /api/products
- PUT /api/products/:id
- DELETE /api/products/:id

### Ventes
- GET /api/sales
- POST /api/sales
- GET /api/sales/stats

### Stock
- GET /api/stock/movements
- POST /api/stock/movements
- GET /api/stock/low

### Boutiques
- GET /api/shops
- POST /api/shops
- PUT /api/shops/:id

### Utilisateurs
- GET /api/users
- POST /api/users
- PUT /api/users/:id

## Sync
- Le frontend envoie les données au backend via API
- Le backend stocke tout dans SQLite
- Multi-device = même base de données
