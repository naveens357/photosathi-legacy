/**
 * The single source of truth for PhotoSathi's Work Breakdown Structure.
 *
 * Three files read it, so their IDs, dates and priorities can never drift
 * apart:
 *   - wbs.mjs draws the WBS tree (levels 1 to 3)
 *   - gantt.mjs draws the Gantt chart, one bar per work package
 *   - docs/proposal/build-proposal.js prints the WBS dictionary table
 *
 * Numbering follows the usual WBS standard: 1.0 is the release (level 1),
 * 1.1 to 1.10 are the epics and Scrum phases (level 2), and 1.x.y are the
 * work packages (level 3). Work packages are named as deliverables (nouns),
 * so each one can be checked as done or not done.
 *
 * Scope is the agreed proposal scope: functional requirements F1 to F10,
 * the seven non-functional objectives, the MoSCoW table (Must in Sprints 1
 * to 3, Should in 4 and 5, Could in 5 only if time allows) and the college
 * deadlines. Won't items (taking payments, face recognition, hosting
 * finished photos, venues, app store release) have no work package.
 *
 * Dates are ISO strings. Effort is in developer hours. `after` lists
 * finish-to-start predecessors. `crit` marks the critical path. `who` is
 * the resource allocation: D developer, S supervisors, R survey
 * respondents, U test users.
 */

/** Project week 1 starts on this Monday. */
export const START = "2026-11-09";
/** The chart ends after the viva week (week 27). */
export const END = "2027-05-17";
/** Progress line on the Gantt chart: the week the proposal is finalised. */
export const STATUS = "2026-12-20";

/** Sprint bands across the top of the Gantt chart. */
export const SPRINTS = [
  ["Initiation", "2026-11-09", "2026-12-27"],
  ["Sprint 0", "2026-12-28", "2027-01-10"],
  ["Sprint 1", "2027-01-11", "2027-01-24"],
  ["Sprint 2", "2027-01-25", "2027-02-07"],
  ["Sprint 3", "2027-02-08", "2027-02-21"],
  ["Sprint 4", "2027-02-22", "2027-03-07"],
  ["Sprint 5", "2027-03-08", "2027-03-21"],
  ["Beta and UAT", "2027-03-22", "2027-04-04"],
  ["Release and reports", "2027-04-05", "2027-04-25"],
  ["Viva", "2027-04-26", "2027-05-16"],
];

/** Level 1: the major release. */
export const PROJECT = { id: "1.0", name: "PhotoSathi Web and Mobile Application, Version 1.0" };

/**
 * Level 2 epics, each with its level 3 work packages.
 * Work package fields:
 *   id, name, sprint (label), hours, moscow, covers (requirement IDs),
 *   dod (Definition of Done), start, end, who, after?, crit?, deadline?
 * `deadline` puts a hollow diamond at the end of the bar on the Gantt chart.
 */
export const EPICS = [
  {
    id: "1.1", name: "Initiation and Product Backlog", short: "Initiation and\nProduct Backlog",
    packages: [
      { id: "1.1.1", name: "Project charter and scope statement", sprint: "Initiation", hours: 12, moscow: "Must", covers: "Scope",
        dod: "Aim, objectives, scope and Won't list agreed with the supervisor", start: "2026-11-09", end: "2026-11-22", who: "D S", crit: true },
      { id: "1.1.2", name: "Requirements table and user stories", sprint: "Initiation", hours: 16, moscow: "Must", covers: "F1 to F10, NFR",
        dod: "Every requirement written as a user story with an acceptance check and a MoSCoW priority", start: "2026-11-23", end: "2026-12-06", who: "D", after: ["1.1.1"], crit: true },
      { id: "1.1.3", name: "Competitor analysis", sprint: "Initiation", hours: 10, moscow: "Must", covers: "Research",
        dod: "Four competitors rated on the six BDC criteria, with strengths and weaknesses", start: "2026-11-23", end: "2026-12-06", who: "D", after: ["1.1.1"] },
      { id: "1.1.4", name: "Risk register and estimates", sprint: "Initiation", hours: 8, moscow: "Must", covers: "Risk, cost",
        dod: "Each risk scored with a mitigation, time estimated per sprint, budget of NPR 0 confirmed", start: "2026-12-07", end: "2026-12-13", who: "D", after: ["1.1.2"] },
      { id: "1.1.5", name: "Survey and interview data", sprint: "Initiation", hours: 20, moscow: "Must", covers: "H1 to H7",
        dod: "Questionnaire piloted, responses collected with consent and stored without names", start: "2026-12-14", end: "2027-01-03", who: "D R", after: ["1.1.2"], crit: true },
      { id: "1.1.6", name: "Literature review", sprint: "Initiation", hours: 20, moscow: "Must", covers: "Research",
        dod: "Books and journal papers summarised and cited in the interim report", start: "2026-12-14", end: "2027-01-15", who: "D" },
      { id: "1.1.7", name: "Prioritised product backlog", sprint: "Sprint 0", hours: 6, moscow: "Must", covers: "Backlog",
        dod: "Survey findings applied, stories ordered by MoSCoW on Trello, signed off by the supervisor", start: "2027-01-04", end: "2027-01-10", who: "D S", after: ["1.1.5"], crit: true },
    ],
  },
  {
    id: "1.2", name: "Sprint 0: Design and Set-up", short: "Sprint 0:\nDesign and Set-up",
    packages: [
      { id: "1.2.1", name: "Web and mobile wireframes", sprint: "Sprint 0", hours: 10, moscow: "Must", covers: "Usability",
        dod: "Every Must screen drawn for the website and the app, reviewed by the supervisor", start: "2026-12-28", end: "2027-01-03", who: "D", after: ["1.1.2"] },
      { id: "1.2.2", name: "Database schema (ER diagrams)", sprint: "Sprint 0", hours: 8, moscow: "Must", covers: "F1 to F10",
        dod: "Every entity, key and relationship needed by the Must stories drawn in crow's foot notation", start: "2026-12-28", end: "2027-01-03", who: "D", after: ["1.1.2"] },
      { id: "1.2.3", name: "API specification", sprint: "Sprint 0", hours: 8, moscow: "Must", covers: "F1 to F10",
        dod: "REST endpoints and WebSocket events listed with method, role and response", start: "2027-01-04", end: "2027-01-10", who: "D", after: ["1.2.2"] },
      { id: "1.2.4", name: "UML and architecture diagrams", sprint: "Sprint 0", hours: 8, moscow: "Must", covers: "Design",
        dod: "Use case, activity and architecture diagrams match the backlog", start: "2026-12-28", end: "2027-01-06", who: "D", after: ["1.1.2"] },
      { id: "1.2.5", name: "Repository, CI and Docker set-up", sprint: "Sprint 0", hours: 10, moscow: "Must", covers: "Reliability",
        dod: "New repository builds in Docker and GitHub Actions runs a first test on every push", start: "2027-01-04", end: "2027-01-10", who: "D" },
    ],
  },
  {
    id: "1.3", name: "Sprint 1: Accounts and Creator Profiles", short: "Sprint 1: Accounts\nand Creator Profiles",
    packages: [
      { id: "1.3.1", name: "Accounts, roles and sign-in", sprint: "Sprint 1", hours: 24, moscow: "Must", covers: "F1, Security",
        dod: "Email and Google sign-in work on web and app, email verified before booking, wrong role refused", start: "2027-01-11", end: "2027-01-16", who: "D", after: ["1.1.7", "1.2.3"], crit: true },
      { id: "1.3.2", name: "Creator profiles, portfolios and NPR packages", sprint: "Sprint 1", hours: 24, moscow: "Must", covers: "F2",
        dod: "Creators edit profile, albums and packages in NPR on web and app, shown in the Sprint 1 review", start: "2027-01-17", end: "2027-01-21", who: "D", after: ["1.3.1"], crit: true },
      { id: "1.3.3", name: "Photo upload pipeline", sprint: "Sprint 1", hours: 12, moscow: "Must", covers: "F2, Privacy",
        dod: "Uploads converted to WebP with location data removed, size limit tested", start: "2027-01-22", end: "2027-01-24", who: "D S", after: ["1.3.2"], crit: true },
    ],
  },
  {
    id: "1.4", name: "Sprint 2: Discovery and Booking", short: "Sprint 2: Discovery\nand Booking",
    packages: [
      { id: "1.4.1", name: "Search and filters", sprint: "Sprint 2", hours: 20, moscow: "Must", covers: "F3, Localisation",
        dod: "Filters by shoot type, district (all 77), budget, rating and free date return correct results, Nepali-script search works", start: "2027-01-25", end: "2027-01-29", who: "D", after: ["1.3.3"], crit: true },
      { id: "1.4.2", name: "Availability calendar", sprint: "Sprint 2", hours: 12, moscow: "Must", covers: "F2, F4",
        dod: "Creators mark busy days, dates show in AD and Bikram Sambat", start: "2027-01-30", end: "2027-02-01", who: "D", after: ["1.4.1"], crit: true },
      { id: "1.4.3", name: "Booking requests and counter-offers", sprint: "Sprint 2", hours: 28, moscow: "Must", covers: "F4",
        dod: "Every status change follows the state machine, a booking on a busy day is refused by the API", start: "2027-02-02", end: "2027-02-07", who: "D S", after: ["1.4.2"], crit: true },
    ],
  },
  {
    id: "1.5", name: "Sprint 3: Chat, Delivery and Trust", short: "Sprint 3: Chat,\nDelivery and Trust",
    packages: [
      { id: "1.5.1", name: "Real-time one-to-one chat", sprint: "Sprint 3", hours: 20, moscow: "Must", covers: "F5",
        dod: "Messages arrive live over WebSocket and are stored, blocked users cannot send", start: "2027-02-08", end: "2027-02-11", who: "D", after: ["1.4.3"], crit: true },
      { id: "1.5.2", name: "Delivery links and payment records", sprint: "Sprint 3", hours: 14, moscow: "Must", covers: "F6",
        dod: "A payment counts only after the other side confirms it, delivery links saved per booking", start: "2027-02-12", end: "2027-02-14", who: "D", after: ["1.5.1"], crit: true },
      { id: "1.5.3", name: "Reviews from completed bookings", sprint: "Sprint 3", hours: 10, moscow: "Must", covers: "F7",
        dod: "Only a completed booking can be reviewed, reason of at least 30 characters, creator can reply", start: "2027-02-15", end: "2027-02-17", who: "D", after: ["1.5.2"], crit: true },
      { id: "1.5.4", name: "Admin area for verification and reports", sprint: "Sprint 3", hours: 16, moscow: "Must", covers: "F10, Security",
        dod: "Only admin accounts with a one-time code reach the area, creators verified and reports handled", start: "2027-02-18", end: "2027-02-21", who: "D S", after: ["1.5.3"], crit: true },
    ],
  },
  {
    id: "1.6", name: "Sprints 4 and 5: Studios, Influencers and Optional CRM", short: "Sprints 4 and 5:\nStudios, Influencers\nand Optional CRM", gantt: "Sprints 4 and 5: Studios, optional CRM",
    packages: [
      { id: "1.6.1", name: "Studio teams and freelancer hiring", sprint: "Sprint 4", hours: 22, moscow: "Should", covers: "F8",
        dod: "Studios add members and hire freelancers, the freelancer never sees the client or crew costs", start: "2027-02-22", end: "2027-02-27", who: "D", after: ["1.5.4"], crit: true },
      { id: "1.6.2", name: "Influencer listing with follower checks", sprint: "Sprint 4", hours: 10, moscow: "Could", covers: "F10",
        dod: "Influencers listed with follower counts checked by an admin", start: "2027-02-28", end: "2027-03-02", who: "D", after: ["1.6.1"] },
      { id: "1.6.3", name: "Notifications", sprint: "Sprint 4", hours: 10, moscow: "Should", covers: "F4, F5",
        dod: "Booking, message and review events notify the right user by email and in the app", start: "2027-03-03", end: "2027-03-04", who: "D", after: ["1.5.4"] },
      { id: "1.6.4", name: "Creator comparison view", sprint: "Sprint 4", hours: 6, moscow: "Could", covers: "F3",
        dod: "Two creators compared side by side on price, rating and packages", start: "2027-03-05", end: "2027-03-07", who: "D", after: ["1.4.1"] },
      { id: "1.6.5", name: "Deliverables checklist", sprint: "Sprint 4", hours: 6, moscow: "Should", covers: "F6",
        dod: "Both sides tick agreed deliverables, and the booking shows what is still due", start: "2027-03-05", end: "2027-03-07", who: "D", after: ["1.5.2"] },
      { id: "1.6.6", name: "Survey-driven backlog changes", sprint: "Sprint 5", hours: 16, moscow: "Should", covers: "H1 to H7",
        dod: "Each change the survey asked for built or recorded as rejected with a reason", start: "2027-03-08", end: "2027-03-11", who: "D S", after: ["1.6.1"], crit: true },
      { id: "1.6.7", name: "CRM with quotes, invoices and insights", sprint: "Sprint 5", hours: 14, moscow: "Could", covers: "F9",
        dod: "Quotes and invoices export as PDF, CSV exports cannot run formulas", start: "2027-03-12", end: "2027-03-15", who: "D", after: ["1.6.6"] },
      { id: "1.6.8", name: "Team projects, group chat and assistant", sprint: "Sprint 5", hours: 12, moscow: "Could", covers: "F5, F8",
        dod: "Project teams share a group chat, rules-based assistant answers common questions", start: "2027-03-16", end: "2027-03-18", who: "D", after: ["1.6.7"] },
    ],
  },
  {
    id: "1.7", name: "Integration and Quality Assurance", short: "Integration and\nQuality Assurance",
    packages: [
      { id: "1.7.1", name: "Automated test suite in CI", sprint: "Sprints 1 to 5", hours: 30, moscow: "Must", covers: "Reliability",
        dod: "Unit and API tests for every story run on every push and pass before any merge", start: "2027-01-11", end: "2027-03-21", who: "D", after: ["1.2.5"] },
      { id: "1.7.2", name: "Real-device mobile test report", sprint: "Sprint 4", hours: 8, moscow: "Must", covers: "Compatibility",
        dod: "Every Must flow passes on an Android phone and an iPhone through Expo", start: "2027-03-01", end: "2027-03-07", who: "D", after: ["1.5.4"] },
      { id: "1.7.3", name: "Accessibility and browser check", sprint: "Sprint 5", hours: 6, moscow: "Should", covers: "Accessibility, Compatibility",
        dod: "Colour pairs pass WCAG AA by script, pages work in Chrome, Edge, Firefox, Safari and at 360 px", start: "2027-03-08", end: "2027-03-14", who: "D" },
      { id: "1.7.4", name: "Security review and attack tests", sprint: "Sprint 5", hours: 10, moscow: "Must", covers: "Security",
        dod: "OWASP checklist passed, rate limits and role checks tested, attack tests kept in CI", start: "2027-03-15", end: "2027-03-21", who: "D", after: ["1.6.6"], crit: true },
      { id: "1.7.5", name: "Performance test report", sprint: "Sprint 5", hours: 6, moscow: "Should", covers: "Performance",
        dod: "Search API under 500 ms at the 95th percentile on seeded test data", start: "2027-03-19", end: "2027-03-21", who: "D", after: ["1.4.1"] },
      { id: "1.7.6", name: "Beta, usability test and UAT report", sprint: "Beta and UAT", hours: 24, moscow: "Must", covers: "Usability, all Must",
        dod: "5 to 8 users, task success of 80% or more, mean SUS of 68 or more, every Must rated 3 or more", start: "2027-03-22", end: "2027-04-04", who: "D U", after: ["1.7.4"], crit: true },
    ],
  },
  {
    id: "1.8", name: "Deployment and Release", short: "Deployment\nand Release",
    packages: [
      { id: "1.8.1", name: "Production server", sprint: "Release", hours: 8, moscow: "Must", covers: "Security, Reliability",
        dod: "Docker, Nginx and HTTPS running, scheduled database backups restored once as a test", start: "2027-04-05", end: "2027-04-08", who: "D", after: ["1.7.6"] },
      { id: "1.8.2", name: "Android and iOS test builds", sprint: "Release", hours: 6, moscow: "Must", covers: "Compatibility",
        dod: "Expo builds installed by testers on both platforms against the live API", start: "2027-04-09", end: "2027-04-10", who: "D", after: ["1.8.1"] },
      { id: "1.8.3", name: "Version 1.0 release", sprint: "Release", hours: 2, moscow: "Must", covers: "All Must",
        dod: "Release tagged in Git with notes, live address shared with the supervisor", start: "2027-04-11", end: "2027-04-11", who: "D S", after: ["1.8.2"] },
      { id: "1.8.4", name: "Monitoring and bug-fix log (buffer)", sprint: "Release", hours: 10, moscow: "Must", covers: "Reliability",
        dod: "Errors watched daily, every defect found fixed or logged with a reason", start: "2027-04-12", end: "2027-04-21", who: "D", after: ["1.8.3"] },
    ],
  },
  {
    id: "1.9", name: "Documentation and Handover", short: "Documentation\nand Handover",
    packages: [
      { id: "1.9.1", name: "Project proposal", sprint: "Initiation", hours: 30, moscow: "Must", covers: "Deadline",
        dod: "Submitted by 23 December 2026 within the word limit", start: "2026-11-24", end: "2026-12-23", who: "D S", deadline: "Proposal due" },
      { id: "1.9.2", name: "Interim report", sprint: "Sprint 0 to 1", hours: 25, moscow: "Must", covers: "Deadline",
        dod: "3,500 words submitted by 17 January 2027", start: "2026-12-28", end: "2027-01-17", who: "D S", deadline: "Interim due" },
      { id: "1.9.3", name: "User, developer and API guides", sprint: "Beta to release", hours: 20, moscow: "Must", covers: "Maintainability",
        dod: "Guides tested by one new reader, every file, class and function documented", start: "2027-03-22", end: "2027-04-18", who: "D" },
      { id: "1.9.4", name: "Log and artefacts submission", sprint: "Release", hours: 4, moscow: "Must", covers: "Deadline",
        dod: "Signed logbook, source code and builds submitted by 23 April 2027", start: "2027-04-22", end: "2027-04-23", who: "D S", after: ["1.8.4", "1.9.3"], deadline: "Artefacts due" },
      { id: "1.9.5", name: "Final report", sprint: "Release", hours: 40, moscow: "Must", covers: "Deadline",
        dod: "8,000 words with test evidence, submitted by 25 April 2027", start: "2027-04-05", end: "2027-04-25", who: "D S", after: ["1.7.6"], crit: true, deadline: "Final report due" },
      { id: "1.9.6", name: "Viva presentation and demo", sprint: "Viva", hours: 12, moscow: "Must", covers: "Deadline",
        dod: "Slides and a live demo rehearsed for the viva in about week 27", start: "2027-04-26", end: "2027-05-09", who: "D", after: ["1.9.5"], crit: true },
    ],
  },
  {
    id: "1.10", name: "Scrum Management", short: "Scrum\nManagement",
    packages: [
      { id: "1.10.1", name: "Product and sprint backlogs on Trello", sprint: "All sprints", hours: 12, moscow: "Must", covers: "Scrum",
        dod: "Each sprint planned from the top of the backlog, board up to date at every review", start: "2026-11-23", end: "2027-03-21", who: "D" },
      { id: "1.10.2", name: "Sprint reviews and signed meeting logbook", sprint: "All sprints", hours: 26, moscow: "Must", covers: "Scrum",
        dod: "Weekly supervisor meeting held, increment shown, logbook signed", start: "2026-11-15", end: "2027-05-02", who: "D S", weekly: true },
      { id: "1.10.3", name: "Daily log and decision log", sprint: "All sprints", hours: 10, moscow: "Must", covers: "Maintainability",
        dod: "Daily progress noted, every design decision dated with its reason at each retrospective", start: "2027-01-11", end: "2027-04-25", who: "D" },
    ],
  },
];

/**
 * Milestones: solid diamonds on the Gantt chart and rows of the proposal's
 * milestone table. Week numbers are worked out from START. The seven
 * milestones and their names follow the module's FYP 2026 report
 * structure (section 7, Milestones Listing). The app is not released to
 * the stores (a Won't requirement), so milestone 6 is test builds.
 */
export const MILESTONES = [
  { id: "M1", name: "Internal charter and draft requirements agreed", date: "2026-12-06", evidence: "Supervisor-agreed charter, draft requirements table" },
  { id: "M2", name: "UI/UX design and API specification complete", date: "2027-01-10", evidence: "Wireframes, ER schema, API list" },
  { id: "M3", name: "Core development phase completion", date: "2027-03-07", evidence: "Must and Should features on web and app" },
  { id: "M4", name: "Alpha testing and bug fixes", date: "2027-03-21", evidence: "Security review, code freeze" },
  { id: "M5", name: "Beta release and user testing", date: "2027-04-04", evidence: "SUS scores, UAT report" },
  { id: "M6", name: "Final deployment and app test builds", date: "2027-04-11", evidence: "Live HTTPS address, Expo builds" },
  { id: "M7", name: "Project documentation completion", date: "2027-04-25", evidence: "Guides and final report submitted" },
];

/** Project week of a date: week 1 starts on START. */
export function weekOf(iso) {
  return Math.floor((new Date(iso) - new Date(START)) / 86400000 / 7) + 1;
}

/** Every work package in WBS order. */
export const PACKAGES = EPICS.flatMap((e) => e.packages);
