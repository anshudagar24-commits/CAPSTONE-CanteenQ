# CanteenQ

CanteenQ is a campus canteen pre-order app with live pickup tokens, a staff kitchen board, menu management, and sales reports.

## Local development

Requirements: Node.js, npm, and MongoDB.

Start MongoDB, then run the API in one terminal:

```sh
cd backend
npm install
npm run seed
npm run dev
```

Run the frontend in a second terminal:

```sh
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. The API listens on port 5001 by default. Local demo accounts are created by `npm run seed`:

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@canteenq.edu | Admin@123 |
| Staff | staff@canteenq.edu | Staff@123 |
| Student | student@canteenq.edu | Student@123 |

These credentials are for local development only. Never seed production with these default passwords.

## Production environment

The backend reads these values from its environment:

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Set to `production` on the hosting service. |
| `PORT` | Set by most app hosts automatically. |
| `MONGO_URI` | MongoDB Atlas connection URI. |
| `ACCESS_TOKEN_SECRET` | Random secret, at least 32 characters. |
| `REFRESH_TOKEN_SECRET` | A different random secret, at least 32 characters. |
| `ACCESS_TOKEN_EXPIRES_IN` | Defaults to `15m`. |
| `REFRESH_TOKEN_EXPIRES_IN` | Defaults to `7d`. |
| `CLIENT_URL` | Exact deployed frontend origin, including `https://`. |

The frontend needs `VITE_API_URL` set to the deployed backend origin, for example `https://canteenq-api.onrender.com`. Do not add `/api` to the end; the app adds that path itself. Rebuild/redeploy the frontend after changing this value.

To seed a new production database, set unique `SEED_ADMIN_PASSWORD`, `SEED_STAFF_PASSWORD`, and `SEED_STUDENT_PASSWORD` values (12 or more characters) for the seed command. The seed script does not print production passwords. Keep database credentials and token secrets in the hosting provider's secret environment settings; never commit `.env` files.

## Suggested deployment layout

- Frontend: Vercel, with the project root set to `frontend` and `VITE_API_URL` pointing to the API.
- API: Render Web Service, with the project root set to `backend`, build command `npm install`, start command `npm start`, and health check `/api/health`.
- Database: MongoDB Atlas. Create a database user and use its connection string as `MONGO_URI`. Configure Atlas network access for the API host.

Set `CLIENT_URL` on the API to the final Vercel production URL. Deploy the API first, then the frontend, then update `CLIENT_URL` if the Vercel URL was not known in advance. Socket.IO uses the same allowed origin list.

## Current scope

- Student registration and login, menu browsing, cart, pickup slots, order history, and live order status.
- Staff order board, slot counts, menu item CRUD, availability, and price controls.
- Staff/admin sales, item popularity, and pickup slot reports.
- Admin-managed account creation, role changes, and deactivation endpoints are available in the API.
