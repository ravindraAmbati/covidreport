# Design Document — COVID-19 Report Application (Phase 1)

## Overview

The COVID-19 Report Application is a full-stack healthcare data management system built for offline-first operation. It enables data entry operators and public health officers to record daily COVID-19 test counts at the district level, manage those records, generate standardised reports, and view analytics dashboards.

**Phase 1 scope:** Standalone deployment (Electron or Node.js + browser) backed by SQLite. The architecture is designed so that migrating to AWS (RDS PostgreSQL, EC2, S3, Cognito) in Phase 2 requires only environment variable changes — no application code changes.

**Core modules:**
- Data Entry — capture daily test counts per district
- Data Management — paginated grid with search, filter, edit, delete, export
- Report Generator — daily / weekly / monthly PDF and Excel reports with zero-fill
- Analytics Dashboard — KPI cards, trend chart, pie chart, district comparison bar chart

---

## Architecture

The application follows a layered architecture with a clear separation between presentation, state management, API communication, backend routing, business logic, and persistence.

```mermaid
graph TD
    subgraph Frontend ["Frontend (React 18 + Vite)"]
        UI[Pages & Components\nMaterial-UI v5]
        Redux[Redux Toolkit\ndataSlice / reportSlice / uiSlice]
        AxiosLayer[Axios Service Layer\ninterceptors + error handling]
    end

    subgraph Backend ["Backend (Node.js 18 + Express 4)"]
        Routes[Express Routes\n/api/data /api/reports\n/api/export /api/master /api/analytics]
        Controllers[Controllers]
        Services[Business Logic Services\nDataService / ReportService\nExportService / DistrictService]
        Middleware[Middleware\nJoi validation / Winston logging\nCORS / error handler]
        PrismaORM[Prisma ORM]
    end

    subgraph Persistence ["Persistence"]
        SQLite[(SQLite 3\nPhase 1)]
        PostgreSQL[(PostgreSQL\nPhase 2 — AWS RDS)]
    end

    UI --> Redux
    Redux --> AxiosLayer
    AxiosLayer -->|HTTP REST| Routes
    Routes --> Middleware
    Middleware --> Controllers
    Controllers --> Services
    Services --> PrismaORM
    PrismaORM --> SQLite
    PrismaORM -.->|env var swap| PostgreSQL
```

### Deployment Modes

**Mode A — Electron (standalone Windows app):**  
Electron main process spawns the Express server as a child process. The SQLite file lives in the user's app data directory. The renderer loads `http://localhost:PORT`.

**Mode B — Node.js service + browser:**  
Express server runs as a system service. Any browser on the same machine (or LAN) connects to `http://HOST:PORT`.

Both modes share identical application code. The `DEPLOY_MODE` environment variable controls Electron-specific startup logic only.

---

## Components and Interfaces

### Frontend Components

#### Pages
| Page | Route | Description |
|------|-------|-------------|
| Dashboard | `/` | KPI summary + quick-access cards |
| DataEntryPage | `/data-entry` | Create / edit CovidData form |
| DataGridPage | `/data` | Paginated AG-Grid with filters and export |
| ReportsPage | `/reports` | Report generation form + history list |
| AnalyticsPage | `/analytics` | Charts and KPI cards |

#### Shared Components
- `SidebarNav` — 280px fixed on ≥1024px, hamburger drawer on <1024px
- `HeaderBar` — page title, breadcrumb, user context
- `StateDistrictSelector` — cascading State → District dropdowns (District disabled until State selected)
- `CovidDataForm` — controlled form with real-time computed field display
- `DataGrid` — AG-Grid Community wrapper with server-side pagination, sort, filter
- `ExportToolbar` — Excel / PDF export buttons
- `ReportForm` — report type selector, date pickers, format selector
- `KpiCard` — single metric display card
- `TrendChart` — Recharts LineChart (7-day)
- `PieChart` — Recharts PieChart (sample distribution)
- `BarChart` — Recharts BarChart (district comparison)

#### Redux Slices
```
store/
  dataSlice.ts      — CovidData CRUD state, pagination, filters
  reportSlice.ts    — report generation state, report history
  uiSlice.ts        — sidebar open/close, loading flags, snackbar messages
```

#### Axios Service Layer
```
services/
  apiClient.ts      — Axios instance, base URL from env, request/response interceptors
  masterService.ts  — getStates(), getDistricts(stateId), getYears()
  dataService.ts    — createRecord(), getRecord(id), updateRecord(id), deleteRecord(id), listRecords(params)
  reportService.ts  — generateReport(params), listReports(), downloadReport(id)
  analyticsService.ts — getDashboard(stateId), getTrends(stateId), getDistrictCompare(stateId)
```

### Backend Components

#### Route → Controller → Service mapping
| Route prefix | Controller | Service |
|---|---|---|
| `/api/master` | MasterController | DistrictService |
| `/api/data` | DataController | DataService |
| `/api/reports` | ReportController | ReportService |
| `/api/export` | ExportController | ExportService |
| `/api/analytics` | AnalyticsController | AnalyticsService |

#### Middleware Stack (applied in order)
1. `cors` — configured for frontend origin
2. `express.json()` — body parsing
3. `requestLogger` — Winston HTTP request logging
4. Route handlers
5. `validationMiddleware(schema)` — Joi schema validation per route
6. `errorHandler` — centralised error → standard response shape

#### Business Logic Services

**DataService**
- `create(dto)` — compute totals, persist, trigger audit log async
- `findById(id)` — fetch with district + state join
- `update(id, dto)` — recompute totals, persist diff, trigger audit log async
- `delete(id)` — soft-check existence, delete, trigger audit log async
- `list(params)` — paginated query with optional filters

**ReportService**
- `generate(params)` — fetch all districts for state, left-join CovidData for period, apply zero-fill, aggregate weekly/monthly, delegate to ExportService
- `list(stateId?)` — retrieve Reports records
- `getFilePath(id)` — resolve file path for download

**ExportService**
- `toExcel(rows, headers, fileName)` — uses `xlsx` library
- `toPdf(rows, headers, fileName)` — uses `jsPDF` + `html2canvas`

**DistrictService**
- `getStates()` — ordered by name
- `getDistricts(stateId)` — ordered by name, 404 if state not found

**AuditLogger** (async utility, not a service class)
- `log(action, entity, entityId, changes, metadata)` — fire-and-forget write to AuditLog; on failure, writes to Winston error log only

---

## Data Models

### Prisma Schema

```prisma
model State {
  id         Int        @id @default(autoincrement())
  code       String     @unique @db.VarChar(2)
  name       String
  createdAt  DateTime   @default(now())
  districts  District[]
  reports    Report[]
}

model District {
  id         Int         @id @default(autoincrement())
  stateId    Int
  code       String
  name       String
  createdAt  DateTime    @default(now())
  state      State       @relation(fields: [stateId], references: [id])
  covidData  CovidData[]

  @@unique([stateId, code])
  @@index([stateId])
}

model CovidData {
  id                    Int      @id @default(autoincrement())
  districtId            Int
  entryDate             DateTime @db.Date
  govtRtpcrSample       Int
  privateRtpcrSample    Int
  ratSample             Int
  totalSample           Int      // computed: sum of three sample fields
  govtRtpcrPositive     Int
  privateRtpcrPositive  Int
  ratPositive           Int
  totalPositive         Int      // computed: sum of three positive fields
  positivityRate        Decimal  @db.Decimal(5, 2)  // computed: (totalPositive/totalSample)*100
  createdAt             DateTime @default(now())
  updatedAt             DateTime @updatedAt
  createdBy             String?
  district              District @relation(fields: [districtId], references: [id])

  @@unique([districtId, entryDate])
  @@index([entryDate])
  @@index([districtId])
}

model Report {
  id             Int      @id @default(autoincrement())
  stateId        Int
  reportType     String   // "daily" | "weekly" | "monthly"
  reportDate     DateTime @db.Date
  startDate      DateTime @db.Date
  endDate        DateTime @db.Date
  totalDistricts Int
  generatedAt    DateTime @default(now())
  generatedBy    String?
  fileName       String
  fileType       String   // "pdf" | "xlsx"
  filePath       String
  state          State    @relation(fields: [stateId], references: [id])

  @@index([stateId])
  @@index([reportDate])
}

model AuditLog {
  id        Int      @id @default(autoincrement())
  action    String   // "CREATE" | "UPDATE" | "DELETE"
  entity    String   // "CovidData"
  entityId  Int
  changes   Json
  metadata  Json
  createdAt DateTime @default(now())
  createdBy String?

  @@index([createdAt])
  @@index([entity])
}
```

### API Request / Response DTOs

**CreateCovidDataDto**
```typescript
{
  districtId: number;       // required, positive integer
  entryDate: string;        // required, ISO date, not future
  govtRtpcrSample: number;  // required, non-negative integer
  privateRtpcrSample: number;
  ratSample: number;
  govtRtpcrPositive: number; // required, <= govtRtpcrSample
  privateRtpcrPositive: number; // <= privateRtpcrSample
  ratPositive: number;       // <= ratSample
}
```

**CovidDataRecord** (response)
```typescript
{
  id: number;
  districtId: number;
  districtName: string;
  stateId: number;
  stateName: string;
  entryDate: string;
  govtRtpcrSample: number;
  privateRtpcrSample: number;
  ratSample: number;
  totalSample: number;        // computed
  govtRtpcrPositive: number;
  privateRtpcrPositive: number;
  ratPositive: number;
  totalPositive: number;      // computed
  positivityRate: string;     // "XX.XX"
  createdAt: string;
  updatedAt: string;
}
```

**ListCovidDataParams**
```typescript
{
  page?: number;        // default 1
  pageSize?: number;    // default 25
  stateId?: number;
  districtId?: number;
  startDate?: string;
  endDate?: string;
  search?: string;      // matches state/district name
  sortField?: string;
  sortOrder?: 'asc' | 'desc';
}
```

**GenerateReportDto**
```typescript
{
  stateId: number;
  reportType: 'daily' | 'weekly' | 'monthly';
  reportDate: string;   // anchor date; system derives startDate/endDate
  fileType: 'pdf' | 'xlsx';
  generatedBy?: string;
}
```

### Computed Field Formulas

```
totalSample     = govtRtpcrSample + privateRtpcrSample + ratSample
totalPositive   = govtRtpcrPositive + privateRtpcrPositive + ratPositive
positivityRate  = totalSample > 0
                    ? round((totalPositive / totalSample) * 100, 2)
                    : 0.00
```

These formulas are implemented in a shared `computeCovidTotals(dto)` pure function used by both the frontend (real-time display) and the backend DataService (before persistence).

### Zero-Fill and Aggregation Logic

**Zero-Fill (all report types):**
1. Fetch all Districts for the selected State.
2. Left-join CovidData for the reporting period.
3. For any District with no matching CovidData rows, substitute a synthetic row with all numeric fields set to 0 and `positivityRate` = 0.00.

**Weekly / Monthly aggregation (per District):**
1. SUM `govtRtpcrSample`, `privateRtpcrSample`, `ratSample`, `govtRtpcrPositive`, `privateRtpcrPositive`, `ratPositive` across all dates in the period.
2. Recompute `totalSample`, `totalPositive`, `positivityRate` from the aggregated sums using the formulas above.

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*


### Property 1: Computed totals are always the sum of their components

*For any* non-negative integer values of `govtRtpcrSample`, `privateRtpcrSample`, `ratSample`, `govtRtpcrPositive`, `privateRtpcrPositive`, and `ratPositive`, the `computeCovidTotals` function SHALL produce `totalSample = govtRtpcrSample + privateRtpcrSample + ratSample` and `totalPositive = govtRtpcrPositive + privateRtpcrPositive + ratPositive`.

**Validates: Requirements 3.1, 3.2**

---

### Property 2: Positivity rate formula correctness

*For any* valid CovidData inputs where `totalSample > 0`, `positivityRate` SHALL equal `round((totalPositive / totalSample) * 100, 2)`. When `totalSample = 0`, `positivityRate` SHALL be `0.00` regardless of other field values.

**Validates: Requirements 3.3, 3.4**

---

### Property 3: Computed fields are persisted and retrievable unchanged

*For any* valid CovidData record created via `POST /api/data/create`, fetching that record by id via `GET /api/data/:id` SHALL return `totalSample`, `totalPositive`, and `positivityRate` values that are identical to those computed at creation time.

**Validates: Requirements 3.5, 2.9**

---

### Property 4: Positive count cannot exceed sample count

*For any* submission where any positive count field exceeds its corresponding sample count field (govtRtpcrPositive > govtRtpcrSample, OR privateRtpcrPositive > privateRtpcrSample, OR ratPositive > ratSample), the Validator SHALL reject the submission with the appropriate field-specific error message.

**Validates: Requirements 2.4, 2.5, 2.6**

---

### Property 5: Future dates are always rejected

*For any* `entryDate` value that is strictly after the current calendar date, the Validator SHALL reject the submission with the message "Entry date cannot be a future date".

**Validates: Requirements 2.7**

---

### Property 6: Duplicate district-date records are rejected

*For any* (districtId, entryDate) pair for which a CovidData record already exists, a second create request with the same pair SHALL receive an HTTP 409 response.

**Validates: Requirements 2.8**

---

### Property 7: States and districts are always returned in alphabetical order

*For any* set of States in the database, `GET /api/master/states` SHALL return them sorted ascending by name. *For any* State with any set of Districts, `GET /api/master/districts/:stateId` SHALL return them sorted ascending by name.

**Validates: Requirements 1.1, 1.2**

---

### Property 8: Non-existent stateId always returns 404

*For any* integer id that does not correspond to an existing State record, `GET /api/master/districts/:stateId` SHALL return HTTP 404.

**Validates: Requirements 1.4**

---

### Property 9: Zero-fill ensures all districts appear in every report

*For any* State with N districts and any reporting period, the generated report SHALL contain exactly N rows — one per district — regardless of how many districts have CovidData for that period. Districts with no data SHALL have all numeric fields set to 0 and `positivityRate` = 0.00.

**Validates: Requirements 7.2, 7.3**

---

### Property 10: Weekly and monthly aggregation equals sum of daily values

*For any* set of daily CovidData records for a district within a reporting period, the aggregated `govtRtpcrSample`, `privateRtpcrSample`, `ratSample`, `govtRtpcrPositive`, `privateRtpcrPositive`, and `ratPositive` values in the weekly or monthly report SHALL equal the arithmetic sum of the corresponding daily values, and `totalSample`, `totalPositive`, `positivityRate` SHALL be recomputed from those aggregated sums.

**Validates: Requirements 7.4**

---

### Property 11: Audit log entry exists for every CRUD operation

*For any* successful CREATE, UPDATE, or DELETE operation on a CovidData record, the AuditLog table SHALL contain at least one entry with the matching `action`, `entity = "CovidData"`, and the correct `entityId`. The primary operation SHALL succeed regardless of whether the audit log write succeeds.

**Validates: Requirements 11.1, 11.2, 11.4, 2.10, 5.4, 5.6**

---

### Property 12: Filtered list results always satisfy the filter criteria

*For any* combination of `stateId`, `districtId`, `startDate`, `endDate`, and `search` parameters passed to `GET /api/data`, every record in the response SHALL satisfy all supplied filter conditions simultaneously.

**Validates: Requirements 4.4, 4.6, 4.7**

---

### Property 13: Edit round-trip preserves submitted values

*For any* valid update submitted via `PUT /api/data/:id`, fetching the record afterwards SHALL return field values that match the submitted update, with recomputed `totalSample`, `totalPositive`, and `positivityRate`.

**Validates: Requirements 5.2, 5.3**

---

### Property 14: Deleted records are no longer retrievable

*For any* CovidData record that has been successfully deleted via `DELETE /api/data/:id`, a subsequent `GET /api/data/:id` request for the same id SHALL return HTTP 404.

**Validates: Requirements 5.5, 5.7**

---

## Error Handling

### Standard Response Envelope

All API responses use a consistent shape:

```json
// Success
{ "success": true, "message": "...", "data": { ... } }

// Error
{ "success": false, "message": "...", "code": "ERROR_CODE", "errors": [{ "field": "...", "message": "..." }] }
```

### HTTP Status Code Conventions

| Scenario | Status |
|---|---|
| Successful create | 201 |
| Successful read / update / delete | 200 |
| Validation failure (Joi or business rule) | 400 |
| Resource not found | 404 |
| Duplicate unique constraint | 409 |
| Unexpected server error | 500 |

### Error Code Registry

| Code | Meaning |
|---|---|
| `VALIDATION_ERROR` | Joi schema or business rule violation |
| `NOT_FOUND` | Requested resource does not exist |
| `DUPLICATE_RECORD` | Unique constraint violation (district + date) |
| `INTERNAL_ERROR` | Unhandled server exception |

### Frontend Error Handling

- Axios response interceptor catches all non-2xx responses and dispatches to `uiSlice` for snackbar display.
- Form-level errors (field validation) are displayed inline beneath each field using Material-UI `FormHelperText`.
- Network errors (no response) show a persistent error banner with a retry option.

### Audit Log Failure Handling

Audit log writes are fire-and-forget. If the write fails:
1. The primary operation result is already committed and returned to the client.
2. Winston logs the failure at `error` level with the attempted audit payload.
3. No rollback or retry is performed in Phase 1.

### Report Generation Errors

- If a state has no districts, the report returns an empty table (not an error).
- If file system write fails during report generation, the API returns HTTP 500 and logs the error; no partial Report record is persisted.

---

## Testing Strategy

### Overview

The testing strategy uses a dual approach: **property-based tests** for universal correctness properties and **example-based unit/integration tests** for specific scenarios, edge cases, and UI behavior.

### Property-Based Testing

**Library:** [fast-check](https://github.com/dubzzz/fast-check) (TypeScript/JavaScript)

**Configuration:** Minimum 100 iterations per property test (`numRuns: 100`).

**Tag format:** Each property test is tagged with a comment:
```
// Feature: covid-report-application, Property N: <property_text>
```

**Properties to implement as PBT tests:**

| Property | Test file | fast-check arbitraries |
|---|---|---|
| P1: Computed totals | `computeCovidTotals.property.test.ts` | `fc.nat()` × 6 |
| P2: Positivity rate formula | `computeCovidTotals.property.test.ts` | `fc.nat()` × 6 |
| P3: Computed fields persisted | `dataService.property.test.ts` | `fc.record(...)` with valid CovidData shape |
| P4: Positive ≤ sample validation | `validator.property.test.ts` | `fc.nat()` pairs where positive > sample |
| P5: Future dates rejected | `validator.property.test.ts` | `fc.date({ min: tomorrow })` |
| P6: Duplicate district-date rejected | `dataService.property.test.ts` | `fc.record(...)` with same districtId + entryDate |
| P7: Alphabetical ordering | `masterService.property.test.ts` | `fc.array(fc.string())` for names |
| P8: Non-existent stateId → 404 | `masterService.property.test.ts` | `fc.integer({ min: 999999 })` |
| P9: Zero-fill completeness | `reportService.property.test.ts` | `fc.array(fc.record(...))` for districts |
| P10: Aggregation equals sum | `reportService.property.test.ts` | `fc.array(fc.record(...))` for daily records |
| P11: Audit log for every CRUD | `auditLogger.property.test.ts` | `fc.record(...)` for CRUD operations |
| P12: Filtered results satisfy filters | `dataService.property.test.ts` | `fc.record(...)` for filter params |
| P13: Edit round-trip | `dataService.property.test.ts` | `fc.record(...)` for update DTOs |
| P14: Deleted records → 404 | `dataService.property.test.ts` | `fc.integer({ min: 1 })` for record IDs |

### Example-Based Unit Tests

Focus on:
- Specific UI component rendering (form fields present, dropdown disabled state)
- Concrete error message text for each validation rule
- Edge cases: zero samples, single district state, maximum field values
- API endpoint existence and response shape

### Integration Tests

- `GET /api/master/states` and `GET /api/master/districts/:stateId` with seeded data
- Full CRUD cycle via HTTP against a test SQLite database
- Report generation end-to-end with known fixture data
- Export file generation (xlsx and pdf) with known fixture data

### Test File Structure

```
/backend
  src/
    __tests__/
      unit/
        computeCovidTotals.property.test.ts
        validator.property.test.ts
        auditLogger.property.test.ts
      integration/
        masterRoutes.test.ts
        dataRoutes.test.ts
        reportRoutes.test.ts
      services/
        dataService.property.test.ts
        reportService.property.test.ts
        masterService.property.test.ts

/frontend
  src/
    __tests__/
      components/
        CovidDataForm.test.tsx
        StateDistrictSelector.test.tsx
        DataGrid.test.tsx
      pages/
        DataEntryPage.test.tsx
        ReportsPage.test.tsx
```

### Performance Benchmarks (Smoke Tests)

- Report generation for 100 districts × 31 days: must complete < 5 seconds
- Data grid pagination (25 records): must respond < 500ms
- Page navigation: must render < 2 seconds

These are run as single-execution smoke tests in a controlled environment, not as property-based tests.
