# Design Document — COVID-19 Report Mobile Application

## Overview

The COVID-19 Report Mobile Application is a React Native (Expo) client for Android and iOS that connects to the existing COVID-19 Report Application backend API. It provides two core modules scoped for field use: **Data Entry** (submitting and editing daily district-level COVID-19 test counts) and **View Data** (browsing, searching, filtering, editing, and deleting records).

The mobile app is a thin client — all business logic, persistence, and report generation remain in the existing Node.js/Express backend. The app shares the same REST API as the web frontend and reuses the `computeCovidTotals` pure function for real-time field computation.

**Tech stack:**
- React Native with Expo SDK 51+ (managed workflow)
- Expo Router v3 (file-based navigation)
- React Native Paper v5 (Material Design UI)
- Redux Toolkit (state management)
- Axios (HTTP client)
- AsyncStorage (session/cache persistence)
- `@react-native-community/datetimepicker` (date selection)

**Out-of-scope:** Reports generation, Analytics dashboard, Batch operations.

---

## Architecture

The app follows a unidirectional data flow: UI components dispatch Redux actions → thunks call Axios service layer → responses update Redux slices → components re-render from store state.

```mermaid
graph TD
    subgraph MobileApp ["Mobile App (React Native / Expo)"]
        Router[Expo Router v3\nfile-based navigation]
        Tabs[Bottom Tab Navigator\n(tabs)/_layout.tsx]
        DataEntry["Data Entry Screen\n(tabs)/index.tsx"]
        ViewData["View Data Screen\n(tabs)/view.tsx"]

        subgraph Components ["Components"]
            StateDistrictPicker
            CovidDataForm
            ComputedFields
            RecordListItem
            OfflineBanner
        end

        subgraph Store ["Redux Store"]
            masterSlice["masterSlice\nstates, districts"]
            dataSlice["dataSlice\nrecords, pagination, filters"]
            uiSlice["uiSlice\nloading, errors, offline"]
        end

        subgraph Services ["Service Layer"]
            apiClient["apiClient.ts\nAxios instance + interceptors"]
            masterService["masterService.ts"]
            dataService["dataService.ts"]
        end

        subgraph Utils ["Utils"]
            computeCovidTotals["computeCovidTotals.ts\npure function"]
            validation["validation.ts"]
        end
    end

    subgraph Backend ["Backend (existing)"]
        API["Node.js / Express\nREST API"]
    end

    subgraph Persistence ["Device Persistence"]
        AsyncStorage["AsyncStorage\nstates cache"]
    end

    Router --> Tabs
    Tabs --> DataEntry
    Tabs --> ViewData
    DataEntry --> Components
    ViewData --> Components
    Components --> Store
    Store --> Services
    Services --> apiClient
    apiClient -->|EXPO_PUBLIC_API_URL| API
    masterSlice <-->|persist/load| AsyncStorage
    DataEntry --> Utils
    Components --> Utils
```

### Key Architectural Decisions

1. **Expo Router tabs**: `(tabs)/index.tsx` = Data Entry, `(tabs)/view.tsx` = View Data. The root `_layout.tsx` wraps the entire app in the Redux `Provider` and React Native Paper `PaperProvider`.
2. **Offline detection**: The Axios response interceptor distinguishes network errors (`error.request` exists but `error.response` is undefined) from API errors (`error.response` exists). Only network errors set the `offline` flag in `uiSlice`.
3. **AsyncStorage persistence**: Only the States list is persisted to AsyncStorage. Districts are always fetched fresh on state selection. On app launch, the cached states are loaded immediately, then a background refresh runs silently.
4. **Shared pure function**: `computeCovidTotals.ts` is a TypeScript port of the backend `computeCovidTotals.js` — identical logic, used for real-time field computation in the form.
5. **Validation**: `validation.ts` implements the same rules as the backend Joi schemas, enabling client-side pre-validation before any network round trip.

---

## Components and Interfaces

### Screen Components

#### `(tabs)/index.tsx` — Data Entry Screen

Renders `CovidDataForm` in either create or edit mode. Edit mode is triggered by a navigation param `editId` passed from the View Data screen.

```typescript
// Navigation params
type DataEntryParams = {
  editId?: number; // present when editing an existing record
};
```

#### `(tabs)/view.tsx` — View Data Screen

Renders a `SectionList` grouped by `entryDate`. Provides search input, date range pickers, pull-to-refresh, and infinite scroll.

### Shared Components

#### `StateDistrictPicker.tsx`

```typescript
interface StateDistrictPickerProps {
  selectedStateId: number | null;
  selectedDistrictId: number | null;
  onStateChange: (stateId: number | null) => void;
  onDistrictChange: (districtId: number | null) => void;
  disabled?: boolean;
  error?: { state?: string; district?: string };
}
```

Renders two `react-native-paper` `Menu`/`TextInput` dropdowns. District dropdown is disabled when `selectedStateId` is null. Dispatches `fetchStates` (if not cached) and `fetchDistricts(stateId)` on state selection.

#### `CovidDataForm.tsx`

```typescript
interface CovidDataFormProps {
  initialValues?: Partial<CovidDataFormValues>;
  editId?: number;
  onSuccess: () => void;
}

interface CovidDataFormValues {
  stateId: number | null;
  districtId: number | null;
  entryDate: string;           // ISO date string "YYYY-MM-DD"
  govtRtpcrSample: string;     // string for TextInput, parsed on submit
  privateRtpcrSample: string;
  ratSample: string;
  govtRtpcrPositive: string;
  privateRtpcrPositive: string;
  ratPositive: string;
}
```

Manages local form state. On every numeric field change, calls `computeCovidTotals` and passes results to `ComputedFields`. On submit, runs `validation.ts` rules; if valid, dispatches `createRecord` or `updateRecord` thunk.

#### `ComputedFields.tsx`

```typescript
interface ComputedFieldsProps {
  totalSample: number;
  totalPositive: number;
  positivityRate: number;
}
```

Read-only display of the three computed values. Renders as three `react-native-paper` `TextInput` components with `editable={false}`.

#### `RecordListItem.tsx`

```typescript
interface RecordListItemProps {
  record: CovidDataRecord;
  onEdit: (record: CovidDataRecord) => void;
  onDelete: (id: number) => void;
}
```

Renders a `react-native-paper` `Card` showing district name, state name, total samples, total positives, and positivity rate. Provides edit (pencil icon) and delete (trash icon) action buttons.

#### `OfflineBanner.tsx`

```typescript
interface OfflineBannerProps {
  visible: boolean;
}
```

Renders a persistent red banner at the top of the screen when `visible` is true. Message: "Backend unreachable. Check your network connection."

---

## Redux Slice Shapes

### `masterSlice`

```typescript
interface MasterState {
  states: StateItem[];
  statesLoaded: boolean;          // true after first successful fetch
  statesLoadedAt: string | null;  // ISO timestamp of last fetch
  districts: Record<number, DistrictItem[]>; // keyed by stateId
  loadingStates: boolean;
  loadingDistricts: boolean;
  statesError: string | null;
  districtsError: string | null;
}

interface StateItem {
  id: number;
  code: string;
  name: string;
}

interface DistrictItem {
  id: number;
  stateId: number;
  code: string;
  name: string;
}
```

**Thunks:**
- `fetchStates()` — checks `statesLoaded`; if true, skips fetch. Persists result to AsyncStorage.
- `fetchDistricts(stateId: number)` — always fetches fresh.
- `loadStatesFromCache()` — reads AsyncStorage on app launch, populates `states` without setting `statesLoaded` (background refresh still runs).

### `dataSlice`

```typescript
interface DataState {
  records: CovidDataRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  hasNextPage: boolean;
  filters: DataFilters;
  loadingList: boolean;
  loadingSubmit: boolean;
  loadingDelete: boolean;
  listError: string | null;
  submitError: string | null;
}

interface DataFilters {
  search: string;
  startDate: string | null;
  endDate: string | null;
}
```

**Thunks:**
- `fetchRecords(params)` — replaces `records` (page 1) or appends (page > 1).
- `fetchNextPage()` — increments page, appends results.
- `createRecord(dto)` — POST, on success resets form signal.
- `updateRecord({ id, dto })` — PUT, on success triggers list refresh.
- `deleteRecord(id)` — DELETE, on success removes record from `records` array optimistically.

**Reducers:**
- `setFilters(filters)` — resets `page` to 1, clears `records`.
- `clearFilters()` — resets `filters` to defaults, resets `page` to 1, clears `records`.
- `appendRecords(records)` — used by infinite scroll.

### `uiSlice`

```typescript
interface UIState {
  offline: boolean;
  toast: {
    visible: boolean;
    message: string;
    type: 'success' | 'error' | 'info';
  };
  deleteConfirmId: number | null;  // id of record pending delete confirmation
}
```

**Reducers:**
- `setOffline(offline: boolean)`
- `showToast({ message, type })`
- `hideToast()`
- `setDeleteConfirmId(id: number | null)`

---

## API Service Function Signatures

### `apiClient.ts`

```typescript
import axios, { AxiosInstance } from 'axios';

// Axios instance with baseURL from EXPO_PUBLIC_API_URL
const apiClient: AxiosInstance;

// Response interceptor:
// - Success: returns response.data
// - Network error (no response): dispatches setOffline(true), rejects with Error
// - API error (has response): dispatches setOffline(false), rejects with Error(response.data.message)
```

### `masterService.ts`

```typescript
export function getStates(): Promise<StateItem[]>;
export function getDistricts(stateId: number): Promise<DistrictItem[]>;
```

### `dataService.ts`

```typescript
export function listRecords(params: ListCovidDataParams): Promise<PaginatedResponse<CovidDataRecord>>;
export function getRecord(id: number): Promise<CovidDataRecord>;
export function createRecord(dto: CreateCovidDataDto): Promise<CovidDataRecord>;
export function updateRecord(id: number, dto: CreateCovidDataDto): Promise<CovidDataRecord>;
export function deleteRecord(id: number): Promise<void>;
```

### Supporting Types

```typescript
interface ListCovidDataParams {
  page?: number;
  pageSize?: number;
  search?: string;
  startDate?: string;
  endDate?: string;
  stateId?: number;
  districtId?: number;
}

interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

interface CreateCovidDataDto {
  districtId: number;
  entryDate: string;
  govtRtpcrSample: number;
  privateRtpcrSample: number;
  ratSample: number;
  govtRtpcrPositive: number;
  privateRtpcrPositive: number;
  ratPositive: number;
}
```

---

## Data Models

### TypeScript Interfaces

```typescript
interface CovidDataRecord {
  id: number;
  districtId: number;
  districtName: string;
  stateId: number;
  stateName: string;
  entryDate: string;              // "YYYY-MM-DD"
  govtRtpcrSample: number;
  privateRtpcrSample: number;
  ratSample: number;
  totalSample: number;            // computed by backend
  govtRtpcrPositive: number;
  privateRtpcrPositive: number;
  ratPositive: number;
  totalPositive: number;          // computed by backend
  positivityRate: string;         // "XX.XX" — string from backend
  createdAt: string;
  updatedAt: string;
}

interface ComputedTotals {
  totalSample: number;
  totalPositive: number;
  positivityRate: number;
}

// Section structure for SectionList on View Data screen
interface RecordSection {
  title: string;                  // formatted date, e.g. "05 Apr 2026"
  data: CovidDataRecord[];
}
```

### `computeCovidTotals.ts` (TypeScript port)

```typescript
interface CovidTotalsInput {
  govtRtpcrSample: number;
  privateRtpcrSample: number;
  ratSample: number;
  govtRtpcrPositive: number;
  privateRtpcrPositive: number;
  ratPositive: number;
}

export function computeCovidTotals(dto: CovidTotalsInput): ComputedTotals {
  const totalSample =
    (dto.govtRtpcrSample || 0) +
    (dto.privateRtpcrSample || 0) +
    (dto.ratSample || 0);

  const totalPositive =
    (dto.govtRtpcrPositive || 0) +
    (dto.privateRtpcrPositive || 0) +
    (dto.ratPositive || 0);

  const positivityRate =
    totalSample > 0
      ? Math.round((totalPositive / totalSample) * 100 * 100) / 100
      : 0.0;

  return { totalSample, totalPositive, positivityRate };
}
```

### `validation.ts` — Validation Rules

```typescript
interface ValidationError {
  field: string;
  message: string;
}

interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export function validateCovidDataForm(values: CovidDataFormValues): ValidationResult;
```

Rules (mirrors backend Joi schemas):
- `stateId`, `districtId`, `entryDate` — required
- All six numeric fields — required, non-negative integer
- `govtRtpcrPositive <= govtRtpcrSample` — "Positive count cannot exceed sample count for Govt RTPCR"
- `privateRtpcrPositive <= privateRtpcrSample` — "Positive count cannot exceed sample count for Private RTPCR"
- `ratPositive <= ratSample` — "Positive count cannot exceed sample count for RAT"
- `entryDate <= today` — "Entry date cannot be a future date"

### Theme Constants (`constants/theme.ts`)

```typescript
export const colors = {
  primary: '#10b981',    // Emerald Green — active tabs, primary buttons
  error: '#ef4444',      // Red — delete actions, error states
  secondary: '#3b82f6',  // Blue — secondary actions
  surface: '#ffffff',
  background: '#f9fafb',
  onSurface: '#111827',
  onSurfaceVariant: '#6b7280',
};
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: computeCovidTotals — totalSample is always the sum of sample components

*For any* three non-negative integers `govtRtpcrSample`, `privateRtpcrSample`, and `ratSample`, `computeCovidTotals` SHALL return `totalSample` equal to their arithmetic sum.

**Validates: Requirements 5.1**

---

### Property 2: computeCovidTotals — totalPositive is always the sum of positive components

*For any* three non-negative integers `govtRtpcrPositive`, `privateRtpcrPositive`, and `ratPositive`, `computeCovidTotals` SHALL return `totalPositive` equal to their arithmetic sum.

**Validates: Requirements 5.2**

---

### Property 3: computeCovidTotals — positivity rate formula correctness

*For any* six non-negative integers where `totalSample > 0`, `computeCovidTotals` SHALL return `positivityRate` equal to `Math.round((totalPositive / totalSample) * 10000) / 100`. When `totalSample = 0`, `positivityRate` SHALL be `0.0` regardless of positive field values.

**Validates: Requirements 5.3, 5.4**

---

### Property 4: Positive count validation rejects any positive > sample pair

*For any* (sample, positive) integer pair where `positive > sample >= 0`, the `validateCovidDataForm` function SHALL include the field-specific error message in its result and SHALL set `valid` to `false`.

**Validates: Requirements 6.3, 6.4, 6.5**

---

### Property 5: Future date validation always rejects dates after today

*For any* date string that represents a calendar date strictly after the current date, `validateCovidDataForm` SHALL include the error "Entry date cannot be a future date" and SHALL set `valid` to `false`.

**Validates: Requirements 6.6**

---

### Property 6: Validator returns all applicable errors simultaneously

*For any* form state with multiple validation violations, `validateCovidDataForm` SHALL return all applicable error messages in a single result — no error is suppressed because another error is present.

**Validates: Requirements 6.7**

---

### Property 7: Validation rules are identical in create and edit mode

*For any* invalid form state, the `validateCovidDataForm` function SHALL return the same set of errors regardless of whether the form is in create mode or edit mode (i.e., the presence of an `editId` does not alter validation logic).

**Validates: Requirements 9.5**

---

### Property 8: Record grouping produces exactly one section per unique date

*For any* array of `CovidDataRecord` objects, the grouping function used by the View Data screen SHALL produce a `RecordSection[]` where each unique `entryDate` value appears as exactly one section title, and every record appears in the section matching its `entryDate`.

**Validates: Requirements 7.2**

---

### Property 9: RecordListItem renders all required fields for any record

*For any* `CovidDataRecord`, rendering `RecordListItem` SHALL produce output that contains the district name, state name, total samples, total positives, and positivity rate values from that record.

**Validates: Requirements 7.3**

---

### Property 10: Filter changes always reset pagination to page 1

*For any* current page number and any new filter value (search term or date range), applying the filter via `setFilters` SHALL result in `dataSlice.page` being set to `1`.

**Validates: Requirements 8.3**

---

### Property 11: Combined filters are all included in the API request params

*For any* combination of non-empty search term and non-null date range values, the query parameters constructed by `dataService.listRecords` SHALL include all active filter fields simultaneously.

**Validates: Requirements 8.4**

---

### Property 12: Successful deletion removes the record from the local list

*For any* `CovidDataRecord` present in `dataSlice.records`, after a successful `deleteRecord(id)` thunk completes, no record with that `id` SHALL remain in `dataSlice.records`.

**Validates: Requirements 10.4**

---

### Property 13: Network errors set offline flag; API errors do not

*For any* API request that fails with a network error (Axios error where `error.response` is undefined), the `uiSlice.offline` flag SHALL be set to `true`. *For any* API request that fails with an HTTP error response (4xx or 5xx), the `uiSlice.offline` flag SHALL remain `false`.

**Validates: Requirements 11.1, 11.5**

---

### Property 14: States list is persisted to AsyncStorage after every successful fetch

*For any* array of `StateItem` objects returned by `GET /api/master/states`, after the `fetchStates` thunk completes successfully, AsyncStorage SHALL contain that same array under the designated cache key.

**Validates: Requirements 13.2**

---

## Error Handling

### Error Classification

The Axios response interceptor in `apiClient.ts` classifies errors into two categories:

| Error type | Detection | Action |
|---|---|---|
| Network error | `error.response === undefined && error.request !== undefined` | Dispatch `setOffline(true)`, reject with generic message |
| API error | `error.response !== undefined` | Dispatch `setOffline(false)`, reject with `error.response.data.message` |

### Per-Screen Error Handling

**Data Entry Screen:**
- HTTP 201 → show success toast, reset form
- HTTP 409 → show inline message "A record for this district and date already exists", do not reset form
- HTTP 404 (edit mode) → show toast "Record not found. It may have been deleted.", navigate back to View Data
- Any other API error → show error toast with API message
- Network error → Offline_Banner shown, submit button disabled

**View Data Screen:**
- List fetch failure → show inline error with "Retry" button
- Delete HTTP 200 → remove record from list optimistically
- Delete HTTP 404 → show toast "Record not found. It may have already been deleted.", remove from local list
- Delete other error → show error toast, keep record in list

**Master Data (States/Districts):**
- Fetch failure → show inline error with "Retry" button beneath the affected dropdown

### Toast / Snackbar Strategy

All non-inline feedback uses `uiSlice.toast`. The root `_layout.tsx` renders a single `react-native-paper` `Snackbar` connected to `uiSlice.toast`, ensuring consistent positioning and auto-dismiss behaviour across all screens.

### Offline Banner Strategy

`OfflineBanner` is rendered in the root `_layout.tsx` above the tab navigator, so it appears on all screens. It reads `uiSlice.offline` from the store. The submit button in `CovidDataForm` reads the same flag to disable itself.

---

## Testing Strategy

### Overview

The testing strategy uses a dual approach: **property-based tests** for universal correctness properties and **example-based unit/integration tests** for specific scenarios, edge cases, and UI behaviour.

### Property-Based Testing

**Library:** [fast-check](https://github.com/dubzzz/fast-check) (TypeScript/JavaScript)

**Configuration:** Minimum 100 iterations per property test (`numRuns: 100`).

**Tag format:**
```
// Feature: covid-report-mobile, Property N: <property_text>
```

**Properties to implement as PBT tests:**

| Property | Test file | fast-check arbitraries |
|---|---|---|
| P1: totalSample = sum of samples | `computeCovidTotals.property.test.ts` | `fc.nat()` × 3 |
| P2: totalPositive = sum of positives | `computeCovidTotals.property.test.ts` | `fc.nat()` × 3 |
| P3: positivityRate formula | `computeCovidTotals.property.test.ts` | `fc.nat()` × 6 |
| P4: positive > sample rejected | `validation.property.test.ts` | `fc.nat()` pairs where positive > sample |
| P5: future dates rejected | `validation.property.test.ts` | `fc.date({ min: tomorrow })` |
| P6: all errors returned simultaneously | `validation.property.test.ts` | `fc.record(...)` with multiple violations |
| P7: validation identical in create/edit | `validation.property.test.ts` | `fc.record(...)` for invalid form states |
| P8: grouping produces one section per date | `groupRecords.property.test.ts` | `fc.array(fc.record(...))` for CovidDataRecord |
| P9: RecordListItem renders all fields | `RecordListItem.property.test.ts` | `fc.record(...)` for CovidDataRecord |
| P10: filter change resets to page 1 | `dataSlice.property.test.ts` | `fc.integer({ min: 2 })` for page, `fc.string()` for filter |
| P11: combined filters in request params | `dataService.property.test.ts` | `fc.string()` + `fc.date()` pairs |
| P12: deletion removes record from list | `dataSlice.property.test.ts` | `fc.array(fc.record(...))` for records |
| P13: network error sets offline flag | `apiClient.property.test.ts` | `fc.string()` for endpoint paths |
| P14: states persisted to AsyncStorage | `masterSlice.property.test.ts` | `fc.array(fc.record(...))` for StateItem |

### Example-Based Unit Tests

Focus on:
- Tab navigator renders both tabs with correct labels
- District dropdown is disabled when no state is selected
- Date picker defaults to today and rejects future dates
- HTTP 409 shows duplicate record message without form reset
- HTTP 404 on edit shows "Record not found" and navigates back
- Delete confirmation dialog appears with correct message text
- Offline banner is visible when `uiSlice.offline` is true
- Submit button is disabled when offline
- Background refresh runs even when states are loaded from AsyncStorage cache

### Integration Tests

- Full create flow: fill form → submit → verify API call payload → mock 201 → verify form reset
- Full edit flow: navigate with `editId` → verify pre-population → submit → mock 200 → verify navigation
- Full delete flow: tap delete → confirm → mock 200 → verify record removed from list
- Infinite scroll: scroll to end → verify page 2 fetch → verify records appended
- Filter + search: apply both → verify combined query params in API call

### Test File Structure

```
/mobile
  __tests__/
    unit/
      computeCovidTotals.property.test.ts
      validation.property.test.ts
      groupRecords.property.test.ts
      dataSlice.property.test.ts
      masterSlice.property.test.ts
      apiClient.property.test.ts
    components/
      RecordListItem.property.test.ts
      CovidDataForm.test.tsx
      StateDistrictPicker.test.tsx
      OfflineBanner.test.tsx
    integration/
      dataEntryFlow.test.tsx
      viewDataFlow.test.tsx
      deleteFlow.test.tsx
```

### Performance Smoke Tests

- Initial screen render < 3 seconds on mid-range device
- Submit loading indicator appears < 100ms after tap
- First page of records renders < 2 seconds
- Pagination append < 2 seconds on scroll trigger

These are manual tests on target devices, not automated property tests.
