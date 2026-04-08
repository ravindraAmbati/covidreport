# COVID-19 Report Application

A full-stack healthcare data management system for recording, managing, and reporting COVID-19 test data across states and districts.

## Project Structure

```
/
├── backend/    # Node.js + Express + Prisma + SQLite (dev) / PostgreSQL (prod)
└── frontend/   # React 18 + Vite + MUI + Redux Toolkit
```

---

## Setup — Local Development (SQLite)

### Prerequisites
- Node.js 18+
- npm 9+

### Backend

```bash
cd backend
npm install
cp .env.example .env        # uses SQLite by default
npm run generate            # generate Prisma client
npm run migrate             # create SQLite database + apply migrations
npm run seed                # seed Telangana states and districts
npm run dev                 # start dev server on port 3001
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev                 # start Vite dev server on port 5173
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

---

## Setup — Production (PostgreSQL)

### Prerequisites
- PostgreSQL 14+ running (AWS RDS, local, or any host)
- Node.js 18+

### Steps

**1. Create the PostgreSQL database:**
```sql
CREATE DATABASE covidreport;
```

**2. Configure environment:**
```bash
cd backend
cp .env.example .env
```

Edit `backend/.env`:
```env
DATABASE_PROVIDER=postgresql
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/covidreport?schema=public"
PORT=3001
LOG_LEVEL=info
FRONTEND_ORIGIN=https://your-domain.com
```

**3. Switch to PostgreSQL schema and migrate:**
```bash
# Copy the PostgreSQL schema as the active schema
cp src/prisma/schema.postgresql.prisma src/prisma/schema.prisma

# Generate Prisma client for PostgreSQL
npm run generate

# Apply migrations to PostgreSQL
npm run migrate

# Seed reference data
npm run seed
```

**4. Start the server:**
```bash
npm start
```

The server automatically runs `prisma migrate deploy` on startup — schema is created if it doesn't exist, migrations are skipped if already applied.

---

## Database Schemas

| File | Provider | Use |
|---|---|---|
| `src/prisma/schema.prisma` | sqlite | Local development (default) |
| `src/prisma/schema.postgresql.prisma` | postgresql | Production / AWS RDS |

To switch between them, copy the appropriate file to `src/prisma/schema.prisma` and run `npm run generate`.

---

## Useful Commands

### Backend

| Command | Description |
|---|---|
| `npm run dev` | Start development server with hot reload |
| `npm start` | Start production server |
| `npm run migrate` | Apply pending database migrations |
| `npm run generate` | Regenerate Prisma client after schema changes |
| `npm run seed` | Seed reference data (states + districts) |
| `npm run wipe` | Wipe CovidData, Reports, BatchJobs (interactive confirmation) |
| `npm run wipe:confirm` | Wipe CovidData, Reports, BatchJobs (no prompt — for scripts) |
| `npm test` | Run test suite |

### What `wipe` / `wipe:confirm` clears
- CovidData (all imported/entered records)
- Reports (generated report metadata)
- BatchJobs (job history)
- AuditLog (change history)

### What `wipe` preserves
- States & Districts (reference data)
- BatchSchedule (scheduler configurations)

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description | SQLite default | PostgreSQL |
|---|---|---|---|
| `DATABASE_PROVIDER` | Database engine | `sqlite` | `postgresql` |
| `DATABASE_URL` | Connection string | `file:./src/prisma/sqlite.db` | `postgresql://...` |
| `PORT` | Express server port | `3001` | `3001` |
| `LOG_LEVEL` | Winston log level | `info` | `info` |
| `FRONTEND_ORIGIN` | Allowed CORS origin | `http://localhost:5173` | `https://your-domain.com` |

### Frontend (`frontend/.env`)

| Variable | Description | Default |
|---|---|---|
| `VITE_API_BASE_URL` | Backend API base URL | `http://localhost:3001/api` |

---

## Data Import

Upload Excel files via the **Import** page in the web app:

1. **Samples tab** — upload the samples Excel (Govt RTPCR, Pvt RTPCR, RAT per district per day)
2. **Positives tab** — upload the positive cases Excel (same format)

Supported sheet name formats: `Nov 2020`, `Nov-2020`, `November 2020`, `aug-24`, `Aug 2024`, etc.

Supported date header formats: `1st Aug 2024`, `30-Aug-24`, `1st December`, `1-Aug-24`

---

## Batch Reports

Automated report generation runs on a schedule:

| Job | Schedule | Data range |
|---|---|---|
| Daily | Every day at 06:00 | Yesterday |
| Weekly | Every Monday at 06:00 | Previous Mon–Sun |
| Monthly | Last working day at 06:05 | Previous calendar month |
| Yearly | Last working day of December at 06:05 | Previous calendar year |

Manage schedules via the **Batch** page in the web app.

---

## Migration to AWS (Phase 2)

The app is designed for zero-code migration to AWS:

1. Provision AWS RDS PostgreSQL
2. Update `DATABASE_PROVIDER=postgresql` and `DATABASE_URL` in `.env`
3. Copy `schema.postgresql.prisma` → `schema.prisma`
4. Run `npm run generate && npm run migrate && npm run seed`
5. Deploy backend to EC2 / ECS
6. Deploy frontend to S3 + CloudFront

No application code changes required.
