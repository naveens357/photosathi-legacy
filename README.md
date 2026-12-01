# PhotoSathi

> **North star:** Clients in Nepal can find, compare, message and hire photographers and cinematographers by shoot type, NPR rate and date, and trust them because every review comes from a real, completed booking.

If a task, feature or idea doesn't serve that sentence, it waits for "Future work".

| | |
|---|---|
| **Project type** | Final Year Project, CS6P05NI, Islington College (London Metropolitan University) |
| **Author** | Veen (Naveen Subedi). The report, research and decisions are his. |
| **Full plan** | [PhotoSathi — FYP Project Plan](https://claude.ai/artifact/BFhT5bqNHZW5GSiqzmZV61) |
| **Started** | 28 Oct 2026 |

---

## 1. How we use this file

- **Read it at the start of every work session**, whoever starts it (Veen or Claude).
- **Every decision that changes how something is built goes in the [Decision log](#5-decision-log)**, with its date and reason. The same entries become evidence for the interim report, the final report and the viva ("why did you do it this way?").
- **Status lives in [Progress](#8-progress).** Tick items off; don't delete them.
- This file is not the report. The report is written by Veen in his own words.

---

## 2. Guardrails (things we agreed not to do)

1. **Build the MVP first, then everything else.** Only the "Must" features below get built before the interim report. Nothing new gets added in the final phase (college rule).
2. **The approved topic and objectives don't change.** If one has to change, log the reason in the decision log the same day. The final report must explain it.
3. **One backend, written once.** All business rules (who can book, review, see what) live in the Django API, never in the web or mobile front end.
4. **No paid infrastructure for the MVP.** Free tiers and the server's own disk only.
5. **Research and report keep pace with the code.** Every sprint produces evidence: commits, screenshots, test results and a signed supervisor log.
6. **Commit little and often.** GitHub and Trello are mandatory, and irregular development is flagged.

---

## 3. Scope

### MVP: must ship (Phase 1)
- [x] Sign-up and login (email + password, Google Sign-In), with role chosen at sign-up: **Creator** or **Client**. Plus an **Admin** role. *(Google Sign-In switches on once a Google client ID is added to `.env`, D-030.)*
- [x] Creator profile: bio, location (district/city), specialisations, gear, languages.
- [x] Portfolio albums by shoot type, with **photo uploads compressed on the server** and video as YouTube/Vimeo embeds.
- [x] Packages and rates in NPR (hour / day / package).
- [x] Search and filter: category, location, budget, rating, photo vs video.
- [x] Real-time 1-to-1 chat.
- [x] Booking flow: request → accept / decline / counter → confirmed → delivered → completed.
- [x] Delivery of finished work as a **Google Drive / Dropbox / OneDrive link on the booking**.
- [x] Reviews: 1–5 stars plus a **compulsory written reason**, only after a completed booking.
- [x] Admin: creator verification, reports, category management.

*Added to the MVP on 28 Oct 2026 (D-024); agreed with the supervisor on 23 Nov 2026 (D-080):*
- [x] **Photo studios**: a studio profile type with a business name, its team (invited creators who accept, or people listed with a link), and studio ratings through normal reviews (D-025).
- [x] **Studios hire freelancers** through the normal booking flow, linked to the client job they're for (D-025).
- [x] **Payment records** on every booking, recorded by one side and confirmed by the other; no money moves through PhotoSathi (D-026).
- [x] **Deliverables checklist** with progress, review and change requests (D-026).
- [x] **Business insights**: booked vs received, money owed in and out, job margins after crew, price check, CSV export (D-027).

*Added to the MVP on 29 Oct 2026 at Veen's request (D-035, D-036):*
- [x] **Compare two creators** side by side: price, rating, services, packages, portfolio and team (D-035).
- [x] **Floating chat box** on every page, with a rule-based **PhotoSathi Helper** that answers common questions and finds creators (D-036).

*Added on 29 Oct 2026 when Veen asked to finish the product (D-037 to D-041):*
- [x] **Availability calendar** with no double-booking (D-037).
- [x] **Saved creators** on the account, shared by website and app (D-038).
- [x] **Profile pictures and studio logos**, with Google photos reused at sign-in (D-041).

*Added on 29 Oct 2026 at Veen's request (D-043, D-044); agreed with the supervisor on 23 Nov 2026 (D-080):*
- [x] **Content creators, influencers and editors** as creator services, with social links and self-reported followers (D-043).
- [x] **Projects**: hire a team (content creator, photographer, videographer, editor) into one brief, with a live **group chat** for everyone confirmed (D-044).
- [x] **Required profile setup**: professionals are hidden until their profile is complete, with a checklist on website and app (D-045).

*Built from 30 Oct to 23 Nov 2026; agreed with the supervisor on 23 Nov 2026 with everything above (D-080):*
- [x] **Accounts and safety**: email verification and password reset (D-053), admin two-step login and chat blocking (D-059), password change and Argon2id hashing (D-071).
- [x] **In-app notifications** and hourly booking reminders (D-060, D-062).
- [x] **Nepali dates and availability**: Bikram Sambat dates, "free on" search, bookings of several days and a Who's free page (D-061, D-068).
- [x] **Booking extras**: review replies and part ratings, cancellation policies, price requests to several creators (D-062, D-063).
- [x] **Influencers and businesses**: niches, reels, an Influencers page, the 5,000-follower rule and checks, drone pilots, studio maps (D-070, D-072, D-073).
- [x] **Assistant**: plain-language search, recommendations and a project team matcher (D-077).
- [x] **Business manager**: jobs including outside shoots, team roles and tasks, money and profit, staff pay and payroll, stock (D-078).
- [x] **CRM**: client list, follow-ups, quotes and invoices as PDFs, automatic follow-ups (D-079).
- [x] **Look, speed and reliability** work along the way (D-054 to D-058, D-064 to D-067, D-069, D-074 to D-076).

### Should (Phase 2, if time allows)
~~Availability calendar~~ (built, D-037) · ~~notifications~~ (built in-app, D-060; push/email later) · editing-services listings · creator dashboard.

### Could (Phase 2, documented, maybe a demo)
~~Favourites~~ (built, D-038) · ~~compare~~ (moved to the MVP, D-035) · Khalti/eSewa **sandbox** deposits · off-season deals.

### Future work (Phase 3, written up, not built)
~~Brand briefs~~ (built as projects, D-044) · ~~crew hiring~~ (moved to the MVP for studios, D-024) · ~~influencer collaborations~~ (built, D-043, D-044) · ~~recommendations~~ (built, D-077).

---

## 4. Tech stack

| Layer | Choice |
|---|---|
| Backend API | Django + Django REST Framework |
| Real-time chat | Django Channels + Redis |
| Database | PostgreSQL (with its built-in full-text search) |
| Web | Next.js (React) + Tailwind CSS + shadcn/ui |
| Mobile | React Native + Expo |
| Auth | JWT (SimpleJWT) in httpOnly cookies + Google Sign-In (google-auth) |
| Images | Pillow → WebP, stored on the server SSD |
| Dev and deploy | Docker Compose (dev and production), Nginx, Uvicorn (D-052), GitHub Actions CI |
| Project management | GitHub + Trello (mandatory) |

The reasons for each choice are in the decision log.

---

## 5. Decision log

Format: **ID · date · decision.** Then *Why*, and the *Alternatives* we rejected. Newest at the bottom. Never edit an old entry: add a new one that supersedes it.

**D-001 · 2026-10-28 · One Django REST API serves both the website and the mobile app.**
*Why:* business rules are written and tested once, and the two front ends stay thin. *Alternatives:* separate backends (double the work); Firebase (vendor lock-in, weak relational queries for bookings).

**D-002 · 2026-10-28 · Django + DRF for the backend.**
*Why:* Veen already built a Django app (Alpha Lubricant stock tracker). The built-in admin, auth and ORM save weeks. *Alternatives:* Node/Express (new learning curve, no free admin panel).

**D-003 · 2026-10-28 · PostgreSQL, with its full-text search for creator search.**
*Why:* the data is relational (users → bookings → reviews), and built-in search avoids running Elasticsearch. *Alternatives:* MongoDB (poor fit for relational data); Elasticsearch (overkill at FYP scale).

**D-004 · 2026-10-28 · Next.js for the web, React Native (Expo) for mobile.**
*Why:* one language (TypeScript/React) across both front ends. Next.js server-renders public portfolio pages so they are indexed by search engines. *Alternatives:* Flutter (a second language, Dart).

**D-005 · 2026-10-28 · No paid cloud media storage (no AWS S3/CloudFront) for now.**
*Why:* keep costs at zero for the FYP. Storage is behind Django's storage API, so a cloud bucket can be swapped in later without changing any other code. *Supersedes:* the first draft of the plan, which used S3 + CloudFront.

**D-006 · 2026-10-28 · Creators upload portfolio photos, and the server compresses them.**
*Why:* a portfolio must load fast on mobile data in Nepal yet still look professional.
*Rules:*
- Accept JPEG, PNG and WebP, up to 25 MB.
- Convert to **WebP, quality ~82, long edge max 2048 px** for the display copy, plus a **400 px thumbnail** for grids.
- Fix the rotation from the EXIF data, then **strip GPS data** to protect location privacy.
- Original files are not kept; creators keep their own originals.

*Alternatives:* storing originals (fills the disk fast); client-side compression only (can't be trusted).

**D-007 · 2026-10-28 · External cloud links are for *delivering finished work to clients*, not for portfolios.**
*Why:* after a shoot, the creator shares the final photos/videos through Google Drive, Dropbox or OneDrive, so the client never has to collect files in person. The link is attached to the booking (`delivery_link`). It moves the booking from *confirmed* to *delivered*. The client confirms receipt to move it to *completed*.

**D-008 · 2026-10-28 · Portfolio videos are YouTube/Vimeo embeds, not uploads.**
*Why:* video files would fill the SSD quickly, and those platforms already handle streaming. *Alternatives:* self-hosted video (storage and transcoding cost).

**D-009 · 2026-10-28 · Reviews only after a completed booking; written reason compulsory (minimum 30 characters).**
*Why:* prevents fake reviews and gives future clients useful detail. This is the platform's main trust feature.

**D-010 · 2026-10-28 · Payments are sandbox-only (Khalti/eSewa test APIs) and Phase 2.**
*Why:* live gateway approval is outside FYP control. The MVP works without payments.

**D-011 · 2026-10-28 · Agile Scrum, 2-week sprints, Trello board plus GitHub.**
*Why:* requirements will shift after the survey and supervisor feedback, and each sprint gives a demo for the weekly log. *Alternatives:* Waterfall (locks requirements too early). Still to confirm with the supervisor.

**D-012 · 2026-10-28 · PROPOSED: the mobile app is client-focused; creators manage portfolios on the web.** *(Rejected on 29 Oct 2026, see D-032.)*
*Why:* cuts the mobile workload roughly in half. Uploading and arranging albums is easier on a laptop. *Status:* not yet confirmed by Veen. Decide before the proposal is submitted.

**D-013 · 2026-10-28 · One custom `User` model: email login, single `role` field (client / creator / admin).**
*Why:* Django cannot swap its user model after the first migration, so it is set up on day one. One table with a role keeps login, JWT and permissions identical for everyone; role-specific data (creator bio, gear, packages) goes in separate tables in the `creators` app. Emails are stored lower-case so `Ram@x.com` and `ram@x.com` can't become two accounts. *Security:* public sign-up only accepts Client or Creator; Admins come from `createsuperuser` or an existing admin, and `/me/` can never change a role. *Alternatives:* separate Client/Creator user tables (duplicated auth logic); Django Groups for roles (a user could hold several, which the booking rules don't want).

**D-014 · 2026-10-28 · Development runs in Docker Compose (PostgreSQL 16 + Django), and tests run against PostgreSQL, not SQLite.**
*Why:* every machine (Veen's laptop, CI, the server) gets the same versions with one command, and tests exercise the same database features (constraints, full-text search, D-003) as production. Secrets live in `.env`, which is never committed. Redis joins the stack in Sprint 3 with chat. *Alternatives:* local Python install (versions drift; Python isn't even installed on the dev PC); SQLite for tests (faster, but hides Postgres-only behaviour).

**D-015 · 2026-10-28 · Creator location and languages use fixed lists; shoot categories are a table admins manage.**
*Why:* search filters by district, and free text would split one place into many spellings ("Kathmandu", "KTM"), hiding creators from clients. So district is one of Nepal's 77 districts (grouped by the 7 provinces), city stays free text, and languages come from a fixed list stored in a Postgres array. Categories (Wedding, Bratabandha, Product…) are a database table seeded with a starting set, so admins can add or hide one without a code change (README §3, category management). The creator profile is a separate table from `User` (D-013) and is created empty the first time a creator opens it, so sign-up stays one step. *Alternatives:* free-text location (breaks filtering); a Language table (more joins for a list that rarely changes); hard-coded categories (every change needs a deploy).

**D-016 · 2026-10-28 · Portfolio = albums of photos and video links; photos are compressed during the upload request.**
*Why:* an album per shoot type matches how clients browse ("show me their weddings"). Compression (D-006) runs inside the upload request with Pillow, which takes about a second per photo, so no background job queue (Celery) is needed at FYP scale. Files get random names, and deleting a photo also deletes its files so the SSD doesn't fill (D-005). *Alternatives:* a Celery worker for compression (another service to run and explain); keeping originals (D-006 rejects this).

**D-017 · 2026-10-28 · Search figures come from subqueries; text search uses PostgreSQL full-text search without an index for now.**
*Why:* each search card shows the starting price (cheapest active package), average rating and review count. Working these out with subqueries, not joins, stops a creator with many packages or reviews from being counted twice. Reviews store `creator` directly so ratings don't need a join through bookings. Full-text search covers name, bio, city, district, gear and specialisations; at FYP data sizes it needs no extra index (a GIN index can be added if it slows down). *Alternatives:* storing rating/price on the profile (fast, but must be kept in sync by hand); Elasticsearch (rejected in D-003).

**D-018 · 2026-10-28 · The booking flow is one state machine in `bookings/services.py`.**
*Why:* a single table of allowed moves (action, from-status, who may do it, to-status) is easy to test and to draw as a state diagram for the report. The API also returns the actions the viewer may take right now, so the web and mobile apps never copy the rules (Guardrail 3). Rules: the creator accepts, declines or counters a request; the client accepts or declines a counter; either side may cancel before delivery; delivery is only possible once the shoot date has passed; the client confirms receipt to complete. Status changes lock the booking row so two clicks at once can't both succeed. *Alternatives:* a status field each view changes freely (rules spread out, easy to break); a state-machine library (extra dependency for eight transitions).

**D-019 · 2026-10-28 · Chat uses Django Channels + Redis over WebSockets, with a REST fallback; clients start conversations.**
*Why:* live chat needs a server push. Channels keeps chat inside the same Django project and database (D-001). Browsers can't add headers to a WebSocket, so the JWT goes in the URL query (`?token=`) and is checked before the socket opens; anyone outside the conversation is refused. History and sending also work over REST, so a dropped socket loses nothing. Only clients can start a conversation, which stops creators cold-messaging clients. *Alternatives:* polling every few seconds (slow and wasteful on mobile data); Firebase (rejected in D-001).

**D-020 · 2026-10-28 · MVP admin work happens in the Django admin.**
*Why:* verifying creators, deactivating accounts, working through reports and managing categories are all covered by the built-in admin with a few custom actions, which saves weeks. Reports point at exactly one creator or review (checked by a database constraint). A custom admin dashboard can come in Phase 2 if testing shows it's needed. *Alternatives:* a custom admin UI in Next.js now (time better spent on client-facing features).

**D-021 · 2026-10-28 · The Next.js site calls the API directly with CORS; JWTs are kept in localStorage for the prototype.**
*Why:* calling the API directly keeps one clear boundary (browser → Django). CORS only allows the web app's own address. Public pages (home, creator profiles) are rendered on the server so search engines index them (D-004); signed-in pages are rendered in the browser. localStorage is the simplest token store but can be read by injected scripts, so **before deployment tokens move to httpOnly cookies** (logged as a security limitation for the report). UI components are hand-written in the shadcn/ui style with Tailwind; the shadcn/ui generator can replace them later. *Alternatives:* a Next.js proxy to the API (more moving parts); httpOnly cookies now (needs CSRF handling, planned before deployment).

**D-022 · 2026-10-28 · A `seed_demo` command creates demo data for demos and user testing.**
*Why:* supervisor demos and friend testing need realistic creators, portfolios, bookings in every status, reviews and chats without typing them in. Demo photos are drawn by code (no copyrighted images) and go through the real compression. Demo videos are open films from the Blender Foundation. All demo accounts use the `@photosathi.test` domain, which can never be a real email. *Alternatives:* a JSON fixture (can't create compressed images); manual entry (slow and inconsistent).

**D-023 · 2026-10-28 · The web UI follows the "PhotoSathi Design Best Practices Playbook" for design and typography only; its wider product ideas are not adopted.**
*Why:* the playbook gives a clear, testable quality bar for a trustworthy, photography-first marketplace. Adopted: an evergreen palette (`#176B55`) on soft white, replacing the earlier crimson; Inter for text, Manrope for headings and Noto Sans Devanagari for Nepali; a fixed type scale (16/24 px body, headings 30–36 px) and 4 px spacing rhythm; semantic colour tokens with a designed dark theme (light, dark or device setting, no white flash); one icon set (Lucide); 40 px touch targets, visible focus everywhere, field-level form errors, empty/loading/error states, confirmation dialogs that explain the impact, a mobile menu and a filter sheet on phones. Every colour pair is checked against WCAG AA by `npm run check:contrast`. Trust rules adopted too: a site-wide notice that the prototype uses demo data; "Verified" has a defined meaning (a PhotoSathi admin checked the creator's identity and portfolio) shown on the badge and profile; ratings always show with their review count; booking terms are shown before a client books. *Not adopted:* the playbook's product direction (campaign briefs, creative teams, influencers, payments, availability, earnings), because README §3 and Guardrails 1–2 keep the approved MVP scope; those stay Phase 2/3 or future work. *Alternatives:* keeping the first prototype's ad-hoc styling (inconsistent, no dark theme, untested contrast); a full component library such as MUI (heavier, harder to make look photography-first).

**D-024 · 2026-10-28 · Scope change: studios, freelancer hiring, payment records, deliverables and insights join the MVP.**
*Why:* Veen wants PhotoSathi to serve established photo studios as well as freelancers: studios show their team, hire freelancers for big jobs, and track what clients and freelancers have paid and how the work is going; everyone gets business insights. The proposal hasn't been submitted yet, so this is the point to change scope. "Crew hiring" moves from Future work into the MVP in its simplest form (a studio books a freelancer). Payments stay records only: D-010 (no live payment gateway) still holds. *Risk:* more to build and test before the interim report; the backend and web versions are built and tested. **Needs the supervisor's agreement; record the answer here.** *Alternatives:* keep these for Phase 2/3 (smaller MVP, but doesn't match the intended product).

**D-025 · 2026-10-28 · A studio is a creator profile with `kind="studio"`; teams use invitations; studios hire through normal bookings.**
*Why:* a studio needs everything a creator has (portfolio, packages, search, bookings, chat, reviews), so making it a creator type reuses all of it and studio ratings come for free. A studio's business name is shown instead of the owner's name. Team members on PhotoSathi must accept an invitation before they appear publicly, so a studio can't claim people who don't work with it; people not on PhotoSathi are listed by name with a link and labelled "not on PhotoSathi". A studio hires a freelancer with the same booking request a client uses, optionally linked to its client job (`for_booking`). Privacy: the client never sees the crew or crew costs; the freelancer never sees the studio's client. *Alternatives:* a separate Studio role (duplicates profile, search and review logic); free-text team lists (unverifiable); a job board where freelancers apply (more screens and states).

**D-026 · 2026-10-28 · Payments are shared records confirmed by the other side; deliverables are a checklist with review states.**
*Why:* PhotoSathi doesn't move money (D-010), but both sides need to agree on what has been paid. Either side records a payment (amount, cash/eSewa/Khalti/bank, date, note); it counts as agreed once the other side confirms it. Over-payment, future dates and payments before a price is agreed are refused, and confirmed records can't be deleted. Deliverables follow the playbook's states: the creator moves to do → in progress → ready for review; the hirer approves or asks for changes with a reason. The rules live in `bookings/progress.py`. *Alternatives:* Khalti/eSewa sandbox now (Phase 2 per D-010); free-text notes (no totals, nothing to confirm).

**D-027 · 2026-10-28 · Insights are computed from the user's own records, and each figure says what it counts.**
*Why:* creators and studios want to see how their business is doing, but invented or unexplained numbers would break the playbook's trust rules. Every figure is explained (booked by shoot month, received by payment date, balances, acceptance rate, job margin after crew, price against the median of at least 3 similar packages). The payment ledger exports as CSV for a spreadsheet or accountant. Chart colours were checked with a colour-blind validator; the chart has a legend, tooltips and a table view. *Alternatives:* a charting library (heavier, harder to theme); no insights (less useful for businesses).

**D-028 · 2026-10-28 · Marketplace-style header, home page and footer, studied from Fiverr's landing page but not copied.**
*Why:* Veen asked for the familiar marketplace pattern: search in the header, a row of categories, a media-led hero with quick links, image tiles for popular categories, video, and a footer of link columns. Only the patterns were taken; the look, wording and all media are PhotoSathi's own (real portfolio work, counts from the database, no "trusted by" logos). The hero plays a video if `NEXT_PUBLIC_HERO_VIDEO_URL` is set, otherwise fades real photos, always with a Pause button and no motion for reduced-motion users. *Alternatives:* copying the design closely (copyright and plagiarism risk, and it wouldn't be PhotoSathi's identity).

**D-029 · 2026-10-29 · The website keeps sign-in tokens in httpOnly cookies with CSRF protection. Supersedes the token-storage part of D-021.**
*Why:* tokens in localStorage could be read by any injected script; httpOnly cookies can't be read by scripts at all. Because browsers send cookies automatically, every cookie-authenticated POST/PATCH/DELETE (and sign-in itself) must pass Django's CSRF check: the page copies the readable `csrftoken` cookie into an `X-CSRFToken` header, which another site can't do. The refresh cookie is only sent to `/api/v1/auth/`. WebSockets authenticate with the same cookie. Apps and scripts still use Bearer tokens. *Alternatives:* keep localStorage (XSS risk); server sessions only (would need a second auth system for the mobile app).

**D-030 · 2026-10-29 · Google Sign-In uses Google's own button and server-side token verification.**
*Why:* the MVP lists Google Sign-In. The person types their Google password only on Google's page; Google returns a signed ID token, which the API verifies (signature, our client ID, expiry, verified email) with Google's `google-auth` library. First-time users choose client, creator or studio (never admin). An existing account with the same email signs in, since Google has confirmed the person owns that address. Switched off until `GOOGLE_CLIENT_ID` is set. *Alternatives:* django-allauth (heavier, built around server-rendered pages); a full OAuth redirect flow (more moving parts for the same result).

**D-031 · 2026-10-29 · Production runs as Docker Compose behind Nginx; GitHub Actions checks every push.**
*Why:* one command builds and starts the whole stack on any Linux server, with no paid cloud services (Guardrail 4). Nginx gives one public address, so cookies stay first-party and no CORS is needed: `/api`, `/admin` and `/ws` go to Django (Daphne, HTTP + WebSockets), `/static` and `/media` are served from disk, and everything else goes to Next.js (standalone build). Images are slimmer and run as non-root users. HTTPS is terminated in front of Nginx. CI runs ruff, black, the migration check and the tests on PostgreSQL, plus ESLint, TypeScript, Prettier, the contrast check and a production build for the website. *Alternatives:* a PaaS such as Render (paid tiers, less control); no CI (the college marks irregular, untested development).

**D-032 · 2026-10-29 · D-012 rejected: the mobile app serves clients, creators and studios.**
*Why:* Veen decided the phone app should do everything the website does for every role, since many creators in Nepal work mainly from their phones. Built with Expo (React Native) and Expo Router (D-004), in `mobile/`. It calls the same API (D-001), so every business rule stays in Django. Because a phone app has no browser cookies, it uses the app route of D-029: tokens from `/auth/token/` sent as a Bearer header and kept in the phone's encrypted storage (Keychain/Keystore via expo-secure-store); chat passes the token in the WebSocket URL. Photos are picked from the camera roll and compressed by the server as on the web (D-006). Colours and type sizes copy the website's tokens (D-023). Admin work stays in the Django admin. *Supersedes:* D-012 (client-only mobile app). *Alternatives:* client-only app (D-012, less work but excludes creators who only have a phone); Flutter (a second language, rejected in D-004).

**D-033 · 2026-10-29 · Design modernised after Fiverr, Upwork and Lifted; Geist and Fragment Mono replace Inter and Manrope.**
*Why:* Veen asked for a more modern look, using fiverr.com, upwork.com and go-lifted.com as references. Their typefaces (Macan, Domaine Display, Neue Montreal) are paid licences, so PhotoSathi uses free look-alikes from Google Fonts: **Geist** for text and headings (a neo-grotesk close to Neue Montreal) and **Fragment Mono** for small uppercase labels (the same mono Lifted uses); Noto Sans Devanagari stays for Nepali. The patterns adopted are generic ones these sites share, rebuilt with our own tokens: pill-shaped buttons with a near-black "dark" variant, a pill search bar with a round submit button, a taller blurred navbar, a dark rounded footer panel and call-to-action band with a bright mint button, mono "eyebrow" labels above section headings, larger and tighter headings, and softer corners (10/16/24 px). The mobile app loads the same fonts (expo-font) and uses the same pill buttons and radii. No logos, wording, images or code were copied from the reference sites. The new dark-band colours are added to `npm run check:contrast` and pass WCAG AA. *Changes:* the font choice in D-023 (palette, type-scale rules and accessibility rules stay). *Alternatives:* buying the original fonts (cost, Guardrail 4); keeping Inter and Manrope (Veen wanted a closer match to the references); Inter Tight (less like Neue Montreal than Geist).

**D-034 · 2026-10-29 · Blue palette and Indeed-style buttons replace the green palette and pill buttons.**
*Why:* Veen felt the green palette looked unprofessional and asked for the look of Indeed, Upwork and Fiverr. Fiverr and Upwork are green and Indeed is blue; Veen chose Indeed's blue. The site now uses a white page, warm-grey neutrals, near-black text (#2D2D2D) and one strong blue (#004FCB) for actions, links and focus, with navy for the footer and call-to-action band. Buttons copy Indeed's style: 12 px corners, bold 16 px labels, solid blue primary, grey secondary and a blue outline variant. The header search becomes a square-cornered box with a blue Search button, and the current section is underlined in blue. The mobile app uses the same colours and buttons. Geist stays as the typeface (D-033). Every colour pair passes `npm run check:contrast` in light and dark. *Changes:* the evergreen colour in D-023 and the pill buttons in D-033. *Alternatives:* Upwork green (closest to the old palette, still read as "too green"); Fiverr green (white text on it fails contrast).

**D-035 · 2026-10-29 · Comparing two creators moves from "Could" into the MVP.**
*Why:* Veen asked for it; comparing is part of the north star ("find, compare, message and hire"). A Compare button on every creator card and profile adds the creator to a bar at the bottom of the screen; with two picked, `/compare` shows price, rating, type, location, services, shoot types, languages, packages, portfolio size, gear and (for studios) the team side by side. "Lower price" and "Higher rated" tags appear only when one creator is clearly ahead, and a rating only counts with reviews behind it. The page reads the public creator API, so no new backend rules were needed (D-001). Picks are kept in the browser (localStorage), not the account: it's a short-lived shortlist and works signed out. Limited to two, as Veen asked. *Alternatives:* saved comparisons on the account (needs new models; favourites stays Phase 2); up to four creators (wide tables don't fit phones).

**D-036 · 2026-10-29 · Floating chat box and a rule-based PhotoSathi Helper.**
*Why:* Veen asked for a message box like Facebook's and Instagram's and an assistant that helps users. A round chat button sits in the bottom-right corner of every page; it opens a small chat window (full screen on phones) with the person's conversations and the Helper, using the same REST and WebSocket chat as `/messages` (D-019). A profile's Message button now opens the chat in this window, so the client stays on the profile. The Helper is **not an AI model**: Veen chose a free rule-based helper because Guardrail 4 rules out paid services. It matches the visitor's words against fixed topics (booking, payments, delivery, reviews, studios, comparing, joining, insights) and, for messages such as "wedding photographer in Pokhara under 60000", reads the shoot type, place and budget and runs a real search through the public API, so every creator it names exists. It is labelled "Automatic answers · not a person". *Alternatives:* Claude or another LLM API (real conversation, but paid, Guardrail 4); a local model through Ollama (free but needs several GB of RAM and is slow on a laptop); only restyling `/messages` (no help while browsing).

**D-037 · 2026-10-29 · Availability calendar and no double-booking (Phase 2 item moved into scope).**
*Why:* Veen asked to complete the remaining work and chose the availability calendar. Creators mark busy days in My studio (website) or Account > Availability (app). A creator's profile shows the next months with unavailable days crossed out; busy marks and confirmed bookings look the same publicly, so clients' plans stay private. The API refuses a request for an unavailable day and stops a creator confirming two bookings on the same day (`bookings/availability.py`), so the rule holds for the website and the app alike (D-001). One job per day is a deliberate simplification: most Nepali wedding and event shoots take the whole day. *Alternatives:* time slots within a day (more realistic for short portrait sessions, but much more UI for little gain at this scale); a warning instead of a refusal (still allows accidental double-booking); syncing with Google Calendar (OAuth scopes and a paid-tier risk, Guardrail 4).

**D-038 · 2026-10-29 · Saved creators (favourites) move into scope.**
*Why:* chosen by Veen with D-037. A heart on every creator card and profile saves the creator to the person's shortlist, listed on /saved (website) and Account > Saved creators (app). Saves are stored on the account (`Favourite` model, `/api/v1/favourites/`), so the same list shows on both front ends, unlike compare picks (D-035) which are short-lived and stay on the device. Deactivated creators drop off the list, and nobody can save their own profile. *Alternatives:* browser-only favourites (lost between devices); folders or notes on saved creators (more than the brief needs).

**D-039 · 2026-10-29 · No "prototype" wording in the finished product; the demo-data notice only appears in demo mode.**
*Why:* Veen asked for the final product rather than a prototype. The footer and app no longer say "prototype". The notice that the site shows made-up creators and reviews stays, reworded to "Demo data", but only when `NEXT_PUBLIC_DEMO_MODE` is "true" (local development, where `seed_demo` data is loaded); production builds leave it off (`DEMO_MODE` defaults to false in `docker-compose.prod.yml`). This keeps the playbook's honesty rule (D-023): fake content is never shown without a label. *Alternatives:* removing the notice everywhere (screenshots of demo creators could be mistaken for real ones).

**D-040 · 2026-10-29 · White background and black text by default.**
*Why:* Veen noticed that the reference sites use a white page with black text almost everywhere. The website now opens in the light theme unless the visitor picks dark (before, it followed the device's dark mode), and body text is near-black #111111 instead of dark grey. The phone app is always light. Dark mode stays available on the website as a choice. All colour pairs still pass `npm run check:contrast`. *Changes:* the "follow the device" default from D-023. *Alternatives:* removing dark mode (the playbook asks for a designed dark theme, so it stays as an option).

**D-041 · 2026-10-29 · Profile pictures, studio logos and Google photos.**
*Why:* Veen asked for studios to add logos, freelancers profile photos, clients their own photos, and Google sign-ins to reuse the Google photo. Every account has one picture (`User.avatar`): uploaded from Account (website or app) or My studio, then cropped to a 400 px square WebP with all metadata removed, through the same pipeline as portfolio photos (D-006). It shows on search cards, profiles, the compare page, the header and chats, with initials when there is none. On Google sign-in, someone without a picture gets their Google photo, downloaded once and stored like an upload, so visitors' browsers never load images from Google; only `https://*.googleusercontent.com` addresses are fetched (an SSRF guard), an uploaded picture is never replaced, and a failed download never blocks sign-in. *Alternatives:* linking straight to the Google photo URL (leaks visitors' IPs to Google and breaks when the URL changes); a separate logo field on studio profiles (two fields for one idea); Gravatar (another third party).

**D-042 · 2026-10-29 · Two-row header for signed-in people and a single theme button.**
*Why:* Veen spotted the header overlapping at about 1650 px: with search, six section links, the theme switch and the account in one row, the search box was squeezed to nothing and covered "Find creators", the name was cut off and "Log out" wrapped. Signed-in section links now have their own row under the top bar on large screens, as on Upwork, so the top row only holds logo, search, theme and account; small screens keep the Menu button. The header publishes its real height as the CSS variable `--header-h`, so sticky panels (search filters, profile sidebar) always sit just below it. At Veen's request the three-way light/dark/device switch became one button that shows a sun in light mode and a moon in dark mode and switches on click (light stays the default, D-040). Checked at 375, 1024, 1280, 1440, 1650 and 1920 px signed in and out: no overlaps, cut-off text or wrapping. *Changes:* the single-row header of D-028/D-033 and the device-setting option of D-023. *Alternatives:* icon-only section links (the playbook rules out unlabelled navigation); hiding the search when signed in (search is the main task).

**D-043 · 2026-10-29 · Content creators, influencers and editors join as creator services (scope change, Phase 3 item moved in).**
*Why:* Veen asked for businesses and people to hire content creators and influencers to shoot and post about their business, and to hire editors. This was "influencer collaborations" in Phase 3 future work, and D-023 had left the playbook's influencer ideas out; Veen chose to build it now (to be agreed with the supervisor, like D-024). Rather than new account types, any creator can now offer four services: photography, video, **content creation** (content creators and influencers) and **editing** (`CreatorProfile.offers_content`, `offers_editing`). Influencers add Instagram, TikTok and YouTube links (each checked to point at that site) and a follower count that is always labelled *self-reported*, because PhotoSathi can't verify it. Search filters by `service=content` and `service=editing`, and a "Social Media Content" shoot type was added. Booking, payments, deliverables, reviews, availability and compare all work unchanged because these are still creators. *Alternatives:* separate Influencer and Editor roles (duplicates profiles, search and booking logic, more screens); importing follower counts from Instagram/TikTok APIs (needs app review and tokens, can break, Guardrail 4).

**D-044 · 2026-10-29 · Projects: hire a team into one piece of work and plan it in a group chat.**
*Why:* Veen asked that a business can hire a content creator either alone or together with a photographer, videographer and editor from PhotoSathi, and that everyone can collaborate and text in a group. A **Project** (new `projects` app) holds the brief, shoot date, place and budget. The owner (a client or studio, D-025) hires each person with the **normal booking request**, which now carries `project` and `project_role` (content creator, photographer, videographer, editor, other), so prices, availability (D-037), payments, deliverables and reviews stay per booking and need no new rules. Once a booking is confirmed, that person joins the project's **group chat** with the owner and the rest of the team, live over WebSocket (`/ws/projects/<id>/`, same sign-in as D-019) with REST fallback and unread counts. Someone with a pending request can read the brief and team to decide, but not the chat. The team list shows names, roles and status, never prices, so hires don't see each other's fees. Strangers get 404. Only the owner edits, completes or cancels a project; a cancelled project takes no new messages or hires. *Alternatives:* free-form group chats without projects (no shared brief, nothing ties the hires together); one booking covering the whole team (breaks per-person prices, payments and reviews); a third-party chat such as WhatsApp groups (data leaves PhotoSathi, no link to the bookings).

**D-045 · 2026-10-29 · Professionals must finish their profile before they are listed; web addresses without https:// are accepted.**
*Why:* Veen wants photographers, studios, content creators and editors to fill in their details as soon as they create an account (by email or Google), and not to appear anywhere until they do. A profile is complete with a name (or studio name), a bio of at least 50 characters, a district, at least one shoot type, at least one package with a price, and at least one portfolio photo or video; a profile picture stays optional (D-041). `creators/setup.py` holds this rule twice so they always agree: `setup_missing()` for one profile's checklist (`GET /api/v1/creators/me/setup/`) and `listed()` as a database filter used by search, profiles, home tiles, featured videos, saved lists and booking. Until then the website sends the professional to My studio, and the app to a "Finish your profile" screen, both with a checklist that links to each step. Also, Veen's website "naveensubedi.com.np" was refused because the field needed `https://`; the API now adds `https://` to the website, social links and team links when it is missing, and the website's link fields no longer use the browser's strict URL input. *Alternatives:* letting incomplete profiles show with a warning (clients see empty profiles); a step-by-step wizard before the first page (more code; the checklist reuses the existing editors); requiring a profile picture too (Veen didn't ask for it, and it blocks people without a good photo ready).

**D-046 · 2026-10-29 · One git branch per task.**
*Why:* Veen asked for separate branches for different tasks, so the history shows each piece of work on its own and `main` only receives finished, tested work. Each task gets a branch named `feature/<short-name>` (or `fix/<short-name>`), commits follow the usual rules, and it is merged into `main` (or opened as a pull request) once checks pass. *Alternatives:* committing straight to `main` (what the project did until now: simpler, but unfinished work lands on `main`).

**D-047 · 2026-10-29 · Everyone lands on Find creators after logging in.**
*Why:* Veen wants the main search page to open after logging in, rather than My studio. Login, Google sign-in and sign-up now go to `/creators` for every role, unless a `?next=` page was requested. Professionals who haven't finished their profile are still sent on to the setup checklist (D-045), so the setup rule is unchanged. The app already opened Discover after sign-in. *Alternatives:* keeping My studio for professionals (what Veen asked to change).

**D-048 · 2026-10-29 · Real photos and films in the demo data; the photos stay out of git.**
*Why:* Veen added a `photos/` folder of his own galleries (pre-wedding, bridal, maternity, treks, bike races) and a quotation PDF from his studio, Vibeshots Nepal, to use in the product. `seed_demo --real-photos` maps gallery folders to demo creators (Aarav pre-wedding, Vibeshots bridal, Pema treks, Nisha maternity, Kabita and Rohan bike races), keeps each gallery's alt text as captions, and runs every photo through the normal WebP pipeline (D-006), first shrinking camera originals over the 25 MB upload limit to 3000 px. `photos/hero.jpg` became a 109 KB `web/public/hero.webp`, the first image of the home page hero. The studio gets its real films, gear, crew (Roshan Thapa, Naveen Subedi) and Instagram from the quotation. The folder holds several GB, so it is git-ignored and mounted read-only into the backend; without it the seed falls back to drawn pictures. *Alternatives:* committing the photos (GitHub refuses large files and the repo would balloon); Git LFS (paid storage beyond the free tier, Guardrail 4); stock photos (not real local work).

**D-049 · 2026-10-29 · Google Drive video links are accepted in portfolios.**
*Why:* most of Vibeshots Nepal's films are shared from Google Drive, as is common in Nepal. `video_embed_url()` now turns `drive.google.com/file/d/<id>/...` into Drive's embeddable player (`/preview`), alongside YouTube and Vimeo (D-008). The file must be shared with "anyone with the link", which the upload screens say. *Alternatives:* asking creators to re-upload to YouTube (extra work for them); hosting video files ourselves (storage and bandwidth costs, Guardrail 4).

**D-050 · 2026-10-30 · Every form has length, money and date limits.**
*Why:* a QA and security pass (Veen asked that people can't type unlimited text, and that 0, negative or silly numbers are refused) found the API accepted offers, counters, packages, payments and budgets up to the database limit, and dates up to the year 9999. A huge number gave a server error instead of a message. `config/limits.py` now holds the bounds: NPR 1 to 10 crore (`MAX_NPR`), plans up to two years ahead, payments up to three years back. Every serializer that takes money or a date uses them, and search text is cut to 100 characters. On the website, the shared `Input` and `Textarea` components default to 200 and 2,000 characters, number fields to 0 to 10 crore in whole steps, and date fields to two years ahead; forms set tighter limits that match the API. The app's `Field` has the same text defaults. A client also can't send the same creator a second request for the same day while the first is waiting. The browser limits only help people; the API checks everything again. *Alternatives:* limits in the database only (people see a server error, not a message); browser limits only (easily bypassed).

**D-051 · 2026-10-30 · Rate limits, revoked tokens, security headers and safe redirects.**
*Why:* the same pass checked for common attacks. SQL injection was not possible (the ORM is used everywhere, never raw SQL), and access control held (other people's records give 404). Five gaps were closed. (1) Rate limits with DRF throttling: sign-in, sign-up, Google sign-in and app tokens 10 a minute per IP; messages 60 a minute; reports 10 an hour; new booking requests 30 an hour; plus 200 a minute for visitors and 600 for signed-in users. Over the limit gets a 429 reply. (2) Logging out revokes the refresh token (`token_blacklist`), and apps get a new refresh token on each refresh while the old one stops working. (3) The website sends security headers: no framing, no MIME sniffing, a strict referrer policy and a basic Content Security Policy. HSTS is on in production over HTTPS. (4) The login page's `?next=` only follows paths on this site, so a link can't bounce people to a fake site after login. (5) Pillow 13 and DRF 3.18 for published security fixes. *Alternatives:* a CAPTCHA on sign-in (bot checks hurt real users; limits come first); a full CSP with nonces (needs changes across Next.js; kept as future work).

**D-052 · 2026-10-30 · Uvicorn replaces Daphne; dependency warnings cleared.**
*Why:* Veen asked whether the dependency warnings would cause problems and to fix what can be fixed. `pip-audit` flagged Twisted, which Daphne uses to read every HTTP request. Its fixes exist only in a pre-release (26.10.0rc1), and a release candidate should not run a live site. Uvicorn is the other standard ASGI server for Django Channels (D-019): it serves HTTP and WebSockets, reloads on code edits, and needs no Twisted. Development and production now run Uvicorn. In development, `config/asgi.py` serves the admin's CSS itself; in production Nginx still does. Daphne stays only in `requirements-dev.txt`, because `channels.testing` imports it; it never serves traffic, and the production image has neither Daphne nor Twisted. Also: black upgraded to 26.10 and pip upgraded in both images (fixes in developer tools), and the website forces Next.js 15's bundled PostCSS up to 8.5.32 with an npm `overrides` entry, so `npm audit` is clean without the breaking move to Next.js 16. The phone app's remaining warnings (zod and deepmerge) are inside Expo's developer tools and ESLint, not in the app people install, and the only offered "fix" is a downgrade to Expo 51, so they wait for an Expo update. *Alternatives:* installing the Twisted release candidate (unreleased code on a live server); upgrading to Next.js 16 now (breaking changes late in the project for a build-time-only issue); `npm audit fix --force` on the app (downgrades Expo by seven versions and breaks it).

**D-053 · 2026-10-30 · Email verification and password reset, sent free through Gmail.**
*Why:* Veen asked for a free way to verify accounts and reset forgotten passwords. Research found no free SMS route in Nepal: Firebase phone sign-in needs a paid billing plan, Twilio's trial reaches only 5 numbers for 30 days and then costs about $0.31 per SMS, and local gateways (Sparrow SMS) sell credits. Email is free: Gmail with an app password sends 500 a day with no card or domain, and Django already has signed, expiring reset tokens. So: a password sign-up gets a "confirm your email" link; Google sign-ins count as confirmed because Google checks the address; accounts made by admins, the demo seed and tests also start confirmed. Until confirmed, a person can sign in and set up their profile but can't start chats, request bookings or start projects, and a professional isn't listed (a new setup step). "Forgot your password?" on the website and app emails a reset link; the reply is the same for unknown emails, links work once and expire after a day, five reset or resend emails an hour per person or address and 20 sign-ups an hour per IP (each sends an email), and a reset revokes every saved sign-in and also confirms the email. Emails contain no text typed at sign-up, and reset emails go out in the background so a known address isn't answered more slowly than an unknown one. A security review also found that someone could sign up with another person's Gmail address and a password of their own: if the real owner later signs in with Google, that account is now confirmed, its password removed and its sessions revoked. Known limit: a live chat window opened before a reset or logout stays connected until it is closed, as it already did on logout. Links open the website (`FRONTEND_URL`), which works on phones too. Without Gmail settings the emails are printed in the backend log, so it works locally with no account. *Alternatives:* SMS one-time codes (not free; noted as future work, with Sparrow SMS as the cheapest local option); Brevo or Mailjet (free, but need a domain to avoid spam folders); blocking sign-in until confirmed (stricter, but people couldn't set up while waiting for the email).

**D-054 · 2026-10-30 · Camera-themed loading animations and lazy loading.**
*Why:* Veen asked for lazy loading and simple waiting and loading animations everywhere on the website and app, with a camera to match the photo theme. Page and section loaders now show a camera that bobs and fires a small flash; buttons show a turning lens aperture while they work; search and saved lists show shimmering cards shaped like the real ones, so the page doesn't jump; and a loading screen covers page changes. Photos load only when they come near the screen, shimmer until they arrive and then fade in (`Photo` on the website, expo-image transitions in the app). The chat box and compare bar load after each page, so pages appear sooner. Everything is CSS or React Native's built-in `Animated`, so no new library, and every animation stops for people whose device asks for less motion (WCAG 2.3.3). *Alternatives:* an animation library such as Lottie (heavier, and a new dependency for a small effect); plain spinners (what the site had; works, but has no link to photography); progress bars (would invent progress the app can't measure).

**D-055 · 2026-10-30 · "How it works" told as a short 3D story.**
*Why:* Veen asked to upgrade the four-step "How it works" section with 3D animation, better motion and storytelling. The steps now follow one client, Asha, booking a photographer for her sister's wedding. On wide screens a tilted 3D screen stays in view beside the steps and flips to each step's scene as it reaches the middle of the window: creator cards fanning out with a "Best match", chat bubbles leading to a counter-offer and "Accepted", deliverables ticking off with the payment bar filling and a Drive link arriving, and five stars filling in above a review. A progress line fills as the story moves on, and the screen leans towards the mouse. On phones each scene plays under its own step. It is all CSS 3D (perspective, rotate, translateZ) with an IntersectionObserver, so nothing extra is downloaded; the scenes are decorative (the step text says everything), and with reduced motion they appear finished and nothing tilts. The names and prices in the scenes are illustrations, not real bookings. *Alternatives:* a WebGL scene with Three.js (about 150 KB more JavaScript and harder to keep accessible); a video (heavy, can't follow the light and dark themes, no translation of text).

**D-056 · 2026-10-30 · Editorial serif headings and a livelier landing page, guided by the UI/UX Pro Max skill.**
*Why:* Veen added the UI/UX Pro Max design skill and the 21st.dev component server and asked to use them to improve the typography across the project and make the landing page better. The skill's font search for photography and editorial sites recommends pairing Playfair Display headings with a clean sans body ("Classic Elegant"); its design-system search for a photography marketplace recommends a storytelling landing page with a call to action at the end of each chapter, staggered entrance motion (300 to 450 ms) and full reduced-motion support. So: page titles, section titles and the hero (display, h1, h2) now use Playfair Display on the website and in the app, and the hero has one italic accent word; h3 and smaller, body text, buttons and forms stay in Geist, so the marketplace stays quick to read (D-034); small labels above headings use the existing Fragment Mono, like photo captions; heading sizes now grow smoothly with the window; headings wrap into balanced lines and paragraphs avoid a lonely last word. On the home page, sections below the window ease in with their items staggered (shown instantly with reduced motion, never hidden from search engines or without JavaScript), and the "How it works" story ends with a "Find your photographer" call to action. The 21st.dev server needs a restart of Claude before its tools can be used, so it was not used for this change. *Alternatives:* the skill's first suggestion, Plus Jakarta Sans for everything (it came from a smart-home style profile, not photography); a serif for all text (slower to scan in search results and forms); keeping all-sans headings (D-033, clean but without the photographic, magazine feel Veen asked for).

**D-057 · 2026-10-30 · The PhotoSathi logo on the website and in the app.**
*Why:* Veen added the official logo (a camera with a handshake, "PhotoSathi" in navy and orange, and the tagline "Create · Connect · Capture"). `logo/make_logo.py` cuts it into every size needed, so the original stays the single source: the website header shows the mark with the "PhotoSathi" lettering but not the tagline, which would be unreadable at that size; the footer and the log-in and sign-up pages show the full logo; the browser tab and home-screen icons use the mark; and the app gets the mark as its icon, Android adaptive icon (kept inside the safe zone), splash image (on white instead of the old green) and a full logo on its log-in and sign-up screens. Because "Photo" is navy, a copy with white lettering is used on the navy footer and in dark mode. Logos are plain images, not the fading photo component, so the brand appears at once; web copies are WebP (about 20 to 70 KB each). This replaces the drawn camera icon and Expo's default app icons. *Alternatives:* the whole logo with tagline in the header (tagline too small to read); tracing it to SVG (the logo has gradients and shading that don't trace cleanly).

**D-058 · 2026-10-30 · Only real photos in the demo, and no photo shown twice.**
*Why:* Veen asked to remove the placeholder images from the website, use only the photos he provided, and never repeat a photo, even if a photo doesn't match its shoot type for now. Drawn landscapes were still on three creators, two creators had no photos (their camera files are named `_DSC…`, which the photo folder's "skip files starting with _" rule had dropped), eleven shoot types had no photo, and the same few photos repeated across the hero, tiles, story and cards. Now `seed_demo --real-photos` gives all 15 shoot types their own album of 4 to 11 photos from the 85 usable photos (the Himalaya shot that is already `hero.jpg` is left out), spread across the demo creators, refuses a plan that uses a photo twice, deletes every drawn photo, and removes the drawn initial pictures (people without a real picture show their initials, as designed in D-041). The shoot-type endpoint now picks a type's first photo for its tile and also returns its 2nd and 3rd for the hero and the story scenes, while creator cards keep each creator's newest photo, so on the home page all 38 photos are different. This also fixed a bug: matching creators by their listed shoot types joined each photo once per shoot type, so "2nd" and "3rd" could be the same photo. Some albums are filed under shoot types their photos don't show (for example bike races under music videos); they should be replaced as real work in those types arrives. *Alternatives:* keeping drawn photos for the gaps (Veen asked for none); repeating the same few photos (Veen asked for none); hiding shoot types without matching work (the home page would lose most of its tiles).

**D-059 · 2026-11-01 · Safer admin sign-in, chat sockets that end with the session, and blocking in chat.**
*Why:* Known gaps from the security pass (D-051, D-053). (1) The Django admin, which can verify creators and read reported chats, had no limit on wrong passwords and accepted a password alone: now 5 failed logins from one IP lock it for 15 minutes, and outside development (`ADMIN_2FA`) it also asks for a 6-digit code from an authenticator app (django-otp, set up with `manage.py admin_2fa <email>`). (2) A chat socket checked the sign-in only when it opened, so it stayed open after a logout or a password reset: now every socket closes when its access token expires (at most 30 minutes; the website and app reconnect with a fresh one while still signed in), logging out closes that device's sockets, and a password reset, or Google claiming an unconfirmed account, closes all of them. (3) Nobody could stop unwanted messages: now either person in a chat can block the other; while blocked, neither can send or restart the chat, the message box is replaced by an explanation, old messages stay (they may be evidence for a report), and only the blocker can unblock. Admins see blocks in the admin. (4) Sign-up still says when an email is already registered. Hiding it would mean no longer signing people in straight after sign-up (D-053) and an extra email for every sign-up on a limited free sending allowance; with the sign-up and login rate limits (D-051) the risk is accepted and recorded here. *Alternatives:* a separate login-limit package such as django-axes (one more dependency for one form); SMS codes for admins (cost, and SIM-swap risk); closing sockets only on logout (an expired or reset session would still listen).

**D-060 · 2026-11-01 · In-app notifications only, no notification emails.**
*Why:* "Push/email notifications" is a Phase 2 "Should" item and Veen approved it as in-app only: the free email allowance (D-053) is small and is kept for confirmation and password links. A `notifications` app stores one line per event: booking requests, answers, counter-offers, cancellations, delivery and completion (with a prompt to review), payments recorded (asking the other side to confirm) and confirmed, deliverables ready for review, approved or sent back, new reviews, studio invitations and answers, and missed messages in one-to-one and project chats. Messages merge into one line per chat while unread ("3 new messages, latest from Aarav") so a conversation doesn't flood the list. Each line names what it is about (`target_type` and `target_id`), not a web address, so the website and the app each open their own screen. Opening a booking or a chat marks its lines read; read lines older than 90 days are deleted. The website shows a bell with a badge in the header; the app shows the bell in the top bar and a Notifications screen. Both ask the API every 30 seconds while open and in front. *Alternatives:* email for each event (would use up the free allowance in days); phone push notifications (need a build on real phones and a push service account; left for after real-phone testing); a WebSocket for the badge (one more open connection per tab for a number that can be a few seconds late).

**D-061 · 2026-11-01 · Search by free date, and Bikram Sambat dates beside AD.**
*Why:* Clients plan around one shoot date, and creators already mark days busy for jobs outside PhotoSathi (D-037), so search can now show only creators free on a chosen day (`?available_on=`, the same busy-day and confirmed-booking rules as the booking check; open requests don't block a day). Weddings, pasni and bratabandha in Nepal are planned by the Bikram Sambat calendar, so calendars on website and app name the BS months and show the BS day under each date, shoot dates on bookings read in both (e.g. "5 Dec 2026 (19 Mangsir 2083)"), and the booking form and the "Free on" filter show the BS date of the chosen day. Everything stored and sent stays AD; BS is only shown. The conversion uses the nepali-date-converter library's BS month table, pinned to 3.4.0: two newer versions were published on the same day after 18 months without releases, so they are not used until they have been checked. Sorting by rating and price already existed. *Alternatives:* typing in our own BS month table (easy to get a month length wrong, and it needs yearly updates the library already has); BS input as well as AD (doubles every date field; most people know the AD date of a booked event); a separate "available" page (one more place to look instead of one more filter).

**D-062 · 2026-11-01 · Review replies and part ratings, cancellation policies, booking reports, reminders.**
*Why:* Common marketplace features Veen approved for Phase 2. (1) Reviews can carry optional 1-5 ratings for quality of work, communication and punctuality, and profiles show their averages, so "great photos, slow delivery" is visible at a glance; the overall star rating stays the one that counts in search (D-017). (2) The reviewed creator can post one public reply under a review (edit or remove it later); the client is notified. Only that creator can reply. (3) Each package has a cancellation policy, flexible (free up to 7 days before), moderate (free up to 30 days before, then any advance is kept; the default) or strict (any advance kept once confirmed). No money moves through PhotoSathi (D-026), so the policy only records what both sides agreed; its words show on the profile, in the package editor and on every booking of that package. (4) Either side of a booking can report a problem with it (new reason "Didn't show up or didn't deliver"); strangers can't, and a report still points at exactly one thing. (5) A `send_reminders` command, run every hour by a `scheduler` service in both compose files, reminds both sides the day before a confirmed shoot and nudges the creator once work is 14 days past the shoot and still not delivered, as in-app notifications (D-060); flags on the booking stop repeats. *Alternatives:* free-text cancellation terms (every creator would word them differently, so clients couldn't compare); Celery with a beat scheduler for reminders (two more services and a broker setup for one hourly job); a reply thread under reviews (turns reviews into arguments; one answer is the norm on review sites).

**D-063 · 2026-11-01 · Price requests: one brief to two or three creators.**
*Why:* Clients in Nepal usually ask a few photographers for a price before choosing, and doing that one profile at a time means retyping the same brief. A client or studio can now send one brief (date, place, budget, needs) to two or three creators picked from Compare or Saved. Each creator gets an ordinary booking request linked to a `QuoteRequest`, so chat, notifications, the booking page and every existing booking rule (listed creators only, free that day, no duplicate open request) apply unchanged; if any chosen creator can't take it, nothing is sent and that creator is named. Creators answer with their own price (the counter-offer step) or decline; "Accept" isn't offered on a price request, so the first creator to click can't take the job before the client has compared. The Price requests page shows the answers side by side and tags the lowest price; accepting one confirms it and cancels the other open answers, whose creators are told the client chose someone else. Creators see that a request is a price request. *Alternatives:* a separate quote object with its own messages and statuses (a second booking flow to build and test); letting creators accept the client's budget straight away (whoever clicks first wins, so there'd be nothing to compare); more than three creators (turns asking for a price into spam for creators).

**D-064 · 2026-11-01 · Look-and-feel pass: masonry portfolio, share previews, booking timeline, app touch feedback.**
*Why:* Polish that marketplace users expect, from the improvement review Veen approved. Portfolios now keep each photo's shape in a masonry grid (a portrait wedding shot is no longer cropped to a 4:3 strip), and the website's photo viewer can be swiped on touch screens. Shared links show a proper preview on Facebook, Viber and WhatsApp (Open Graph): the site's logo by default, and on a creator's profile their first photo, name and starting price; set `NEXT_PUBLIC_SITE_URL` to the public address when deploying. A booking's progress is a timeline of ticked steps that also shows where a declined or cancelled booking stopped (the old bar simply disappeared). The app gets pull-to-refresh on Bookings, Messages, Saved and Price requests, the same timeline, and a light tap of vibration (expo-haptics) on main buttons and option chips. *Alternatives:* a JavaScript masonry library (CSS columns are enough and add nothing to download); generating a custom share image per creator (needs an image service; their own photo is better advertising); haptics on every button (feels noisy; native apps keep it for main actions).

**D-065 · 2026-11-01 · A welcome for new clients, and drafts that survive a reload.**
*Why:* Usability items from the improvement review. A new client used to land on a list of every creator in Nepal; now, after signing up on the website or app, they answer up to four skippable questions (shoot type, district, budget, date with its BS date) and the search opens already filtered. Creators and studios keep going to their setup checklist (D-045). On the website, booking requests, price requests and reviews keep an unsent draft in the browser (local storage only, never on the server) while being typed, so a reload, a lost connection or a sign-in doesn't lose a long message; sending clears it, and a browser that blocks storage simply doesn't remember. The app doesn't keep drafts yet: it would need a new storage package and real-phone testing. Forms already show the API's error next to each field (D-050), so no extra validation layer was added. *Alternatives:* a multi-step onboarding with accounts preferences saved on the server (more to build and maintain for answers that are only used once); saving drafts on the server (personal text stored before the person chose to send it).

**D-066 · 2026-11-01 · Search-engine basics and a database backup script.**
*Why:* Free improvements for launch. The website now serves `/sitemap.xml` (home, search, each shoot type's search and every listed creator, with each profile's last change; rebuilt at most hourly) and `/robots.txt` (public pages allowed, signed-in pages asked to be skipped), and each creator profile carries schema.org structured data (a professional service with place, starting price, social links and, once reviewed, its rating), so search results can show stars and prices. Both use `NEXT_PUBLIC_SITE_URL`. `scripts/backup-db.sh` dumps the database through the running `db` container (its own credentials, so no password in the script), gzips it into the git-ignored `backups/` folder and keeps the newest 14; the photos in the media volume still need copying separately. Error tracking (Sentry) and object storage for photos (Cloudflare R2) were left out: both need accounts Veen would have to open. *Alternatives:* a sitemap package (Next.js builds one in); backups to cloud storage (needs an account and keys; a copy of the folder to another drive works for the FYP).

**D-067 · 2026-11-02 · Instrument Serif and Manrope, a changing headline word, a compact footer.**
*Why:* Veen asked for more premium, human-made-looking type and motion. Headings move from Playfair Display (D-056), whose heavy bold read like a template, to Instrument Serif, a narrow editorial serif in one regular weight with an italic for the emphasised word, set larger and tighter instead of bold. Text, buttons and forms move from Geist (D-033) to Manrope, a warm, slightly rounded grotesk. Both are Google Fonts under the Open Font License, so free for commercial use, and are loaded by next/font on the website and @expo-google-fonts in the app (pinned to versions released before the last two weeks). Fonts from sites like dafont were not used: most are free for personal use only, which a public product isn't. The home headline now reads "Find the [photographer / cinematographer / creator / influencer] your story deserves": the word changes every 2.6 s, rising out of a soft blur, and "your story" replaces "your day" so it fits businesses as well as weddings; the word ends its line so the sentence never jumps, screen readers hear the full sentence once, and with reduced motion it stays still. The creators' band says "Grow your business". The footer is a third shorter: smaller logo and link text (13 px links, 11 px column titles), tighter even gaps, and a bottom row centred with the same space above and below. Small motion touches: underlines that draw in on footer links, cards that lift slightly on hover, and buttons that press in. *Alternatives:* paid fonts (licence costs per site and app); keeping Playfair with a lighter weight (still recognisable as a common template pairing); a typewriter effect for the headline (slower to read, and jumpy when words differ in length).

**D-068 · 2026-11-02 · Book one or several days from the calendar, and see who's free.**
*Why:* Veen asked for clients to book a single date or several dates straight from a creator's calendar, and for a way to see which freelancers are free on a given date. Weddings in Nepal often run over two or three days with the same photographer, which before meant one request per day. A booking now holds every shoot day (`event_dates`, sorted; `event_date` stays as the first day so ordering, insights and older app versions keep working, and `Booking.save()` keeps the two in step; a migration filled the list for existing bookings). A request can cover 1 to 14 days; every day must be free (not marked busy, no confirmed booking), a day-rate package offers its price for each day, a confirmed booking blocks all its days, and delivery and late reminders count from the last day. On the website and app the booking form's date box became a calendar that strikes through taken days, and clients and studios can tap free days on a profile's availability calendar and press "Request booking". A new "Who's free" page (website header, app Discover and Account) picks one or more days and lists freelancers, studios or both who are free on all of them, filtered by service, shoot type and district; search's `available_on` now takes several comma-separated days. The picked days carry over to each listed creator's booking form. *Alternatives:* one booking per day linked as a group (each day accepted, paid and delivered separately, which is not how a multi-day job works); a start and end date (most multi-day jobs skip days, e.g. mehendi and wedding with a gap); a separate availability search API (the creator search already applies every other filter).

**D-069 · 2026-11-02 · Landing extras, a first-visit sign-up popup, a black and white footer, and a side navigation.**
*Why:* Veen asked for the website to borrow patterns from Fiverr and Upwork. The changing headline word is now a light gold-to-peach gradient that stands out on the dark hero photo, the intro under it is smaller and italic, and the search's "prices in NPR" note is gone. A slim gradient banner after the shoot types invites businesses to hire a whole crew through a project, and after "How it works" a wedding band ("Looking for someone to capture your big day?") shows the three best-rated wedding creators and studios with a button to all of them; "Top-rated creators" then skips those three so no photo repeats (D-058). First-time visitors who aren't signed in get a sign-up popup with a wedding photo, Google sign-up, email sign-up and log-in; the close button, Escape or a click outside closes it, it is remembered in that browser (local storage only) and never shows on sign-in pages. The footer becomes white with black text in five columns (shoot types, clients, creators, businesses, PhotoSathi) with bold titles, as on Fiverr; only pages that exist are linked, so there are no About, Terms or Privacy links until those pages are written. Signed-in pages (not the home page or sign-in pages) get an Upwork-style left sidebar on extra-large screens (1280 px and up, so pages laid out for the full width keep their room), foldable to icons, which replaces the header's second row of links there; smaller screens keep that row and the Menu. A review of these changes found and fixed a hidden copy of the Google button in the popup taking over the log-in page's button, and My studio's figures (rating, reviews, starting price) missing from the own-profile API. My studio opens on an Upwork-style Overview: a header card, then two columns of sections, each with a round pencil or plus button that opens the tab where it is edited. Upwork's own font and icons are its brand and weren't copied; the layout and button style were, using PhotoSathi's fonts (D-067) and Lucide icons. *Alternatives:* showing the popup on every visit (annoying; large sites show it once); a sidebar on the home page too (the full-width hero and story need the room); a separate profile-overview page (one more URL to keep in sync with the editors).

**D-070 · 2026-11-02 · Influencers and the businesses that hire them; studio maps.**
*Why:* Veen asked for a full path for social media influencers (food vloggers, reviewers, travel and lifestyle creators) and for businesses such as restaurants and hotels to hire them. Influencers aren't a new account type: they are creators who make content (D-043), so everything creators have (profile, portfolio, packages, bookings, chat, reviews) works for them unchanged. Sign-up offers "I'm an influencer" (a creator with content creation on) and "We're a business" (a client with a business name and type, shown to creators on requests, notifications and chats instead of the person's name). Creators pick content niches (food, travel, reviews, tech...), search filters by niche, and a niche counts for the setup step that otherwise asks for a shoot type (D-045), so an influencer can go live. Instagram reel or post links and TikTok video links embed in portfolios like YouTube ones, upright. A new Influencers page explains the two ways to hire: the creator films on their own phone (an ordinary booking), or with a photographer or studio through a project (D-044). Studios can give their office as a Google Maps link or an address; profiles show an embedded map and "Open in Google Maps" (a short share link is turned into the full Maps address once, when saved, by asking Google where it leads; only Google addresses are accepted, and if that fails the profile shows just the button), and only Google Maps links are accepted. The "Verified means..." line under profiles was removed; the badge speaks for itself. *Alternatives:* a separate influencer role (would duplicate every creator feature); follower counts per platform (still self-reported, D-043); a maps API key for richer maps (cost and key management; the keyless embed is enough).

**D-071 · 2026-11-02 · Changing passwords; Argon2id hashing; one page for creators' account.**
*Why:* Account holders couldn't change their password except through a reset email. POST `/auth/password/` now needs the current password (an account made with Google can set a first one), applies the sign-up rules, is rate limited like logins, and signs out every other session (D-051, D-059) while the device in use gets fresh tokens. Passwords have never been stored as typed: Django keeps a salted one-way hash. New and changed passwords now use Argon2id, the Password Hashing Competition winner and Django's recommendation (stronger than bcrypt against GPU attacks); older PBKDF2-SHA256 hashes still work and are re-hashed with Argon2 at each person's next login. On the website, account settings (picture, name, business, password) are one shared component: clients use `/account`, while creators and studios find it as an Account tab in My studio, and both the sidebar's name and "My studio" open that one page. *Alternatives:* bcrypt (older, limited to 72-byte passwords); requiring an email link to change a password (slower for someone who knows their password; reset by email stays for those who don't).

**D-072 · 2026-11-03 · Drone as a skill, and demo influencers.**
*Why:* Veen asked for drone work to be a skill and for demo influencer accounts. Drone (aerial photos and video) is a service next to photography, videography, content creation and editing: creators tick it, search filters "Drone pilots", and it shows on cards, profiles and comparisons; demo creators whose gear lists a DJI drone offer it. Search's "Who" filter also offers "Influencers" (creators who make content). Four demo influencers join Asha: a food vlogger, a tech reviewer, a travel creator and a fashion creator, each with a real album moved from another demo creator, so every photo is still used once and every shoot type keeps its photos (D-058). They have no made-up social handles, because those could belong to real people. `seed_demo --influencers` adds them to an existing demo database; then `--real-photos` gives them their albums. *Alternatives:* drone as a shoot type (it is a way of shooting, not an occasion); sample videos for the influencers (would be someone else's work shown as theirs).

**D-073 · 2026-11-03 · Influencer audiences: the 5,000-follower rule, follower sorting, average views, and how numbers are checked.**
*Why:* Veen set a rule for influencers: a public Instagram, TikTok or YouTube account, and at least 5,000 followers on one account. It is a setup step (D-045) for creators who make content: they need a social link, "My account is public" ticked, and 5,000+ on their biggest account, or they aren't listed; photographers aren't affected. Search sorts by most followers, influencers can add average views per reel, and comparisons show both with "More followers" and "More views" tags. Instagram and TikTok don't let other sites read follower or view counts: their APIs share numbers only with an app the influencer logs in to and approves, Instagram's needing a Meta-reviewed developer app and a business or creator account, and reading the numbers off their pages breaks those sites' terms and gets blocked. So the numbers are self-reported, and an admin can mark them "checked by PhotoSathi" after looking at the account or insight screenshots; the creator can't set the mark, and changing the numbers, the account links or the public setting clears it. A review of these changes also fixed: a fixed last sort key so result pages never repeat or skip creators, the Menu staying for signed-out visitors until the extra header links appear, and the checklist counting the influencer step for every influencer. *Alternatives:* scraping the profiles (against the platforms' terms and unreliable); a "connect Instagram/TikTok" login to read real numbers (the honest automatic way, left for after the FYP because it needs developer accounts and platform review).

**D-074 · 2026-11-03 · Wider layout and ribbons behind cards.**
*Why:* On wide monitors the 1200 px page width left large empty sides, and the header squeezed its search box. Page content may now be 1320 px wide, and the header and footer 1600 px; the header's extra links appear from 1280 px and the search keeps at least 240 px. Sweeping blue ribbons with a thin gold line, inspired by the bands behind Upwork's testimonials, sit behind the top-rated cards on the home and Influencers pages. *Alternatives:* full-width content (lines too long to read comfortably); image backgrounds for the ribbons (an extra download for decoration; one inline SVG costs nothing).

**D-075 · 2026-11-03 · Crop photos around their subject; the wedding section shows couples.**
*Why:* Veen saw cards and tiles cutting people out, and a bike-race photo in the wedding section. Thumbnails are never cropped on the server; pages crop them to fit with CSS (and the app with expo-image), around the dead centre by default. Now, at upload, a small Pillow-only "smart crop" finds the subject: on a 96 px copy every pixel scores for skin tone, colour and detail, weighted towards the upper part of the frame where heads are (so hands don't pull the crop down), and the score-weighted centre is stored on the photo. Every cropped preview (search and wedding cards, shoot-type tiles, hero slides, story scenes, comparisons, My studio squares) crops around it on the website and in the app; `manage.py photo_focus` fills it in for older photos. All 86 demo photos were checked as 4:3 card and 4:5 tile crops on a contact sheet: people stay in frame, and the two that show no face are detail shots in the original. Search takes `work_in=` shoot types (only creators with photos in them, shown with one of those photos); the home wedding section uses wedding, pre-wedding and engagement, and the demo couple album moved to Rohan, who films weddings. *Alternatives:* face detection with OpenCV or a cloud vision API (a large dependency or a paid service for a few photos); letting creators drag a focus point (an extra step most would skip; could be added later as an override).

**D-076 · 2026-11-06 · Production hardening from a reliability and security audit.**
*Why:* Veen asked for the code to be checked against a standard list of system-design topics (rate limiting, caching, health checks, N+1 queries, backups and so on). Most were already handled or don't apply to one server. These gaps were fixed:
- **Rate limits could be bypassed.** Nginx appended to `X-Forwarded-For`, so a made-up header on each request gave a fresh limit for login and sign-up. Nginx now sets the header to the real address. It also limits each address to 20 API requests a second and 50 connections, and times out stuck requests.
- **Counters now live in Redis.** Rate-limit counters and the admin login-failure count moved from process memory to Redis, so a restart no longer resets them.
- **Database connections.** Django's connection pool (2 to 10 connections) replaces a new connection per request. A connection attempt gives up after 5 seconds and a query after 30.
- **Indexes.** GIN indexes were added on booking days and influencer niches, which the calendar and niche filter search inside.
- **N+1 queries.** The chat inbox ran about 4 queries per conversation and now runs 2 in total. The projects list loads every team in one query.
- **Health check.** `GET /api/v1/health/` checks the database and Redis. Docker restarts a backend that fails it, and Nginx and the reminder job wait until it passes.
- **Error logging.** Server errors now reach the container log. With DEBUG off they were only emailed to an unset ADMINS list, so production crashes left no trace.
- **Backups and logs.** Production takes a daily database backup (newest 14 kept), and container logs are capped at 30 MB per service.
- **Reconnects.** Chat sockets reconnect with exponential backoff and jitter (1 s up to 30 s) instead of every 3 s.
- **Google sign-in.** Allows 10 seconds of clock difference.
- **Booking accept lock.** Confirmed by a test: it also locks the creator's row, so two bookings for one day can't both be confirmed.

*Alternatives:* Kubernetes, sharding, read replicas, message queues, multi-region and paid monitoring. These are built for many servers and teams, and were rejected under Guardrail 4 (no paid infrastructure) and the one-server design (D-031). They are listed as future work.

**D-077 · 2026-11-22 · Assistant features: plain-language search, recommendations and a project team matcher.**
*Why:* Veen asked for AI features and chose three: (1) search by describing the job, (2) recommendations, (11) a team matcher for project briefs. They live in a new `assistant` app and use only free tools (Guardrail 4):
- **Plain-language search.** A rule-based parser reads a sentence such as "wedding photographer in Pokhara under 1 lakh on 12 Mangsir" into the existing search filters. It knows the 77 districts and big towns, BS months (with a BS-to-AD table copied from the website's converter, D-064), lakh/hajar amounts, ranges, weekdays and local ceremony names. The search page then opens with those filters set and shows how the sentence was read, so the result is explainable and every filter can be changed.
- **Recommendations.** A content-based recommender scores creators on shared shoot types, district and province, price closeness, services, niches and rating. It powers "Similar creators" on profiles and "Picked for you" (built from saved and booked creators) for signed-in people. Each card says why it was suggested. Collaborative filtering was not used because a new marketplace has too few bookings for it (the cold-start problem).
- **Team matcher.** A project owner presses "Suggest a team". The matcher reads the brief, place, date and budget, decides which roles the job needs (from its words and the shoot type, with a reason for each), and picks free creators within budget for each role. Hiring stays a normal booking request (D-044).
- **Optional language model.** Off by default. Setting `AI_API_URL`, `AI_API_KEY` and `AI_MODEL` lets any OpenAI-style API (a free Groq or OpenRouter model, Gemini, DeepSeek, or Ollama on Veen's computer) fill in what the rules couldn't read. The rules always run first and win, every model answer is checked against PhotoSathi's own lists, answers are cached for a day, calls time out after 8 seconds, and a failure falls back to the rules. Only the typed text is sent. The new endpoints have their own rate limit (30 a minute).

*Alternatives:* a paid AI API as the main engine (costs money and breaks without internet); collaborative filtering (not enough data yet); letting the model pick creators (unexplainable and could invent people); a new Python package for BS dates (installing it was blocked, and the website's table already exists).

**D-078 · 2026-11-23 · Business manager for creators and studios, including work found outside PhotoSathi.**
*Why:* Veen pointed out that clients use PhotoSathi once and leave, but studios and freelancers work for years, so they need a reason to run their whole business here. A new `business` app gives every creator a business manager, with team features for studios. Veen chose: every creator gets it, the app gets the everyday parts, and team members on PhotoSathi see their own tasks.
- **Jobs.** Confirmed PhotoSathi bookings become jobs by themselves. Outside jobs (phone, Instagram, walk-ins) are added by hand with client, days, place and price. A confirmed outside job marks its days busy, so clients can't book those days and search hides the creator (D-037). Cancelling or moving the job frees the days, and days the creator marked busy themselves are never touched.
- **Team roles, crew and tasks.** Studios put members on jobs in a role (new roles: drone pilot, album designer, manager) with a fee. Tasks and deliverables (for outside jobs too) have a job, an assignee, a due date and a status. Members linked to a PhotoSathi account get "My tasks" and can change only the status; they never see money.
- **Money.** Money in and out by category (job payment, salary, freelancer fee, stock, equipment, rent, travel, marketing). Payments recorded on bookings (D-026) are counted automatically, never entered twice. Each job shows price, received, crew, stock and other costs, and profit. The overview shows this month, this year, 12 months and where the money went.
- **Staff pay.** Each member is permanent (monthly salary) or freelance (fee per job), kept in a separate table so pay is never public. The staff report shows jobs worked, salary and fees paid, and what freelancers are still owed. "Record this month's salaries" pays each salaried member once per month (a database rule stops doubles).
- **Stock.** Albums, frames, print paper, drives and packaging. Every movement is kept: buying adds stock and records the expense, using stock on a job charges its cost to that job, and corrections fix counts. Stock can't go below zero, and low items are flagged.

All money is recorded, never moved (D-010). Every record belongs to one creator, and the API checks every link (job, member) is that creator's own.

*Alternatives:* making clients' experience longer instead (they genuinely need us only once); a separate studio-only app (splits the code and the login); full payroll with tax and accounting exports (beyond an FYP's scope; can be future work); stock as a plain quantity field (loses where stock went and what each job cost).

*Note (added with D-079):* this entry was first lost before it reached the repository, because the README was saved over in an editor; it is restored here unchanged.

**D-079 · 2026-11-23 · CRM: client list, follow-ups, quotes and invoices as PDFs, and automatic follow-ups.**
*Why:* Veen asked for the parts a full CRM still lacked after D-078. All of it is in the `business` app:
- **Client list.** PhotoSathi clients join the list by themselves from their bookings. Others are added by hand, or found or added when an outside job names them (matched by phone, then name). Each client shows jobs, total spend, money received, first and last shoot, and a "repeat client" mark from two jobs. Private notes and up to 10 tags (e.g. VIP, referral) are seen only by the owner, and the list can be searched and filtered by tag.
- **Follow-ups.** A new task kind, "follow-up", linked to a client ("call about the pre-wedding shoot"), with a due date, shown on the client's page and in tasks.
- **Quotes and invoices.** Numbered in order per owner, kind and year (Q-2026-001, INV-2026-001; the owner's row is locked so two can't share a number). Each has lines, a discount, notes and a status, and downloads as an A4 PDF. Marking an invoice paid records the money once, linked to its job; an accepted quote becomes a draft invoice in one step. Paid invoices can't be edited or deleted.
- **PDFs.** Written by a small PDF generator in `business/pdf.py` using PDF's built-in Helvetica fonts, because installing a PDF library was blocked and would need a server image rebuild. The built-in fonts cover Latin text only. The app opens PDFs through a signed link that works for 10 minutes without signing in.
- **Automatic follow-ups.** `manage.py business_followups` runs hourly with the booking reminders (D-062), each rule once:
  - two days after a completed booking with no review, the client gets an in-app review reminder (for outside jobs the owner gets a task to ask instead);
  - two weeks before the anniversary of a wedding, engagement, pre-wedding, pasni or bratabandha, the owner gets a task to send an offer, once a year;
  - a client with no shoot for about 11 months gives a "check in" task, once a year.

  Owners turn each rule on or off. Nothing is sent to outside clients: PhotoSathi has no way to reach them, the free email plan is limited, and the owner should choose the words.

*Alternatives:* sending emails or SMS to clients automatically (costs money, risks spam, and needs consent); a PDF library such as ReportLab or WeasyPrint (installation blocked, large dependency); printing an HTML page from the browser (doesn't work in the app); one client record per job (loses repeat-client history).

**D-080 · 2026-11-23 · The supervisor accepted the proposal and every feature built so far.**
*Why:* at the proposal meeting the supervisor approved PhotoSathi as the FYP and accepted all features built up to and including D-079. That covers the scope additions earlier marked "still to be agreed with the supervisor" (D-024 to D-027, D-035 to D-045, D-053 to D-058) and everything added since. The supervisor asked for two things next: the workflow of the whole system, and a report on it. The scope section and progress list now say so. Features after this point still need Naveen's go-ahead, and new scope should be shown to the supervisor before it is built.

**D-081 · 2026-11-24 · The assistant stays rules-only, measured by an eval set; Nepali-script searches are read.**
*Why:* Naveen asked for the AI features to follow the AI engineering playbook (`AI_ENGINEERING.md`). The retrofit audit (`docs/ai/AUDIT.md`) found that no language model had ever been configured or tested, and that the rule parser already passed 96.7% of normal search cases. Naveen chose to stay rules-only and fix the gaps. Each fix was measured with `python manage.py run_evals` on 58 cases, against a saved baseline:
- **Influencer searches** with a niche no longer add a shoot type ("travel vlogger" no longer filters by Travel and Landscape).
- **The team matcher** suggests a photographer by default only when the brief describes a shoot; off-topic briefs get no roles and a request for a clearer brief.
- **Devanagari** searches and briefs are read: Nepali digits and known words (places, shoot types, services, BS months, lakh, "भन्दा कम") are turned into the words the rules already read (`assistant/devanagari.py`).

Results went from 88.2% / 90% / 85.7% (search / adversarial / team) to 100% on all three. The optional model path stays in the code, switched off, until it is chosen, its prompts are versioned, its calls are logged and it beats the rules on the evals (ADR-001 in `docs/ai/decisions/`). The eval cases were written by the developer, so these scores show the known gaps are fixed. Real users' searches are still needed to measure real quality.

*Alternatives:* switching on a free language model (untested, would send typed text to a third party, and only clearly helps with Devanagari, which simple word lists now handle); a second rule parser for Nepali (duplicate logic); an AI judge for scoring (unnecessary: the output is structured, so exact matching works).

**D-082 · 2026-11-26 · Red-team review of the whole project; attacks kept as tests.**
*Why:* Naveen asked for the project to be red-teamed. It was attacked as an outsider and as malicious users, on the local stack only. Every attack is kept in `backend/redteam/tests.py`, so CI fails if a later change reopens one. The full report is `docs/security/RED-TEAM.md`.
- **Held:** two attacker accounts couldn't read, change, delete or act on anyone else's bookings, payments, deliverables, chats, projects, notifications, saved creators, calendar, packages, studio invitations or business records. They couldn't make themselves admin, verify themselves, change their email, create a pre-confirmed booking, book a hidden creator, review someone else's booking, or confirm their own payment.
- **Fixed:**
  - CSV formula injection in the payments export: a payment note like `=HYPERLINK(...)` is now exported as text.
  - Chat login tokens are no longer written to the Nginx access log.
  - Next.js updated to 15.5.29, clearing three moderate advisories.
- **Accepted and documented:** sign-up says when an email is already registered (rate limited); signed PDF links carry a 10-minute token; the app's build tools have advisories that don't ship to phones; there's no Content-Security-Policy header yet; Python packages weren't scanned.

*Alternatives:* a one-off manual check with no tests (wouldn't stop the holes reopening); a full penetration-testing tool such as OWASP ZAP (heavier than this stage needs; recommended before public launch).

---

## 6. Code conventions

### Comments: explain the code to a future reader
All code is commented so that Veen can understand and defend every line in the viva.

1. **Every file starts with a docstring/header.** It says what the module is for and how it fits into PhotoSathi.
2. **Every class and function gets a docstring.** It covers purpose, arguments, return value, and errors raised.
3. **Comment the *why*, not the *what*.** `# Strip GPS so a creator's home location never leaks (D-006)` is better than `# remove exif`.
4. **Point to the decision log** (`D-00x`) when code exists because of a decision.
5. **Mark security and permission checks clearly**, e.g. `# SECURITY: only the booking's client may leave a review`.
6. **`TODO(veen):` or `TODO(claude):`** for unfinished work, with what is missing.
7. **No commented-out dead code.** Git remembers it.

Python example:

```python
def compress_portfolio_image(upload):
    """
    Turn a creator's uploaded photo into web-ready versions.

    Why: portfolios must load fast on mobile data but still look
    professional (see D-006).

    Args:
        upload: the uploaded file from the request.

    Returns:
        (display_file, thumbnail_file): WebP files, ready to save.

    Raises:
        ValidationError: the file is not JPEG/PNG/WebP or is over 25 MB.
    """
```

### Style
- **Python:** PEP 8, formatted with `black`, linted with `ruff`. Type hints on public functions.
- **TypeScript:** strict mode, ESLint + Prettier.
- **Names:** clear and full (`booking_status`, not `bs`). Models are singular (`Booking`).
- **API:** REST, plural nouns (`/api/bookings/`), versioned under `/api/v1/`.

### Git
- Branches: `main` (always works) ← `dev` ← `feature/<short-name>`.
- Commit messages: [Conventional Commits](https://www.conventionalcommits.org/), e.g. `feat(booking): add counter-offer status`.
- Branches (D-046): one per task, `feature/<short-name>` or `fix/<short-name>` (e.g. `feature/profile-setup`), merged into `main` once tests pass.
- Each feature lands with its tests. CI must pass before merging to `dev`.

---

## 7. Planned folder structure

```
photo app/
├── README.md              ← this file
├── college lecture slides/
├── backend/               ← Django project
│   ├── config/            ← settings, urls, asgi (Channels)
│   ├── accounts/          ← users, roles, auth
│   ├── creators/          ← profiles, portfolios, media, packages
│   ├── bookings/          ← booking flow + delivery links
│   ├── reviews/
│   ├── chat/              ← Channels consumers
│   ├── projects/          ← projects and group chat (D-044)
│   └── moderation/        ← reports, verification
├── web/                   ← Next.js (Dockerfile = production image)
├── deploy/nginx.conf      ← production reverse proxy (D-031)
├── .github/workflows/     ← CI (D-031)
├── docs/DEVELOPER_GUIDE.md← how everything works, how to run and debug it
├── mobile/                ← Expo app for all roles (D-032)
├── docs/                  ← diagrams, survey, evidence for the folder
└── docker-compose.yml
```

### Running the prototype

Needs Docker Desktop running.

```bash
cp .env.example .env                 # then change the secrets in .env
docker compose up --build            # website http://localhost:3000, API http://localhost:8000
docker compose exec backend python manage.py seed_demo            # demo data (once)
docker compose exec backend python manage.py seed_demo --reset    # start the demo over
docker compose exec backend python manage.py test                 # backend tests
docker compose exec web npm run lint                              # web lint
docker compose exec web npm run check:contrast                    # WCAG AA colour check
cd mobile && npm install && npx expo start                        # mobile app (see mobile/README.md)
```

The first start takes a few minutes while npm installs packages. Production setup, Google Sign-In, and fixes for common problems are in [docs/DEVELOPER_GUIDE.md](docs/DEVELOPER_GUIDE.md).

**Demo accounts** (local only): every account below uses the password in `DEMO_PASSWORD` in [`backend/creators/management/commands/seed_demo.py`](backend/creators/management/commands/seed_demo.py).

| Role | Accounts | Try this |
|---|---|---|
| Admin | `admin@photosathi.test` | Django admin at http://localhost:8000/admin/: verify creators, handle the open report |
| Client | `sita@`, `bikash@`, `anjali@photosathi.test` | Bikash: accept Pema's counter-offer, confirm Suman's delivery, then review. Sita: open Projects → "Café launch reel" and chat with the team |
| Creator | `aarav@`, `pema@`, `nisha@`, `rohan@`, `suman@`, `kabita@photosathi.test` | Nisha: accept or counter Sita's request; Aarav: deliver Anjali's booking; Rohan: answer the studio's team invitation |
| Studio | `frames@photosathi.test` (Himalayan Frames Studio) | Open Insights; open Sita's booking to see deliverables, payments and crew |
| Content creator / influencer | `asha@photosathi.test` | Open Projects: join the "Café launch reel" group chat |
| Editor | `bimal@photosathi.test` | Accept Sita's editing request on the café project, then join its group chat |
| New professional | `newpro@photosathi.test` (local only, not in the seed) | Shows the "Finish your profile" checklist; your own Google sign-up does the same |

**API overview** (all under `/api/v1/`):
- `auth/`: `csrf/`, `login/`, `refresh/`, `logout/`, `google/`, `register/`, `token/`, `token/refresh/`, `me/`, `me/avatar/` (D-041)
- creators: `categories/`, `categories/showcase/`, `choices/`, `videos/featured/`, `creators/` (search; `service=photo|video|content|editing`), `creators/<id>/`, `creators/<id>/reviews/`, `creators/<id>/availability/` (D-037), `creators/me/` + `setup/` (D-045), `packages/`, `albums/`, `photos/`, `videos/`, `team/`, `invitations/`, `busy-dates/` (D-037)
- `favourites/`, `favourites/ids/` (D-038)
- `bookings/` and `bookings/<id>/<action>/` (accept, decline, counter, accept_counter, decline_counter, cancel, deliver, complete), `bookings/<id>/payments/`, `bookings/<id>/deliverables/`, `bookings/<id>/review/`, `insights/`
- `projects/`, `projects/<id>/`, `projects/<id>/complete|cancel/`, `projects/<id>/messages/` (D-044)
- `conversations/`, `conversations/<id>/messages/`; WebSockets `/ws/chat/<id>/` and `/ws/projects/<id>/`
- `reports/`

---

## 8. Progress

**Phase 0: planning**
- [x] Project plan drafted (28 Oct 2026)
- [x] College lecture slides reviewed; module requirements captured
- [x] Proposal pitched to the supervisor and accepted, with every feature built so far (D-080) (23 Nov 2026)
- [x] Decide D-012 (mobile scope): rejected, full app for all roles (D-032) (29 Oct 2026)
- [x] Written proposal drafted in the 12-section college structure, with WBS, Gantt chart, UML diagrams and Harvard Anglia references (`docs/proposal/`) (1 Dec 2026)
- [ ] Proposal cover details filled in (supervisor, dates) and submitted; Gantt dates checked against the real deadlines

**Research**
- [ ] Survey and interview questions designed
- [ ] Survey run (target 50+ clients, 30+ creators)
- [ ] 5–10 recent papers read and summarised
- [ ] Competitor analysis confirmed

**Build**
- [ ] Sprint 1: auth + profiles
  - [x] Django + DRF backend in Docker Compose with PostgreSQL (D-014) (28 Oct 2026)
  - [x] Custom user with email login and Client/Creator/Admin roles (D-013) (28 Oct 2026)
  - [x] JWT sign-up, login, refresh and `/me/` API, role permission classes, 15 tests passing (28 Oct 2026)
  - [ ] Google Sign-In
  - [x] Creator profile (bio, location, specialisations, gear, languages) and admin-managed categories (D-015), 28 tests passing (28 Oct 2026)
- [x] Sprint 2: portfolios, image compression, search (D-016, D-017) (28 Oct 2026)
- [x] Sprint 3: chat + booking flow + delivery links (D-018, D-019) (28 Oct 2026)
- [x] Sprint 4: reviews + admin (D-020) (28 Oct 2026)
- [x] Web prototype (Next.js) covering every MVP flow, demo seed data (D-021, D-022), 69 backend tests passing, full client and creator journey checked in a browser (28 Oct 2026)
- [x] Design system per the design playbook (D-023): tokens, typography, dark theme, icons, mobile layouts, accessibility and trust fixes; all colour pairs pass WCAG AA (28 Oct 2026)
- [ ] Keyboard-only and screen-reader walkthrough of the release path (search → profile → booking → status)
- [x] Studios, team invitations, freelancer hiring, payment records, deliverables (D-024 to D-026) (28 Oct 2026)
- [x] Business insights dashboard and CSV ledger (D-027) (28 Oct 2026)
- [x] Marketplace-style header, home page and footer (D-028) (29 Oct 2026)
- [x] httpOnly cookie sign-in with CSRF protection (D-029) and Google Sign-In (D-030), 110 backend tests (29 Oct 2026)
- [x] Google Sign-In switched on: Google OAuth client ID set in `.env` (29 Oct 2026)
- [x] Production Docker setup (Nginx, Daphne, standalone Next.js) and GitHub Actions CI (D-031) (29 Oct 2026)
- [x] GitHub repository created (private) and pushed; CI green (29 Oct 2026)
- [x] Supervisor agrees the scope change (D-024) (23 Nov 2026, D-080)
- [ ] Prototype feedback from supervisor; adjust before the interim report
- [ ] Interim report (25%)
- [x] Mobile app (Expo) for clients, creators and studios: discover, profiles, booking/hiring, deliverables, payments, chat, insights, profile/packages/portfolio/team management (D-032) (29 Oct 2026)
- [x] Modern design pass after Fiverr, Upwork and Lifted: Geist and Fragment Mono fonts, pill buttons, dark footer, web and mobile (D-033) (29 Oct 2026)
- [x] Blue palette and Indeed-style buttons on web and mobile (D-034) (29 Oct 2026)
- [x] Compare two creators (D-035) and floating chat box with the PhotoSathi Helper (D-036); every page checked at desktop and phone width (29 Oct 2026)
- [x] Availability calendar (D-037), saved creators (D-038), profile pictures and Google photos (D-041) on website, app and API; 132 backend tests (29 Oct 2026)
- [x] Phone app matches the website: compare, saved creators, availability, Helper, pictures (D-032) (29 Oct 2026)
- [x] Final-product polish: no "prototype" wording, demo notice only in demo mode (D-039), white background and black text by default (D-040) (29 Oct 2026)
- [x] Header fixes and single theme button (D-042); Log in / Join always visible on phones (29 Oct 2026)
- [x] Content creators, influencers and editors (D-043); projects with hired teams and a live group chat on API, website and app (D-044) (29 Oct 2026)
- [x] Real demo photos and Vibeshots films, Google Drive video links (D-048, D-049) (29 Oct 2026)
- [x] Required profile setup with checklist, web addresses without https:// (D-045); one branch per task (D-046); 154 backend tests (29 Oct 2026)
- [x] Security and QA pass: form limits (D-050), rate limits, token revocation, security headers, safe login redirect, dependency upgrades (D-051); 162 backend tests (30 Oct 2026)
- [x] Dependency warnings cleared: Uvicorn instead of Daphne, black, pip, PostCSS (D-052) (30 Oct 2026)
- [x] Email verification and password reset on API, website and app; emails free through Gmail (D-053) (30 Oct 2026)
- [x] Camera-themed loading animations, placeholder cards, lazy-loaded photos on website and app (D-054) (30 Oct 2026)
- [x] "How it works" as a scroll story with 3D scenes (D-055) (30 Oct 2026)
- [x] Serif headings on website and app, scroll reveals and story call to action on the home page (D-056) (30 Oct 2026)
- [x] Official logo on the website, browser icon and app icons (D-057) (30 Oct 2026)
- [x] Only real, never-repeated photos in the demo; every shoot type has photos (D-058) (30 Oct 2026)
- [x] Admin login limit and two-step sign-in, chat sockets closed when the session ends, blocking in chat (D-059); 193 backend tests (1 Nov 2026)
- [x] In-app notifications with a bell on website and app (D-060); 199 backend tests (1 Nov 2026)
- [x] "Free on" date search and Bikram Sambat dates on website and app (D-061) (1 Nov 2026)
- [x] Review replies and part ratings, cancellation policies, booking reports, hourly reminders on website and app (D-062) (1 Nov 2026)
- [x] Price requests to two or three creators, compared side by side, on API, website and app (D-063) (1 Nov 2026)
- [x] Look-and-feel pass: masonry portfolio, share previews, booking timeline, pull-to-refresh and haptics (D-064) (1 Nov 2026)
- [x] Welcome questions for new clients on website and app, unsent drafts kept on the website (D-065) (1 Nov 2026)
- [x] Sitemap, robots.txt, structured data on profiles, database backup script (D-066) (1 Nov 2026)
- [x] Instrument Serif and Manrope on website and app, changing headline word, compact footer, motion polish (D-067) (2 Nov 2026)
- [x] Bookings of one or several days picked on a calendar, and a Who's free page, on API, website and app (D-068) (2 Nov 2026)
- [x] Landing banner and wedding section, first-visit sign-up popup, black and white footer, side navigation and My studio overview (D-069) (2 Nov 2026)
- [x] Influencer and business sign-up, niches, reels, Influencers page, studio maps (D-070) (2 Nov 2026)
- [x] Change password, Argon2id hashing, one account page for creators (D-071) (2 Nov 2026)
- [x] Drone skill and demo influencers (D-072); influencer follower rule, sorting, views and admin check (D-073); wider layout and ribbons (D-074) (3 Nov 2026)
- [x] Subject-aware photo crops and a wedding section of couples (D-075) (3 Nov 2026)
- [x] Production hardening: rate-limit bypass fix, Redis cache, connection pool, indexes, N+1 fixes, health check, error logs, daily backups, reconnect backoff (D-076) (6 Nov 2026)
- [x] Assistant: plain-language search, similar creators and "Picked for you", project team matcher, optional free language model (D-077) (22 Nov 2026)
- [x] Business manager: jobs incl. outside shoots, team roles and tasks, My tasks, money and profit, staff pay and payroll, stock (D-078) (23 Nov 2026)
- [x] CRM: client list with spend, notes and tags, follow-ups, quotes and invoices as PDFs, automatic follow-ups (D-079) (23 Nov 2026)
- [x] Supervisor agrees the scope changes D-035 to D-045, D-053 to D-058, and everything since (23 Nov 2026, D-080)
- [ ] System workflow for the supervisor: how every part of PhotoSathi works, end to end (asked for on 23 Nov 2026, D-080)
- [ ] Report to the supervisor on the system (asked for on 23 Nov 2026, D-080)
- [x] AI audit and eval set for the assistant; rules-only decision; influencer, empty-brief and Devanagari fixes, evals 100% (D-081) (24 Nov 2026)
- [x] Red-team review: 14 attack tests kept in CI; CSV injection, tokens in logs and Next.js advisories fixed (D-082) (26 Nov 2026)
- [ ] Mobile app tested on real Android and iOS phones (so far: TypeScript, ESLint and the web preview)
- [ ] Phase 2 features
- [ ] Testing: unit, API, end-to-end, security, usability (friends as testers)
- [ ] Final report (40%) + viva (10%)

**Every week:** supervisor meeting, log signed on the spot (minimum 10 across the module).

---

## 9. College requirements, at a glance

| Component | Weight | Note |
|---|---|---|
| Proposal | 5% | 12 sections, realistic Gantt chart, supervisor approval form |
| Interim report | 25% | 3,500 words max; evidence of work done |
| Project folder | 10% | Research evidence plus the software |
| Logs | 10% | Weekly, signed; minimum 10 |
| Final report | 40% | **Must pass.** University structure; 20% plagiarism threshold |
| Viva | 10% | **Must pass.** Working demo; formal attire |

Referencing: **Harvard Anglia.** Deadlines: *still needed from the college.*

---

## 10. Open questions

- Exact deadline dates for the proposal, interim report, final report and viva.
- The university's final report template.
- Ethics form for the survey and interviews.
- Supervisor's view on Scrum (D-011) and on how much AI help with code is allowed (keep a written record of the answer).
