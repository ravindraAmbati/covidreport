# Implementation Plan: COVID-19 Report Mobile Application

## Overview

Implement a React Native (Expo) mobile client with two screens — Data Entry and View Data — connected to the existing backend REST API. The app uses Expo Router v3 for navigation, Redux Toolkit for state management, React Native Paper v5 for UI, and Axios for HTTP. All tasks are TypeScript and target the `/mobile` project root.

## Tasks

- [x] 1. Scaffold the Expo project and install dependencies
  - Run `npx create-expo-app@latest mobile --template blank-typescript` at the repo root
  - Install dependencies: `expo-router`, `react-native-paper`, `@reduxjs/toolkit`, `react-redux`, `@react-native-async-storage/async-storage`, `axios`, `@react-native-community/datetimepicker`, `fast-check`
  - Install dev dependencies: `jest`, `jest-expo`, `@testing-library/react-native`, `@testing-library/jest-native`
  - Create `.env` with `EXPO_PUBLIC_API_URL=http://localhost:3000`
  - Configure `app.json`: set `scheme`, `android`/`ios` targets, and `expo-router` plugin
  - Create folder structure: `app/(tabs)/`, `components/`, `store/`, `services/`, `utils/`, `constants/`, `__tests__/unit/`, `__tests__/components/`, `__tests__/integration/`
  - Configure `jest.config.js` for `jest-expo` preset with TypeScript transform
  - _Requirements: 1.4, 2.5_

- [x] 2. Define theme constants and shared TypeScript types
  - [x] 2.1 Create `constants/theme.ts` with the `colors` object
    - Export `colors.primary` (#10b981), `colors.error` (#ef4444), `colors.secondary` (#3b82f6), `colors.surface`, `colors.background`, `colors.onSurface`, `colors.onSurfaceVariant`
    - _Requirements: 12.1, 12.2, 12.3, 12.4_
  - [x] 2.2 Create `constants/types.ts` with all shared TypeScript interfaces
    - Define `StateItem`, `DistrictItem`, `CovidDataRecord`, `ComputedTotals`, `CovidDataFormValues`, `CreateCovidDataDto`, `ListCovidDataParams`, `PaginatedResponse<T>`, `RecordSection`, `ValidationError`, `ValidationResult`
    - _Requirements: 3.1, 4.1, 7.2_

- [x] 3. Implement Redux store slices
  - [x] 3.1 Create `store/masterSlice.ts`
    - Define `MasterState` with `states`, `statesLoaded`, `statesLoadedAt`, `districts` (keyed by stateId), `loadingStates`, `loadingDistricts`, `statesError`, `districtsError`
    - Implement `fetchStates` async thunk: skip fetch if `statesLoaded`, persist result to AsyncStorage under key `@states_cache`
    - Implement `fetchDistricts(stateId)` async thunk: always fetches fresh
    - Implement `loadStatesFromCache` async thunk: reads AsyncStorage, populates `states` without setting `statesLoaded`
    - _Requirements: 3.1, 3.2, 3.4, 13.1, 13.2, 13.3, 13.4_
  - [x] 3.2 Create `store/dataSlice.ts`
    - Define `DataState` with `records`, `total`, `page`, `pageSize`, `totalPages`, `hasNextPage`, `filters`, `loadingList`, `loadingSubmit`, `loadingDelete`, `listError`, `submitError`
    - Implement `fetchRecords(params)` thunk: replaces records on page 1, appends on page > 1
    - Implement `fetchNextPage()` thunk: increments page, appends results
    - Implement `createRecord(dto)`, `updateRecord({ id, dto })`, `deleteRecord(id)` thunks
    - Implement reducers: `setFilters` (resets page to 1, clears records), `clearFilters`, `appendRecords`
    - _Requirements: 7.1, 7.4, 7.5, 8.3, 8.5, 9.3, 10.3, 10.4, 13.1, 13.4_
  - [x] 3.3 Create `store/uiSlice.ts`
    - Define `UIState` with `offline`, `toast` (`visible`, `message`, `type`), `deleteConfirmId`
    - Implement reducers: `setOffline`, `showToast`, `hideToast`, `setDeleteConfirmId`
    - _Requirements: 11.1, 11.2, 11.3, 13.1, 13.4_
  - [x] 3.4 Create `store/index.ts`
    - Combine slices into root store, export `RootState`, `AppDispatch`, typed `useAppSelector` and `useAppDispatch` hooks
    - _Requirements: 13.1_

- [x] 4. Implement the API client
  - [x] 4.1 Create `services/apiClient.ts`
    - Create Axios instance with `baseURL` from `process.env.EXPO_PUBLIC_API_URL`
    - Add response interceptor: on success return `response.data`; on network error (`error.response === undefined && error.request !== undefined`) dispatch `setOffline(true)` and reject; on API error dispatch `setOffline(false)` and reject with `error.response.data.message`
    - Export a startup check that throws a visible error if `EXPO_PUBLIC_API_URL` is not set
    - _Requirements: 1.1, 1.2, 1.3, 11.1, 11.5_

- [x] 5. Implement the service layer
  - [x] 5.1 Create `services/masterService.ts`
    - Implement `getStates(): Promise<StateItem[]>` — GET `/api/master/states`
    - Implement `getDistricts(stateId: number): Promise<DistrictItem[]>` — GET `/api/master/districts/:stateId`
    - _Requirements: 3.1, 3.4, 3.6_
  - [x] 5.2 Create `services/dataService.ts`
    - Implement `listRecords(params: ListCovidDataParams)`, `getRecord(id)`, `createRecord(dto)`, `updateRecord(id, dto)`, `deleteRecord(id)`
    - Build query string from `params` including `page`, `pageSize`, `search`, `startDate`, `endDate`
    - _Requirements: 4.5, 7.1, 7.5, 8.1, 8.2, 8.4, 9.1, 9.3, 10.3_

- [x] 6. Implement shared utility functions
  - [x] 6.1 Create `utils/computeCovidTotals.ts`
    - Port the backend `computeCovidTotals.js` logic to TypeScript
    - Accept `CovidTotalsInput`, return `ComputedTotals` with `totalSample`, `totalPositive`, `positivityRate`
    - Use `Math.round((totalPositive / totalSample) * 10000) / 100` for rate; return `0.0` when `totalSample === 0`
    - _Requirements: 5.1, 5.2, 5.3, 5.4_
  - [x] 6.2 Create `utils/validation.ts`
    - Implement `validateCovidDataForm(values: CovidDataFormValues): ValidationResult`
    - Enforce all rules from Requirements 6.1–6.7: required fields, non-negative integers, positive ≤ sample per type, entry date not future
    - Collect and return all errors simultaneously; `valid` is false if any error exists
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 9.5_
  - [x] 6.3 Create `utils/groupRecords.ts`
    - Implement `groupRecords(records: CovidDataRecord[]): RecordSection[]`
    - Group by `entryDate`, format date as "DD MMM YYYY" for section title, preserve record order within each section
    - _Requirements: 7.2_

- [x] 7. Implement the OfflineBanner component
  - Create `components/OfflineBanner.tsx`
  - Accept `visible: boolean` prop; render a full-width red banner with message "Backend unreachable. Check your network connection." when `visible` is true; render nothing when false
  - Use `colors.error` for background
  - _Requirements: 11.1, 11.2, 11.3_

- [x] 8. Implement the root layout
  - Create `app/_layout.tsx`
  - Wrap the app in Redux `Provider` (with the store) and React Native Paper `PaperProvider` (with a theme using `colors.primary`)
  - Check `EXPO_PUBLIC_API_URL` on mount; if missing, render a configuration error screen and block navigation
  - Dispatch `loadStatesFromCache()` on mount, then dispatch `fetchStates()` for background refresh
  - Render `OfflineBanner` connected to `uiSlice.offline` above the tab navigator
  - Render a single `Snackbar` connected to `uiSlice.toast` for global toast messages
  - _Requirements: 1.3, 11.2, 12.1, 13.2, 13.3_

- [x] 9. Implement the StateDistrictPicker component
  - Create `components/StateDistrictPicker.tsx`
  - Accept `selectedStateId`, `selectedDistrictId`, `onStateChange`, `onDistrictChange`, `disabled?`, `error?` props
  - Render two React Native Paper `Menu`/`TextInput` dropdowns for State and District
  - District dropdown is disabled when `selectedStateId` is null
  - On state change: call `onStateChange`, dispatch `fetchDistricts(stateId)`, clear district selection
  - Display inline error messages from `error.state` and `error.district` props
  - Show loading indicator while `loadingStates` or `loadingDistricts` is true
  - Show retry button when `statesError` or `districtsError` is set
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 10. Implement the ComputedFields component
  - Create `components/ComputedFields.tsx`
  - Accept `totalSample`, `totalPositive`, `positivityRate` props
  - Render three read-only React Native Paper `TextInput` components labelled "Total Samples", "Total Positives", "Positivity Rate (%)"
  - Format `positivityRate` to two decimal places
  - _Requirements: 4.2, 5.3, 5.4, 5.5_

- [x] 11. Implement the CovidDataForm component
  - Create `components/CovidDataForm.tsx`
  - Accept `initialValues?`, `editId?`, `onSuccess` props
  - Manage local form state for all nine fields (`CovidDataFormValues`)
  - Render `StateDistrictPicker`, a date picker (defaulting to today, max = today), six numeric `TextInput` fields with `keyboardType="numeric"`, and `ComputedFields`
  - Call `computeCovidTotals` on every numeric field change and pass results to `ComputedFields`
  - Show "Edit Mode" indicator (e.g., a chip or subtitle) when `editId` is defined
  - On submit: run `validateCovidDataForm`; if invalid, display all inline errors and block submission; if valid, dispatch `createRecord` or `updateRecord`
  - Disable submit button and show tooltip "Cannot submit while offline" when `uiSlice.offline` is true
  - Handle HTTP 409 by showing inline message "A record for this district and date already exists" without resetting the form
  - Handle HTTP 404 (edit mode) by showing toast and calling `onSuccess` to navigate back
  - Show loading indicator within 100ms of submit tap via `loadingSubmit` from `dataSlice`
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8, 5.5, 6.1–6.7, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 11.4, 14.2_

- [x] 12. Implement the Data Entry screen
  - Create `app/(tabs)/index.tsx`
  - Read `editId` from navigation params (Expo Router `useLocalSearchParams`)
  - If `editId` is present, fetch the record via `getRecord(editId)` and pass `initialValues` and `editId` to `CovidDataForm`
  - On `onSuccess` callback: if in edit mode, navigate back to View Data screen; if in create mode, stay on screen (form already reset)
  - _Requirements: 4.1, 9.1, 9.2, 9.4_

- [x] 13. Implement the RecordListItem component
  - Create `components/RecordListItem.tsx`
  - Accept `record: CovidDataRecord`, `onEdit`, `onDelete` props
  - Render a React Native Paper `Card` showing district name, state name, total samples, total positives, and positivity rate
  - Render edit (pencil icon) and delete (trash icon) action buttons using `colors.secondary` and `colors.error` respectively
  - _Requirements: 7.3, 9.1, 10.1, 12.2, 12.3_

- [x] 14. Implement the View Data screen
  - Create `app/(tabs)/view.tsx`
  - Render a search `TextInput` and two date pickers (start date, end date) for filtering
  - Dispatch `fetchRecords` on mount with default params
  - Use `SectionList` with sections from `groupRecords(records)`, rendering `RecordListItem` for each item and date string as section header
  - Implement pull-to-refresh: on refresh dispatch `fetchRecords` with page 1
  - Implement infinite scroll: on `onEndReached` dispatch `fetchNextPage()` if `hasNextPage` is true
  - When search or date filters change, dispatch `setFilters` (resets to page 1) then `fetchRecords`
  - Provide "Clear Filters" button that dispatches `clearFilters` then `fetchRecords`
  - On edit tap: navigate to `/(tabs)/index` with `editId` param; on success return and refresh list
  - On delete tap: dispatch `setDeleteConfirmId(id)` to show confirmation dialog
  - Render confirmation dialog when `deleteConfirmId` is set; on confirm dispatch `deleteRecord(id)`; handle HTTP 404 by showing toast and removing from list
  - Show inline error with "Retry" button when `listError` is set
  - Use `keyExtractor` and fixed `getItemLayout` for `SectionList` performance
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 8.1, 8.2, 8.3, 8.4, 8.5, 9.1, 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 14.3, 14.4, 14.5_

- [x] 15. Implement the bottom tab navigator
  - Create `app/(tabs)/_layout.tsx`
  - Define two tabs: "Data Entry" (`index`) and "View Data" (`view`) using Expo Router `Tabs`
  - Set `tabBarActiveTintColor` to `colors.primary` (#10b981)
  - Add appropriate icons (e.g., `MaterialCommunityIcons` from `@expo/vector-icons`)
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5_

- [x] 16. Checkpoint — verify core app runs end-to-end
  - Ensure all TypeScript compiles without errors
  - Ensure the app launches, shows both tabs, loads states, and the form renders with computed fields updating in real time
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 17. Write property-based tests for computeCovidTotals
  - Create `__tests__/unit/computeCovidTotals.property.test.ts`
  - [ ]* 17.1 Write property test for Property 1: totalSample equals sum of sample components
    - Use `fc.nat()` × 3 arbitraries; assert `result.totalSample === govtRtpcrSample + privateRtpcrSample + ratSample`
    - **Property 1: totalSample is always the sum of sample components**
    - **Validates: Requirements 5.1**
  - [ ]* 17.2 Write property test for Property 2: totalPositive equals sum of positive components
    - Use `fc.nat()` × 3 arbitraries; assert `result.totalPositive === govtRtpcrPositive + privateRtpcrPositive + ratPositive`
    - **Property 2: totalPositive is always the sum of positive components**
    - **Validates: Requirements 5.2**
  - [ ]* 17.3 Write property test for Property 3: positivityRate formula correctness
    - Use `fc.nat()` × 6 arbitraries; when `totalSample > 0` assert rate equals `Math.round((totalPositive / totalSample) * 10000) / 100`; when `totalSample === 0` assert rate is `0.0`
    - **Property 3: positivityRate formula correctness**
    - **Validates: Requirements 5.3, 5.4**

- [ ] 18. Write property-based tests for validation
  - Create `__tests__/unit/validation.property.test.ts`
  - [ ]* 18.1 Write property test for Property 4: positive > sample pair is always rejected
    - Generate `fc.nat()` pairs where `positive > sample >= 0` for each of the three test types; assert `valid === false` and the field-specific error message is present
    - **Property 4: Positive count validation rejects any positive > sample pair**
    - **Validates: Requirements 6.3, 6.4, 6.5**
  - [ ]* 18.2 Write property test for Property 5: future dates always rejected
    - Use `fc.date({ min: tomorrow })` to generate future dates; assert `valid === false` and error "Entry date cannot be a future date" is present
    - **Property 5: Future date validation always rejects dates after today**
    - **Validates: Requirements 6.6**
  - [ ]* 18.3 Write property test for Property 6: all errors returned simultaneously
    - Generate form states with multiple violations; assert all applicable error messages appear in a single result
    - **Property 6: Validator returns all applicable errors simultaneously**
    - **Validates: Requirements 6.7**
  - [ ]* 18.4 Write property test for Property 7: validation identical in create and edit mode
    - Generate invalid form states; assert `validateCovidDataForm` returns the same errors with and without an `editId` context
    - **Property 7: Validation rules are identical in create and edit mode**
    - **Validates: Requirements 9.5**

- [ ] 19. Write property-based tests for groupRecords, dataSlice, and masterSlice
  - [ ]* 19.1 Write property test for Property 8: grouping produces exactly one section per unique date
    - Create `__tests__/unit/groupRecords.property.test.ts`
    - Use `fc.array(fc.record({ entryDate: fc.string(), ... }))` arbitraries; assert each unique `entryDate` appears as exactly one section title and every record is in the correct section
    - **Property 8: Record grouping produces exactly one section per unique date**
    - **Validates: Requirements 7.2**
  - [ ]* 19.2 Write property test for Property 10: filter changes always reset pagination to page 1
    - Create `__tests__/unit/dataSlice.property.test.ts`
    - Use `fc.integer({ min: 2 })` for current page and `fc.string()` for filter value; dispatch `setFilters` and assert `state.page === 1`
    - **Property 10: Filter changes always reset pagination to page 1**
    - **Validates: Requirements 8.3**
  - [ ]* 19.3 Write property test for Property 12: successful deletion removes record from list
    - In `__tests__/unit/dataSlice.property.test.ts`
    - Use `fc.array(fc.record(...))` for records; after `deleteRecord` fulfilled action, assert no record with that id remains in `state.records`
    - **Property 12: Successful deletion removes the record from the local list**
    - **Validates: Requirements 10.4**
  - [ ]* 19.4 Write property test for Property 14: states persisted to AsyncStorage after successful fetch
    - Create `__tests__/unit/masterSlice.property.test.ts`
    - Use `fc.array(fc.record({ id: fc.nat(), code: fc.string(), name: fc.string() }))` arbitraries; after `fetchStates` fulfilled, assert AsyncStorage contains the same array under `@states_cache`
    - **Property 14: States list is persisted to AsyncStorage after every successful fetch**
    - **Validates: Requirements 13.2**

- [ ] 20. Write example-based unit tests for components
  - [ ]* 20.1 Write unit tests for OfflineBanner
    - Create `__tests__/components/OfflineBanner.test.tsx`
    - Test: banner is visible when `visible={true}`; banner is not rendered when `visible={false}`
    - _Requirements: 11.1, 11.2_
  - [ ]* 20.2 Write unit tests for StateDistrictPicker
    - Create `__tests__/components/StateDistrictPicker.test.tsx`
    - Test: district dropdown is disabled when no state is selected; retry button appears on fetch error
    - _Requirements: 3.3, 3.6_
  - [ ]* 20.3 Write unit tests for CovidDataForm
    - Create `__tests__/components/CovidDataForm.test.tsx`
    - Test: submit button disabled when offline; HTTP 409 shows duplicate message without form reset; "Edit Mode" indicator shown when `editId` is set; date picker defaults to today
    - _Requirements: 4.3, 4.7, 9.2, 11.4_
  - [ ]* 20.4 Write unit tests for RecordListItem
    - Create `__tests__/components/RecordListItem.test.tsx`
    - Test: all required fields rendered (district name, state name, total samples, total positives, positivity rate); edit and delete buttons present
    - _Requirements: 7.3_

- [ ] 21. Write integration tests
  - [ ]* 21.1 Write integration test for the full create flow
    - Create `__tests__/integration/dataEntryFlow.test.tsx`
    - Fill form → submit → mock POST 201 → verify form reset and success toast
    - _Requirements: 4.5, 4.6_
  - [ ]* 21.2 Write integration test for the full edit flow
    - In `__tests__/integration/dataEntryFlow.test.tsx`
    - Navigate with `editId` → verify pre-population → submit → mock PUT 200 → verify navigation back and list refresh
    - _Requirements: 9.1, 9.3, 9.4_
  - [ ]* 21.3 Write integration test for the full delete flow
    - Create `__tests__/integration/deleteFlow.test.tsx`
    - Tap delete → confirm dialog appears → confirm → mock DELETE 200 → verify record removed from list
    - _Requirements: 10.2, 10.3, 10.4_
  - [ ]* 21.4 Write integration test for infinite scroll
    - Create `__tests__/integration/viewDataFlow.test.tsx`
    - Scroll to end → verify page 2 fetch → verify records appended to list
    - _Requirements: 7.5_
  - [ ]* 21.5 Write integration test for combined search and date filter
    - In `__tests__/integration/viewDataFlow.test.tsx`
    - Apply search term and date range simultaneously → verify both params present in API call
    - _Requirements: 8.4_

- [ ] 22. Final checkpoint — Ensure all tests pass
  - Run `jest --runInBand` from `/mobile` and confirm all tests pass
  - Ensure all TypeScript types are consistent across store, services, components, and utils
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at key milestones
- Property tests use `fast-check` with minimum `numRuns: 100`
- Unit tests use `jest-expo` + `@testing-library/react-native`
- All code lives under `/mobile` (sibling to `/backend` and `/frontend`)
