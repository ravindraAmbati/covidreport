# Requirements Document

## Introduction

The COVID-19 Report Application (Phase 1) is a standalone healthcare data management system for recording, managing, and reporting COVID-19 test data across states and districts. The application supports offline operation via a local SQLite database and is architected for AWS compatibility in Phase 2. It provides four core modules: Data Entry, Data Management, Report Generation, and Analytics.

## Glossary

- **System**: The COVID-19 Report Application as a whole
- **Data_Entry_Module**: The module responsible for capturing COVID-19 test data via form input
- **Data_Management_Module**: The module responsible for viewing, searching, editing, and deleting COVID-19 records
- **Report_Generator**: The module responsible for producing daily, weekly, and monthly reports in PDF and Excel formats
- **Analytics_Dashboard**: The module responsible for displaying KPI cards, trend charts, and district comparison visualizations
- **API_Server**: The Node.js/Express backend service exposing REST endpoints
- **Database**: The SQLite database accessed via Prisma ORM
- **Validator**: The server-side Joi validation layer and client-side form validation logic
- **Audit_Logger**: The component responsible for recording all CRUD operations to the AuditLog table
- **State**: A top-level geographic administrative unit (e.g., a state or union territory)
- **District**: A sub-unit of a State used as the primary reporting granularity
- **CovidData**: A single daily record of COVID-19 test and positive case counts for one District
- **RTPCR**: Reverse Transcription Polymerase Chain Reaction — a COVID-19 test type
- **RAT**: Rapid Antigen Test — a COVID-19 test type
- **Positivity_Rate**: The percentage of positive cases out of total samples, calculated as (totalPositive / totalSample) × 100
- **Zero_Fill**: The logic that ensures all Districts appear in a report even when no CovidData exists for the reporting period
- **Report**: A generated document (PDF or Excel) summarising CovidData for a given State, period, and report type
- **Entry_Date**: The calendar date for which a CovidData record is submitted; must not be a future date


## Requirements

---

### Requirement 1: Master Data — States and Districts

**User Story:** As a data entry operator, I want to select a state and then a district from cascading dropdowns, so that I can associate test data with the correct geographic location.

#### Acceptance Criteria

1. THE API_Server SHALL expose a `GET /api/master/states` endpoint that returns all States ordered by name.
2. WHEN a State is selected, THE API_Server SHALL return all Districts belonging to that State via `GET /api/master/districts/:stateId`, ordered by name.
3. THE Database SHALL enforce a unique constraint on the combination of `stateId` and `code` for the Districts table.
4. IF a request is made to `GET /api/master/districts/:stateId` with a non-existent `stateId`, THEN THE API_Server SHALL return an HTTP 404 response with a descriptive error message.
5. THE Data_Entry_Module SHALL disable the District dropdown until a State has been selected.

---

### Requirement 2: COVID-19 Data Entry

**User Story:** As a data entry operator, I want to submit daily COVID-19 test counts for a district, so that accurate records are maintained for reporting and analysis.

#### Acceptance Criteria

1. THE Data_Entry_Module SHALL present input fields for: State, District, Entry_Date, Govt RTPCR Samples, Private RTPCR Samples, RAT Samples, Govt RTPCR Positives, Private RTPCR Positives, and RAT Positives.
2. WHEN the operator changes any sample or positive count field, THE Data_Entry_Module SHALL recalculate and display totalSample, totalPositive, and Positivity_Rate in real time without requiring form submission.
3. THE Validator SHALL require State, District, Entry_Date, and all six count fields to be present and non-negative integers before accepting a submission.
4. IF the operator enters a Govt RTPCR Positive count greater than the Govt RTPCR Sample count, THEN THE Validator SHALL reject the submission with the message "Positive count cannot exceed sample count for Govt RTPCR".
5. IF the operator enters a Private RTPCR Positive count greater than the Private RTPCR Sample count, THEN THE Validator SHALL reject the submission with the message "Positive count cannot exceed sample count for Private RTPCR".
6. IF the operator enters a RAT Positive count greater than the RAT Sample count, THEN THE Validator SHALL reject the submission with the message "Positive count cannot exceed sample count for RAT".
7. IF the operator selects an Entry_Date that is later than the current calendar date, THEN THE Validator SHALL reject the submission with the message "Entry date cannot be a future date".
8. IF a CovidData record already exists for the same District and Entry_Date combination, THEN THE API_Server SHALL reject the submission with an HTTP 409 response and the message "A record for this district and date already exists".
9. WHEN a valid submission is accepted, THE API_Server SHALL persist the CovidData record and return an HTTP 201 response containing the created record including computed fields.
10. WHEN a valid submission is accepted, THE Audit_Logger SHALL record an entry in the AuditLog table with action "CREATE", entity "CovidData", the new record's id, and the submitted field values.

---

### Requirement 3: Auto-Calculated Fields

**User Story:** As a data entry operator, I want totals and positivity rate to be computed automatically, so that I do not need to calculate them manually and errors are avoided.

#### Acceptance Criteria

1. THE System SHALL calculate `totalSample` as the sum of `govtRtpcrSample`, `privateRtpcrSample`, and `ratSample`.
2. THE System SHALL calculate `totalPositive` as the sum of `govtRtpcrPositive`, `privateRtpcrPositive`, and `ratPositive`.
3. WHEN `totalSample` is greater than zero, THE System SHALL calculate `Positivity_Rate` as (`totalPositive` / `totalSample`) × 100, rounded to two decimal places.
4. WHEN `totalSample` is zero, THE System SHALL set `Positivity_Rate` to 0.00.
5. THE API_Server SHALL store the computed values of `totalSample`, `totalPositive`, and `positivityRate` in the Database alongside the raw input fields.

---

### Requirement 4: Data Management — Grid View

**User Story:** As a supervisor, I want to view all COVID-19 data entries in a paginated grid, so that I can review, search, and manage records efficiently.

#### Acceptance Criteria

1. THE Data_Management_Module SHALL display CovidData records in a grid with the following 11 columns: State, District, Entry Date, Govt RTPCR Samples, Private RTPCR Samples, RAT Samples, Total Samples, Govt RTPCR Positives, Private RTPCR Positives, RAT Positives, Total Positives, Positivity Rate.
2. THE Data_Management_Module SHALL support server-side pagination with a default page size of 25 records.
3. WHEN the grid contains more than 25 records, THE Data_Management_Module SHALL render the next page of results within 500 milliseconds of a pagination action.
4. THE Data_Management_Module SHALL support filtering records by State, District, and Entry_Date range.
5. THE Data_Management_Module SHALL support sorting by any column in ascending or descending order.
6. THE Data_Management_Module SHALL support free-text search across State name and District name fields.
7. THE API_Server SHALL support a `GET /api/data` endpoint accepting query parameters for page, pageSize, stateId, districtId, startDate, endDate, and search term.

---

### Requirement 5: Data Management — Edit and Delete

**User Story:** As a supervisor, I want to edit or delete existing COVID-19 records, so that data entry errors can be corrected and invalid records removed.

#### Acceptance Criteria

1. WHEN an operator selects a record for editing, THE Data_Entry_Module SHALL pre-populate the form with the existing field values.
2. WHEN an edited record is submitted, THE Validator SHALL apply the same validation rules as for new submissions (Requirements 2 and 3).
3. WHEN a valid edit is saved, THE API_Server SHALL update the CovidData record via `PUT /api/data/:id` and return the updated record.
4. WHEN a valid edit is saved, THE Audit_Logger SHALL record an entry with action "UPDATE", entity "CovidData", the record id, and a diff of changed fields.
5. WHEN an operator confirms deletion of a record, THE API_Server SHALL delete the CovidData record via `DELETE /api/data/:id` and return an HTTP 200 response.
6. WHEN a record is deleted, THE Audit_Logger SHALL record an entry with action "DELETE", entity "CovidData", and the deleted record's id.
7. IF a `PUT` or `DELETE` request references a non-existent CovidData id, THEN THE API_Server SHALL return an HTTP 404 response with a descriptive error message.

---

### Requirement 6: Export from Grid

**User Story:** As a supervisor, I want to export the current grid view to Excel or PDF, so that I can share or archive the filtered data set.

#### Acceptance Criteria

1. THE Data_Management_Module SHALL provide an "Export to Excel" action that downloads the currently filtered and sorted data set as an `.xlsx` file.
2. THE Data_Management_Module SHALL provide an "Export to PDF" action that downloads the currently filtered and sorted data set as a `.pdf` file.
3. WHEN an export is triggered, THE System SHALL include all records matching the active filters, not only the current page.
4. THE exported file SHALL include column headers matching the grid column names defined in Requirement 4.1.

---

### Requirement 7: Report Generation — Daily, Weekly, Monthly

**User Story:** As a public health officer, I want to generate daily, weekly, and monthly reports for a selected state, so that I can submit standardised summaries to health authorities.

#### Acceptance Criteria

1. THE Report_Generator SHALL support three report types: Daily (single date), Weekly (7-day range), and Monthly (calendar month).
2. WHEN a report is requested, THE Report_Generator SHALL include one row per District belonging to the selected State, regardless of whether CovidData exists for that District in the reporting period.
3. WHEN a District has no CovidData for the reporting period, THE Report_Generator SHALL populate all numeric fields for that District with zero and Positivity_Rate with 0.00 (Zero_Fill logic).
4. WHEN a Weekly or Monthly report is requested, THE Report_Generator SHALL aggregate CovidData by summing `govtRtpcrSample`, `privateRtpcrSample`, `ratSample`, `govtRtpcrPositive`, `privateRtpcrPositive`, and `ratPositive` across all dates in the period per District, then recompute `totalSample`, `totalPositive`, and `Positivity_Rate` from the aggregated values.
5. THE Report_Generator SHALL produce the report within 5 seconds of the generation request for a state with up to 100 Districts.
6. WHEN a report is generated, THE API_Server SHALL persist a Reports record containing stateId, reportType, reportDate, startDate, endDate, totalDistricts, generatedAt, generatedBy, fileName, fileType, and filePath.
7. THE Report_Generator SHALL support output in both PDF and Excel (`.xlsx`) formats.
8. THE Report_Generator SHALL expose report generation via `POST /api/reports/generate`.
9. THE API_Server SHALL expose `GET /api/reports/list` to retrieve previously generated reports.
10. THE API_Server SHALL expose `GET /api/reports/download/:id` to download a previously generated report file.

---

### Requirement 8: Analytics Dashboard

**User Story:** As a public health officer, I want to view a dashboard with KPI cards and charts for a selected state, so that I can quickly assess the current COVID-19 situation.

#### Acceptance Criteria

1. THE Analytics_Dashboard SHALL display four KPI cards: Total Samples (current period), Total Positives (current period), Overall Positivity Rate (current period), and Total Districts Reporting.
2. THE Analytics_Dashboard SHALL display a 7-day trend line chart showing daily totalSample and totalPositive values for the selected State.
3. THE Analytics_Dashboard SHALL display a sample distribution pie chart showing the proportion of Govt RTPCR, Private RTPCR, and RAT samples for the selected State and period.
4. THE Analytics_Dashboard SHALL display a district comparison bar chart showing totalSample and totalPositive per District for the selected State and period.
5. WHEN a State is selected, THE Analytics_Dashboard SHALL load and render all four visualisations within 2 seconds.
6. THE API_Server SHALL expose `GET /api/analytics/dashboard/:stateId` returning aggregated KPI values for the selected State.
7. THE API_Server SHALL expose `GET /api/analytics/trends/:stateId` returning daily aggregated totals for the last 7 days for the selected State.
8. THE API_Server SHALL expose `GET /api/analytics/district-compare/:stateId` returning per-district aggregated totals for the selected State.

---

### Requirement 9: Performance

**User Story:** As a user, I want the application to respond quickly, so that data entry and review workflows are not interrupted by slow load times.

#### Acceptance Criteria

1. THE System SHALL render any application page within 2 seconds of navigation on a machine meeting the minimum hardware specification.
2. WHEN a data entry form is submitted, THE System SHALL complete validation and return a response within 2 seconds.
3. WHEN a pagination action is performed on the data grid, THE Data_Management_Module SHALL display the new page within 500 milliseconds.
4. THE Report_Generator SHALL complete report generation within 5 seconds for a state with up to 100 Districts and up to 31 days of data.
5. THE Database SHALL support storage and retrieval of at least 100,000 CovidData records without degradation beyond the response time limits stated above.

---

### Requirement 10: Input Validation and Security

**User Story:** As a system administrator, I want all inputs to be validated on both client and server, so that data integrity is maintained and injection attacks are prevented.

#### Acceptance Criteria

1. THE Validator SHALL validate all API request bodies and query parameters using Joi schemas on the server side before any Database operation is performed.
2. THE Data_Entry_Module SHALL validate all form fields on the client side and display inline error messages before allowing form submission.
3. THE System SHALL use Prisma ORM for all Database queries to prevent SQL injection.
4. THE API_Server SHALL reject any request body containing fields not defined in the corresponding Joi schema with an HTTP 400 response.
5. THE API_Server SHALL return HTTP 400 with a structured error object containing field-level messages for any validation failure.

---

### Requirement 11: Audit Logging

**User Story:** As a system administrator, I want all data changes to be logged, so that a complete audit trail is available for compliance and troubleshooting.

#### Acceptance Criteria

1. THE Audit_Logger SHALL record an AuditLog entry for every CREATE, UPDATE, and DELETE operation on CovidData records.
2. THE AuditLog entry SHALL include: action, entity name, entity id, a JSON representation of changed fields, metadata (e.g., timestamp, user), and createdAt timestamp.
3. THE Audit_Logger SHALL not block or delay the primary operation; audit log writes SHALL complete asynchronously.
4. IF an audit log write fails, THEN THE System SHALL log the failure to the application log via Winston without rolling back the primary operation.

---

### Requirement 12: Offline Capability and AWS Compatibility

**User Story:** As a deployment engineer, I want the application to run fully offline with SQLite and be ready for AWS migration in Phase 2, so that it can operate in disconnected environments today and scale to the cloud later.

#### Acceptance Criteria

1. THE System SHALL operate fully without an internet connection using a local SQLite Database.
2. THE API_Server SHALL use Prisma ORM as the sole Database access layer so that the underlying database engine can be replaced without changing application logic.
3. THE API_Server SHALL read all environment-specific configuration (database URL, port, log level) from environment variables.
4. THE System SHALL be deployable as a standalone Windows application via Electron OR as a Node.js service accessed through a browser.
5. WHERE the Electron deployment mode is active, THE System SHALL bundle the API_Server and Database within the Electron application package.

---

### Requirement 13: Responsive UI and Navigation

**User Story:** As a user, I want the application to be usable on desktop, tablet, and mobile screen sizes, so that I can access it from different devices.

#### Acceptance Criteria

1. THE System SHALL render correctly on screen widths from 360px (mobile) to 1920px (desktop) without horizontal scrolling on primary content areas.
2. THE System SHALL provide a fixed sidebar navigation of 280px width on desktop screens (≥1024px wide).
3. WHEN the screen width is less than 1024px, THE System SHALL collapse the sidebar into a hamburger menu or drawer.
4. THE System SHALL use the primary colour #10b981 (Emerald Green) for primary actions and navigation highlights, #3b82f6 (Blue) for secondary actions, and #ef4444 (Red) for destructive actions and error states.
5. THE System SHALL provide seven distinct screens: Dashboard, Data Entry Form, View Data Grid, Reports Generator, Analytics Dashboard, and navigation via Sidebar and Header Bar.
