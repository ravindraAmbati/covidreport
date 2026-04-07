# COVID-19 Report Application

A full-stack healthcare data management system for recording, managing, and reporting COVID-19 test data across states and districts.

## Project Structure

```
/
├── backend/    # Node.js + Express + Prisma + SQLite
└── frontend/   # React 18 + Vite + MUI + Redux Toolkit
```

## Setup

### Prerequisites

- Node.js 18+
- npm 9+

### Backend

```bash
cd backend
npm install
cp .env.example .env   # edit values as needed
npm run generate       # generate Prisma client
npm run migrate        # run database migrations
npm run seed           # seed states and districts
npm run dev            # start dev server on port 3001
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env   # edit values as needed
npm run dev            # start Vite dev server on port 5173
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

## Environment Variables

### Backend (`backend/.env`)

| Variable          | Description                        | Default                    |
|-------------------|------------------------------------|----------------------------|
| `DATABASE_URL`    | Prisma database connection string  | `file:./sqlite.db`         |
| `PORT`            | Express server port                | `3001`                     |
| `LOG_LEVEL`       | Winston log level                  | `info`                     |
| `FRONTEND_ORIGIN` | Allowed CORS origin                | `http://localhost:5173`    |

### Frontend (`frontend/.env`)

| Variable             | Description              | Default                        |
|----------------------|--------------------------|--------------------------------|
| `VITE_API_BASE_URL`  | Backend API base URL     | `http://localhost:3001/api`    |
