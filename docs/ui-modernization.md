# UI modernization

Milestone 16 updates the existing DentalFlow AI pages for a local portfolio demo. The public page and patient portal use a light healthcare palette. Staff and administrators share an operations layout with dark navigation. Every workflow still runs against the existing local Supabase data and mock-worker setup. [Local setup](local-setup.md) · [Redesigned screens](screenshots.md)

## Previous interface

The public page was a centered sign-in card with little product context. The patient home page showed account information and a row of links. Staff pages used a pale list of destinations and a uniform grid of metrics, making it harder to scan between scheduling, review and reporting. Forms, process statuses and document review featured similar borders without a clear distinction between working fields, evidence and actions.

## Design decisions

| Role                       | Token                | Purpose                                                                   |
| -------------------------- | -------------------- | ------------------------------------------------------------------------- |
| Teal accent                | `#0D9488`            | Chart marks, selected control borders and focus cues                      |
| Dark teal                  | `#115E59`            | Text and primary buttons where stronger contrast is needed                |
| Staff sidebar              | `#102D36`            | Staff and administrator navigation                                        |
| Soft teal                  | `#CCFBF1`            | Active routes and icon backgrounds                                        |
| Canvas and cards           | `#F8FAFC`, `#FFFFFF` | Page and content surfaces                                                 |
| Primary and secondary text | `#0F172A`, `#64748B` | Typography palette. Small muted body copy uses the darker slate `#475569` |
| Borders                    | `#E2E8F0`            | Dividers between related controls and records                             |

The CSS establishes a shared surface, page and section heading, icon background and empty-state style. Nuxt UI continues to render standard controls. Nuxt Icon serves a small local outline collection with no new dependencies. Semantic success, warning, information and error colors accompany readable labels.

- The landing page explains the workflows and shows a capture of the local staff workspace. The authentication shell uses a single centered form on narrow screens and an informational side panel on desktop.
- The patient dashboard reads upcoming visits and recent inbox items from the existing authorized APIs. The next visit shows the clinic time, real service and provider labels, and intake status or a next action. The side-by-side cards stack at narrower sizes.
- The staff and administrator shell groups clinic, operations, reporting and administration links. The overview highlights key metrics and keeps the rest in an expandable daily breakdown. The schedule, work queue and Chart.js trend retain their existing data sources.
- Appointment forms highlight available and selected times, and the existing confirm action sits in an appointment summary panel. Intake uses clearly marked steps. Document upload and extraction distinguish evidence from the editable verified fields. The assistant uses separate message styles, suggested prompts, readable citations and explicit loading.
- Patient management, work queues, tasks, knowledge, notifications and analytics use the same surface and typography. Account controls remain in their respective layouts.

## Reusable presentation

| Module                                                                                  | Responsibility                                                         |
| --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [Application CSS](../assets/css/main.css)                                               | Palette tokens, Nuxt UI semantic mappings, focus and reusable surfaces |
| [BrandLink](../components/BrandLink.vue) and [local icons](../assets/icons/portal.json) | Consistent navigation branding and outline icons                       |
| [AuthCard](../components/AuthCard.vue)                                                  | Shared auth shell around the existing forms                            |
| [Patient layout](../layouts/patient.vue) and [staff layout](../layouts/staff.vue)       | Responsive, role-scoped navigation and account controls                |
| [SchedulingHeader](../components/SchedulingHeader.vue)                                  | Page title, clinic context, navigation and fictional-data notice       |
| [DashboardMetric](../components/DashboardMetric.vue)                                    | Definition-list card for live data in dashboard and analytics views    |
| [AnalyticsChart](../components/AnalyticsChart.vue)                                      | Existing Chart.js visualization and keyboard-accessible data values    |

Navigation uses existing links and disclosures, with current page labels and visible keyboard focus. Shared cards wrap text and stack to avoid horizontal overflow. Loading and errors use existing status and alert roles. Status labels preserve the meaning of color cues.

## Interview explanation

“I kept Nuxt pages, shared Vue components and the same backend contracts. I added a patient layout and refined the staff layout so the navigation and account controls work across each portal. One set of CSS tokens gives the screens consistent spacing, type, focus indicators and color. The new dashboard cards read the same appointment and notification APIs, so their values come from the clinic’s existing data.”

The redesign keeps the native destructive cancellation confirmation and the existing accessibility behavior of form validation. Provider and deployment verification stay outside this local UI update.

## Verification

| Check                               | Result                                                                                                                                                |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Prettier, ESLint and Nuxt typecheck | Passed                                                                                                                                                |
| Vitest and coverage                 | 152 tests passed. Critical line coverage 982/1,101 (89.19%). Overall line coverage 1,039/2,004 (51.84%)                                               |
| Authenticated integration and pgTAP | 4 integration tests, 503 database assertions and a matching generated type snapshot                                                                   |
| Chromium and axe                    | 29 tests passed, including selected layouts at 375, 768, 1280, 1366 and 1920 px. Patient and staff menu controls were exercised with the keyboard     |
| Production preview                  | Public landing page and patient, staff and administrator dashboards rendered without browser console errors                                           |
| Screenshot and secret review        | 22 local Chromium captures using fictional records, including three mobile views. Gitleaks reported no matches in the scanned source or public bundle |

Browser coverage includes booking and rescheduling, intake, document upload and review, cited assistant answers, notifications, tasks, analytics, and role isolation. The screenshot rehearsal used a disposable local Supabase project and mock AI and email. The analytics charts retain a text alternative for their data values. Accessibility verification is scoped to the selected routes, viewport widths, and interactions.

## File inventory

- Added `app.config.ts`, the outline collection in `assets/icons/portal.json`, and the Nuxt patient layout.
- Added `BrandLink.vue` and `DashboardMetric.vue`. Replaced the patient-only use of `ClinicDashboard.vue` with `PatientDashboard.vue`.
- Updated the public landing page, patient page layout assignments, staff layout and shared CSS. Refined the existing auth, scheduling, assistant, intake, document, review, notification, administration and analytics components.
- Extended the existing accessibility suite, updated the README and screenshot gallery, refreshed 19 screenshots, and added three mobile screenshots.
