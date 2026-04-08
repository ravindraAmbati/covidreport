# Requirements Document

## Introduction

The COVID-19 Report Mobile Application is a React Native (Expo) mobile client for Android and iOS that connects to the existing COVID-19 Report Application backend API. It provides two core modules scoped for field use: Data Entry (submitting and editing daily district-level COVID-19 test counts) and View Data (browsing, searching, filtering, editing, and deleting records). The mobile app shares the same REST API as the web frontend and is designed for use by data entry operators and supervisors in the field.

**In-scope modules:** Data Entry, View Data.
**Out-of-scope:** Reports generation, Analytics dashboard, Batch operations.

## Glossary

- **App**: The COVID-19 Report Mobile Application (React Native / Expo)
- **API_Server**: The existing Node.js/Express backend service exposing REST endpoints
- **Data_Entry_Screen**: The screen responsible for capturing and submitting COVID-19 test data via a form
- **View_Data_Screen**: The screen responsible for listing, searching, filtering, editing, and deleting CovidData records
- **State**: A top-level geographic administrative unit (e.g., a state or union territory)
- **District**: A sub-unit of a State used as the primary reporting granularity
- **CovidData**: A single daily record of COVID-19 test and positive case counts for one District
- **RTPCR**: Reverse Transcription Polymerase Chain Reaction — a COVID-19 test type
- **RAT**: Rapid Antigen Test — a COVID-19 test type
- **Positivity_Rate**: The percentage of positive cases out of total samples, calculated as (totalPositive / totalSample) × 100, rounded to two decimal places
- **Entry_Date**: The calendar date for which a CovidData record is submitted; must not be a future date
- **Validator**: The client-side form validation logic within the App
- **API_Client**: The Axios instance configured with the backend base URL, used for all HTTP requests
- **Redux_Store**: The Redux Toolkit store managing application state (master data, covid data, UI state)
- **AsyncStorage**: The device-local key-value store used to persist session tokens and cached state
- **Offline_Banner**: A persistent UI banner displayed when the App cannot reach the API_Server
- **Bottom_Tab_Navigator**: The tab bar at the bottom of the screen providing navigation between the Data Entry tab and the View Data tab

---

## Requirements

---

### Requirement 1: Application Bootstrap and Configuration

**User Story:** As a deployment engineer, I want the backend URL to be configurable via an environment variable, so that the same app build can point to different backend instances without code changes.

#### Acceptance Criteria

1. THE App SHALL read the backend base URL exclusively from the `EXPO_PUBLIC_API_URL` environment variable at build time.
2. THE API_Client SHALL prefix all API requests with the value of `EXPO_PUBLIC_API_URL`.
3. IF `EXPO_PUBLIC_API_URL` is not set, THEN THE App SHALL display a configuration error message on launch and prevent further navigation.
4. THE App SHALL target both Android and iOS platforms via the Expo managed workflow.

---

### Requirement 2: Bottom Tab Navigation

**User Story:** As a user, I want a bottom tab bar with a Data Entry tab and a View Data tab, so that I can switch between the two modules with a single tap.

#### Acceptance Criteria

1. THE Bottom_Tab_Navigator SHALL display two tabs: "Data Entry" and "View Data".
2. WHEN the user taps the "Data Entry" tab, THE App SHALL navigate to the Data_Entry_Screen.
3. WHEN the user taps the "View Data" tab, THE App SHALL navigate to the View_Data_Screen.
4. THE Bottom_Tab_Navigator SHALL use the primary colour #10b981 (Emerald Green) for the active tab indicator and icon.
5. THE App SHALL use Expo Router file-based navigation to implement the Bottom_Tab_Navigator.

---

### Requirement 3: Master Data — States and Districts

**User Story:** As a data entry operator, I want to select a state and then a district from cascading dropdowns, so that I can associate test data with the correct geographic location.

#### Acceptance Criteria

1. WHEN the Data_Entry_Screen is first loaded, THE App SHALL fetch the list of States from `GET /api/master/states` and populate the State dropdown.
2. THE Redux_Store SHALL cache the fetched States list so that subsequent visits to the Data_Entry_Screen do not trigger a redundant network request within the same app session.
3. THE App SHALL display the District dropdown in a disabled state until a State has been selected.
4. WHEN a State is selected, THE App SHALL fetch the Districts for that State from `GET /api/master/districts/:stateId` and populate the District dropdown.
5. WHEN a different State is selected after a District was already chosen, THE App SHALL clear the District selection and re-fetch Districts for the newly selected State.
6. IF the `GET /api/master/states` or `GET /api/master/districts/:stateId` request fails, THEN THE App SHALL display an inline error message and provide a retry action.

---

### Requirement 4: Data Entry Form

**User Story:** As a data entry operator, I want to fill in a form with state, district, date, and six test count fields, so that I can submit a daily COVID-19 record from my mobile device.

#### Acceptance Criteria

1. THE Data_Entry_Screen SHALL present the following input fields: State (dropdown), District (dropdown), Entry_Date (date picker), Govt RTPCR Samples, Private RTPCR Samples, RAT Samples, Govt RTPCR Positives, Private RTPCR Positives, RAT Positives.
2. THE Data_Entry_Screen SHALL display three read-only computed fields: Total Samples, Total Positives, and Positivity Rate, updated in real time as the operator changes any numeric input.
3. THE Entry_Date picker SHALL default to the current calendar date and SHALL prevent selection of any future date.
4. THE six numeric input fields SHALL accept only non-negative integer values and SHALL display a numeric keyboard on focus.
5. WHEN the operator submits the form, THE App SHALL call `POST /api/data/create` with the form values.
6. WHEN the API_Server returns HTTP 201, THE App SHALL display a success message and reset the form to its default state.
7. IF the API_Server returns HTTP 409, THEN THE App SHALL display the message "A record for this district and date already exists" without resetting the form.
8. IF the API_Server returns any other error response, THEN THE App SHALL display the error message returned by the API_Server.

---

### Requirement 5: Real-Time Auto-Calculation

**User Story:** As a data entry operator, I want totals and positivity rate to be computed automatically as I type, so that I can verify the data before submitting.

#### Acceptance Criteria

1. THE App SHALL calculate `totalSample` as the sum of `govtRtpcrSample`, `privateRtpcrSample`, and `ratSample`.
2. THE App SHALL calculate `totalPositive` as the sum of `govtRtpcrPositive`, `privateRtpcrPositive`, and `ratPositive`.
3. WHEN `totalSample` is greater than zero, THE App SHALL calculate and display `Positivity_Rate` as (`totalPositive` / `totalSample`) × 100, rounded to two decimal places.
4. WHEN `totalSample` is zero, THE App SHALL display `Positivity_Rate` as 0.00.
5. THE computed fields SHALL update after every keystroke in any of the six numeric input fields without requiring form submission.

---

### Requirement 6: Client-Side Validation

**User Story:** As a data entry operator, I want the form to show inline errors before I submit, so that I can correct mistakes immediately without a round trip to the server.

#### Acceptance Criteria

1. THE Validator SHALL require State, District, Entry_Date, and all six numeric fields to be present before allowing form submission.
2. THE Validator SHALL require all six numeric fields to be non-negative integers.
3. IF the Govt RTPCR Positive value exceeds the Govt RTPCR Sample value, THEN THE Validator SHALL display the message "Positive count cannot exceed sample count for Govt RTPCR" beneath the relevant field.
4. IF the Private RTPCR Positive value exceeds the Private RTPCR Sample value, THEN THE Validator SHALL display the message "Positive count cannot exceed sample count for Private RTPCR" beneath the relevant field.
5. IF the RAT Positive value exceeds the RAT Sample value, THEN THE Validator SHALL display the message "Positive count cannot exceed sample count for RAT" beneath the relevant field.
6. IF the selected Entry_Date is later than the current calendar date, THEN THE Validator SHALL display the message "Entry date cannot be a future date".
7. THE Validator SHALL display all applicable inline error messages simultaneously and SHALL prevent form submission until all errors are resolved.

---

### Requirement 7: View Data — Record List

**User Story:** As a supervisor, I want to see a list of COVID-19 records grouped by date, so that I can quickly review what has been submitted.

#### Acceptance Criteria

1. WHEN the View_Data_Screen is loaded, THE App SHALL fetch records from `GET /api/data` with default pagination parameters and display them in a scrollable list.
2. THE App SHALL group records by Entry_Date, displaying the date as a section header above the records for that date.
3. Each list item SHALL display: District name, State name, Total Samples, Total Positives, and Positivity Rate.
4. THE App SHALL support pull-to-refresh; WHEN the user pulls down on the list, THE App SHALL re-fetch the first page of records from `GET /api/data`.
5. THE App SHALL support infinite scroll pagination; WHEN the user scrolls to the end of the list, THE App SHALL fetch the next page from `GET /api/data` using the `page` query parameter and append the results to the existing list.
6. IF the `GET /api/data` request fails, THEN THE App SHALL display an error message and provide a retry action.

---

### Requirement 8: View Data — Search and Filter

**User Story:** As a supervisor, I want to search by district name and filter by date range, so that I can quickly locate specific records.

#### Acceptance Criteria

1. THE View_Data_Screen SHALL provide a search input that filters records by district name by passing the search term as the `search` query parameter to `GET /api/data`.
2. THE View_Data_Screen SHALL provide a date range filter with a start date picker and an end date picker, passed as `startDate` and `endDate` query parameters to `GET /api/data`.
3. WHEN the search term or date range filter changes, THE App SHALL reset the list to page 1 and re-fetch records with the updated parameters.
4. WHEN both a search term and a date range are active simultaneously, THE App SHALL apply both filters in the same `GET /api/data` request.
5. THE App SHALL provide a "Clear Filters" action that resets the search term and date range and re-fetches the unfiltered list.

---

### Requirement 9: View Data — Edit Record

**User Story:** As a supervisor, I want to edit an existing record from the list, so that I can correct data entry errors in the field.

#### Acceptance Criteria

1. WHEN the user selects a record for editing, THE App SHALL fetch the full record from `GET /api/data/:id` and navigate to the Data_Entry_Screen pre-populated with the existing field values.
2. THE Data_Entry_Screen SHALL display an "Edit Mode" indicator when opened for editing an existing record.
3. WHEN the operator submits the edited form, THE App SHALL call `PUT /api/data/:id` with the updated values.
4. WHEN the API_Server returns HTTP 200, THE App SHALL display a success message, navigate back to the View_Data_Screen, and refresh the record list.
5. THE Validator SHALL apply the same validation rules during edit as during new record creation (Requirements 6.1 through 6.7).
6. IF the API_Server returns HTTP 404, THEN THE App SHALL display the message "Record not found. It may have been deleted." and navigate back to the View_Data_Screen.

---

### Requirement 10: View Data — Delete Record

**User Story:** As a supervisor, I want to delete a record after confirming, so that invalid entries can be removed without accidental deletion.

#### Acceptance Criteria

1. THE View_Data_Screen SHALL provide a delete action for each record in the list.
2. WHEN the user initiates a delete action, THE App SHALL display a confirmation dialog with the message "Delete this record? This action cannot be undone." and two options: "Cancel" and "Delete".
3. WHEN the user confirms deletion, THE App SHALL call `DELETE /api/data/:id`.
4. WHEN the API_Server returns HTTP 200, THE App SHALL remove the record from the list without a full list refresh.
5. IF the API_Server returns HTTP 404, THEN THE App SHALL display the message "Record not found. It may have already been deleted." and remove the item from the local list.
6. IF the API_Server returns any other error, THEN THE App SHALL display the error message and keep the record in the list.

---

### Requirement 11: Offline Awareness

**User Story:** As a user, I want to see a clear indicator when the backend is unreachable, so that I know my actions will not be saved until connectivity is restored.

#### Acceptance Criteria

1. WHEN any API request fails due to a network error (no response received), THE App SHALL display the Offline_Banner with the message "Backend unreachable. Check your network connection."
2. THE Offline_Banner SHALL be displayed persistently at the top of the screen until a subsequent API request succeeds.
3. WHEN a subsequent API request succeeds after the Offline_Banner was shown, THE App SHALL hide the Offline_Banner.
4. WHILE the Offline_Banner is visible, THE App SHALL disable the form submit button on the Data_Entry_Screen and display the tooltip "Cannot submit while offline".
5. THE App SHALL distinguish between a network error (no response) and an API error response (HTTP 4xx/5xx); only network errors SHALL trigger the Offline_Banner.

---

### Requirement 12: Theme and Visual Design

**User Story:** As a user, I want the mobile app to use the same colour scheme as the web application, so that the experience feels consistent across platforms.

#### Acceptance Criteria

1. THE App SHALL use #10b981 (Emerald Green) as the primary colour for active tab indicators, primary action buttons, and navigation highlights.
2. THE App SHALL use #ef4444 (Red) for destructive actions (delete buttons, delete confirmation) and error state indicators.
3. THE App SHALL use #3b82f6 (Blue) for secondary action buttons.
4. THE App SHALL apply consistent typography, spacing, and colour tokens across both the Data_Entry_Screen and the View_Data_Screen.
5. THE App SHALL support both light and dark mode by respecting the device system theme setting.

---

### Requirement 13: State Management and Session Persistence

**User Story:** As a user, I want the app to remember my session and cached data between launches, so that I do not have to reload master data every time I open the app.

#### Acceptance Criteria

1. THE Redux_Store SHALL manage all application state including master data (states, districts), covid data list, pagination state, active filters, and UI state (loading flags, error messages, offline status).
2. THE App SHALL persist the States list to AsyncStorage after the first successful fetch and load it from AsyncStorage on subsequent app launches to avoid redundant network requests.
3. WHEN the States list is loaded from AsyncStorage, THE App SHALL still perform a background refresh from `GET /api/master/states` to detect any updates.
4. THE App SHALL use Redux Toolkit slices to organise state: a `masterSlice` for states and districts, a `dataSlice` for covid records and pagination, and a `uiSlice` for loading flags, error messages, and offline status.

---

### Requirement 14: Performance

**User Story:** As a user, I want the app to feel responsive on mid-range Android and iOS devices, so that data entry and browsing are not interrupted by slow load times.

#### Acceptance Criteria

1. THE App SHALL render the initial screen within 3 seconds of launch on a mid-range device with an active network connection.
2. WHEN a form is submitted, THE App SHALL display a loading indicator within 100 milliseconds of the submit action.
3. THE View_Data_Screen SHALL render the first page of records within 2 seconds of the screen becoming active.
4. WHEN the user scrolls to trigger pagination, THE App SHALL append the next page of records within 2 seconds.
5. THE App SHALL use `FlatList` with `keyExtractor` and `getItemLayout` (where item height is fixed) to ensure smooth scrolling on lists of up to 500 records.
