# PhotoSathi developer guide

How the whole system works, why it is built this way, how to run it, and how to fix the usual problems.

> **Use this to learn the code, not as report text.** The college has a 20% AI/plagiarism threshold. Read this, then explain things in your own words in the report and viva. Decisions and their reasons are logged in the [README decision log](../README.md#5-decision-log) (D-001 …); this guide points to them.

---

## Contents

1. [The big picture](#1-the-big-picture)
2. [Tech stack: what, why, and why not something else](#2-tech-stack-what-why-and-why-not-something-else)
3. [Repository tour](#3-repository-tour)
4. [How a request travels through the system](#4-how-a-request-travels-through-the-system)
5. [Backend in depth (Django)](#5-backend-in-depth-django)
6. [Website in depth (Next.js)](#6-website-in-depth-nextjs)
7. [Security, in one place](#7-security-in-one-place)
8. [Docker explained](#8-docker-explained)
9. [Running everything](#9-running-everything)
10. [Common problems and fixes](#10-common-problems-and-fixes)
11. [How to change things (cookbook)](#11-how-to-change-things-cookbook)
12. [Glossary](#12-glossary)
13. [Mobile app](#13-mobile-app)

---

## 1. The big picture

PhotoSathi has **one backend** (D-001) with **two front ends**: the Next.js website and the Expo phone app (D-032). Both call the same API, so every rule lives once, in Django.

```
                         ┌───────────────────────── Docker ─────────────────────────┐
  Browser                │                                                           │
  (website,     HTTP     │  ┌──────────────┐   API calls    ┌──────────────────────┐ │
   chat)   ─────────────►│  │  Next.js     │ ─────────────► │  Django + DRF        │ │
           ◄─────────────│  │  (web)       │  (server-side  │  (backend, Uvicorn)  │ │
                         │  │  pages, UI   │   rendering)   │  rules, data, auth   │ │
           API + WebSocket  └──────────────┘                └───┬───────────┬──────┘ │
           ─────────────────────────────────────────────────►  │           │        │
                         │                       ┌──────────────▼──┐   ┌────▼──────┐ │
                         │                       │  PostgreSQL     │   │  Redis    │ │
                         │                       │  (all data)     │   │  (chat    │ │
                         │                       └─────────────────┘   │  messages │ │
                         │  media/ folder: compressed photos (D-005)   │  between  │ │
                         │                                             │  servers) │ │
                         └─────────────────────────────────────────────┴───────────┘─┘
```

- **The browser** loads pages from Next.js and calls the Django API directly for data (in development on `localhost:8000`; in production through Nginx on the same address).
- **Next.js** draws the pages. Public pages (home, creator profiles) are rendered on the server so search engines can read them (D-004).
- **Django** holds every business rule: who can book, review, see what (Guardrail 3). The website never decides anything important on its own.
- **PostgreSQL** stores everything (users, profiles, bookings, payments...).
- **Redis** passes live chat messages between server processes (D-019).
- **Photos** are compressed and stored on the server's disk (`backend/media/`), not in a paid cloud bucket (D-005, D-006).

In **production** (D-031) one extra piece sits in front: **Nginx**, which sends `/api`, `/admin`, `/ws` to Django, `/static` and `/media` straight from disk, and everything else to Next.js.

---

## 2. Tech stack: what, why, and why not something else

| Part | We use | Why | Why not the alternatives |
|---|---|---|---|
| Backend language/framework | **Python + Django 5.2 LTS** | Veen already knows Django (D-002). It ships an ORM, migrations, an admin site, password hashing and security middleware, which saves weeks. LTS = supported past the FYP. | **Node/Express**: no admin, no ORM by default, more to assemble and learn. **Laravel/PHP, Spring/Java**: new language, no benefit for this project. |
| API layer | **Django REST Framework (DRF)** | The standard REST toolkit for Django: serializers validate input, permissions classes, pagination, browsable API for testing. One API for web and mobile (D-001). | **GraphQL**: more flexible queries, but more complex security and caching; overkill. **Plain Django views**: we'd rewrite what DRF already gives. |
| Database | **PostgreSQL 16** | Data is relational (user → booking → payment → review). Built-in full-text search (D-003), array fields (languages), strong constraints (one review per booking, rating 1–5). | **MySQL**: fine, but weaker full-text search and no array type. **MongoDB**: poor fit for linked records; constraints are harder. **SQLite**: not for multi-user production; tests should match production (D-014). |
| Real-time chat | **Django Channels + Redis** over WebSockets | Keeps chat in the same Django project, database and permission checks (D-019). Redis lets several server processes share messages. | **Socket.io/Node**: a second backend in another language. **Firebase**: vendor lock-in, rules duplicated outside Django. **Polling every few seconds**: slow, wastes mobile data. |
| ASGI server | **Uvicorn** (D-052) | Serves normal HTTP *and* WebSockets from one process, reloads on code edits in development, and needs no Twisted. | **Daphne** (used until D-052): its Twisted dependency had security fixes only in a pre-release; it is still installed in development because `channels.testing` imports it. **Gunicorn** alone can't do WebSockets. |
| Images | **Pillow → WebP** | Compress on the server (2048 px display + 400 px thumbnail, quality 82), fix rotation, strip GPS (D-006). WebP is much smaller than JPEG at the same quality. | **Cloudinary/S3**: paid, and D-005 keeps costs at zero. **Compress in the browser only**: can't be trusted, a user could upload anything. |
| Videos | **YouTube/Vimeo embeds** | Streaming video is hard and expensive; those platforms already do it (D-008). | **Self-hosted video**: storage and transcoding cost. |
| Website framework | **Next.js 15 (React 19), App Router** | Server-side rendering for public pages (SEO), file-based routing, good tooling. React skills transfer to React Native for the mobile app (D-004). | **Plain React (Vite)**: no server rendering, so profiles are invisible to search engines. **Vue/Angular**: no path to React Native. **Django templates**: harder to build a rich, app-like UI and no code sharing with mobile. |
| Language for the website | **TypeScript (strict)** | Types mirror the API (`src/lib/types.ts`), so a wrong field name is caught before the page breaks. | **JavaScript**: same code, but mistakes show up only at runtime. |
| Styling | **Tailwind CSS 4** with our own design tokens (D-023) | Consistent spacing/colour from one set of tokens, light and dark themes, tiny CSS output. | **Bootstrap/MUI**: heavy, look generic, harder to make photography-first. **Hand-written CSS files**: easy to become inconsistent. |
| Icons and fonts | **Lucide**; **Geist, Fragment Mono, Noto Sans Devanagari** via `next/font` (web) and `@expo-google-fonts` (mobile) | One consistent icon set; free fonts close to the paid ones on Upwork and Lifted (D-033), self-hosted so there is no layout jump; Devanagari for Nepali text (D-023). | Mixed icon sets/emoji look unprofessional; Google Fonts `<link>` tags are slower and leak visitor IPs to Google. |
| Authentication | **JWT (SimpleJWT) in httpOnly cookies** + CSRF; Bearer tokens for apps; **Google Sign-In** (google-auth) | Cookies JavaScript can't read stop token theft by injected scripts (D-029). The same JWTs work for the mobile app as a Bearer header. Google login verified on the server (D-030). | **localStorage tokens**: readable by any injected script (the first prototype did this, D-021). **Django sessions only**: awkward for a mobile app. **django-allauth**: heavy, built for server-rendered pages. |
| Containers | **Docker + Docker Compose** | Same versions on every machine with one command; PostgreSQL and Redis need no installing (D-014). | **Installing everything on Windows**: version drift, "works on my machine". |
| Production | **Nginx + Docker Compose** on a Linux server | Free, one public address (cookies first-party, no CORS), serves photos fast from disk (D-031). | **Heroku/Render**: paid tiers. **Kubernetes**: far too complex for an FYP. |
| Quality checks | **black, ruff, Django tests; ESLint, Prettier, tsc, contrast check; GitHub Actions** | Consistent style, bugs caught early, every push checked; evidence of regular development for the college. | No CI = mistakes found late, and the module marks irregular development. |

---

## 3. Repository tour

```
photo app/
├── README.md                  goal, rules, decision log (D-xxx), progress
├── CLAUDE.md                  working rules for the AI pair
├── docker-compose.yml         DEVELOPMENT stack (db, redis, backend, web)
├── docker-compose.prod.yml    PRODUCTION stack (+ nginx)
├── .env.example               every setting, copy to .env
├── deploy/nginx.conf          production reverse proxy
├── .github/workflows/ci.yml   automatic checks on every push
├── docs/DEVELOPER_GUIDE.md    this file
├── backend/                   Django project
│   ├── Dockerfile             dev image (with black/ruff)
│   ├── Dockerfile.prod        production image (Uvicorn, non-root)
│   ├── requirements*.txt      Python packages
│   ├── pyproject.toml         black/ruff settings
│   ├── manage.py              Django's command-line entry point
│   ├── config/                settings.py, urls.py, asgi.py (HTTP + WebSockets)
│   ├── accounts/              users, roles, login cookies, Google sign-in
│   ├── creators/              profiles, studios + teams, packages, portfolio,
│   │                          photo compression, search, demo seed command
│   ├── bookings/              booking state machine, payments, deliverables,
│   │                          insights, availability (D-037)
│   ├── reviews/               reviews after completed bookings
│   ├── chat/                  conversations, messages, WebSocket consumer
│   ├── projects/              projects, hiring a team, group chat (D-044)
│   └── moderation/            reports for admins
├── mobile/                    Expo phone app (see §13)
└── web/                       Next.js website
    ├── Dockerfile             production image
    ├── package.json           npm packages and scripts
    ├── scripts/check-contrast.mjs  WCAG colour check
    └── src/
        ├── app/               one folder per page (App Router)
        │   ├── layout.tsx     fonts, theme, header, footer around every page
        │   ├── page.tsx       home page
        │   ├── creators/      search, profile ([id])
        │   ├── bookings/      list, detail ([id]) with payments/deliverables/crew
        │   ├── messages/      chat
        │   ├── projects/      projects and their group chat (D-044)
        │   ├── compare/, saved/, account/   compare, shortlist, picture
        │   ├── dashboard/     "My studio": profile, packages, portfolio, team
        │   ├── insights/      business dashboard
        │   └── login/, register/
        ├── components/        shared UI (ui.tsx, Dialog, Navbar, footer...)
        └── lib/               api.ts (talks to Django), auth.tsx, types.ts,
                               format.ts, theme.ts, server-api.ts
```

Every Django app has the same files, which makes the backend predictable:

| File | Job |
|---|---|
| `models.py` | Database tables as Python classes. |
| `migrations/` | Step-by-step database changes generated from `models.py`. Never edit old ones. |
| `serializers.py` | Turn models into JSON and validate incoming JSON. |
| `views.py` | The API endpoints: who may call them and what they return. |
| `urls.py` | Which URL goes to which view. |
| `admin.py` | How the model appears in the Django admin. |
| `services.py` / `progress.py` / `insights.py` | Business rules kept out of views so they can be tested and explained on their own. |
| `tests.py`, `test_*.py` | Automated tests. |

---

## 4. How a request travels through the system

### 4.1 Searching for creators

1. You open `/creators?category=wedding`. Next.js serves `web/src/app/creators/page.tsx` (a client component).
2. The page calls `api("/api/v1/creators/?category=wedding")` in `src/lib/api.ts`, which sends `fetch(..., { credentials: "include" })`.
3. Django: `config/urls.py` → `creators/urls.py` → `CreatorProfileListView` in `creators/views.py`.
4. `public_profiles()` builds one SQL query with **subqueries** for starting price, average rating, review count and cover photo (D-017), hiding deactivated accounts.
5. `get_queryset()` adds each filter (full-text search uses PostgreSQL `SearchVector`; category filter uses a subquery so rows aren't duplicated).
6. `CreatorProfileSerializer` turns each profile into JSON; DRF paginates (20 per page).
7. The page renders `CreatorCard` components.

### 4.2 Accepting a booking (the state machine)

1. The creator presses **Accept** on `/bookings/42`. The button exists only because the API listed `accept` in `booking.actions`.
2. The page sends `POST /api/v1/bookings/42/accept/` with the `X-CSRFToken` header.
3. `CookieJWTAuthentication` reads the `ps_access` cookie, finds the user, and runs the CSRF check (D-029).
4. `BookingViewSet.accept` → `_act()` → `get_object()` (404 if you're not part of the booking) → `perform_action()` in `bookings/services.py`.
5. `perform_action` **locks the row** (`select_for_update`), checks `TRANSITIONS["accept"]` (from status *requested*, actor *creator*, to *confirmed*), sets `agreed_price_npr`, saves.
6. The updated booking returns with the new `actions` list, and the page redraws.

### 4.3 Uploading a portfolio photo

1. **My studio → Portfolio**: the file input sends `FormData` (album id + file) to `POST /api/v1/creators/me/photos/`.
2. `PhotoUploadSerializer.validate_file` calls `compress_portfolio_image()` in `creators/media.py`:
   checks size ≤ 25 MB and format (JPEG/PNG/WebP) → applies EXIF rotation → converts colour mode → saves a 2048 px WebP and a 400 px thumbnail **without EXIF**, so GPS is removed → gives them random names.
3. The `Photo` row stores only the two compressed files; the original is thrown away (D-006).
4. In development Django serves `/media/...`; in production Nginx does.

### 4.4 A chat message

1. `/messages?c=9` loads history over REST (`GET /api/v1/conversations/9/messages/`).
2. The page opens `ws://localhost:8000/ws/chat/9/`. The browser sends the `ps_access` cookie with the handshake.
3. `config/asgi.py` routes WebSockets through `AllowedHostsOriginValidator` → `JWTAuthMiddleware` (reads the cookie) → `ChatConsumer`.
4. `ChatConsumer.connect` refuses anyone not in the conversation.
5. Sending: `receive_json` → `save_message()` (same rules as REST) → `group_send` to Redis → every open tab in that conversation gets `chat_message` → the browser appends it.
6. If the socket is down, the page falls back to `POST .../messages/` and keeps the text if that fails too.

### 4.5 Signing in

1. On load, `AuthProvider` (`src/lib/auth.tsx`) calls `GET /api/v1/auth/csrf/`, which sets the readable `csrftoken` cookie, then `GET /auth/me/` to see if you're signed in.
2. Login: `POST /api/v1/auth/login/` with email, password and `X-CSRFToken`. `LoginView` checks CSRF and password, then `set_auth_cookies()` sets **httpOnly** `ps_access` (30 min) and `ps_refresh` (7 days, only sent to `/api/v1/auth/`).
3. When an API call gets 401 after 30 minutes, `api()` calls `POST /auth/refresh/` once and retries.
4. Google: Google's button returns an ID token → `POST /auth/google/` → `verify_google_token()` checks it with Google's keys → `user_from_google()` finds or creates the account (asks first-timers for their role).


### 4.6 Planning a project with a team (D-044)

1. Sita (a client) opens **Projects → Start a project**: `POST /api/v1/projects/` with a title, brief, date, place and budget. `ProjectViewSet.perform_create` checks `user.can_hire` and saves her as the owner.
2. From the project page she taps **Hire a content creator**, which opens search with `?service=content&project=<id>`. On a profile, the booking form pre-selects the project and a role.
3. The request is a normal `POST /api/v1/bookings/` with `project` and `project_role`. `BookingCreateSerializer.validate` refuses someone else's project or a missing role, and `check_available()` still refuses a taken day (D-037).
4. While the request is open, the creator's `role_in_project()` is **invited**: they can read the brief and team, but `can_chat()` is false.
5. When they accept, the booking is **confirmed** and they become a **member**. The project page opens `/ws/projects/<id>/`; `ProjectChatConsumer` lets in only the owner and members, and `save_project_message()` stores each message and bumps the project.
6. Unread counts come from `ProjectReadMark`: opening the chat (`GET .../messages/`) marks it read.

---

## 5. Backend in depth (Django)

### 5.1 Settings (`config/settings.py`)
Everything secret or machine-specific comes from environment variables (`.env`), read by the small `env()` helper, which fails loudly if a required one is missing. Key sections: installed apps, PostgreSQL connection, custom user model, DRF defaults (**every endpoint requires login unless it says otherwise**, pagination 20), JWT lifetimes, CORS + cookie + CSRF settings, Google client ID, and Channels (Redis, or in-memory if `REDIS_URL` is unset).

### 5.2 accounts
- **`User`** (`models.py`): email instead of username; `role` = client / creator / admin (D-013). Helpers: `is_client`, `is_creator`, `is_studio`, `can_hire` (clients and studios).
- **`UserManager`**: lower-cases emails so `Ram@x.com` and `ram@x.com` are one account; superusers always get the Admin role.
- **`permissions.py`**: `IsClient`, `IsCreator`, `IsStudio`, `CanHire`, `IsPlatformAdmin`, reused across apps.
- **`authentication.py`**: `CookieJWTAuthentication` (cookie or Bearer header, CSRF on cookie requests), `set_auth_cookies` / `clear_auth_cookies` (D-029).
- **`google.py`**: verify Google token; find/create user; studios get a studio profile (D-030).
- **Pictures (D-041):** `User.avatar`; `POST/DELETE /auth/me/avatar/` (`AvatarView`) crops uploads to a 400 px square WebP with `creators.media.compress_avatar()`. `google.copy_google_picture()` copies a Google photo once, only from `*.googleusercontent.com` (SSRF guard), and never replaces an upload.
- **`views.py`**: csrf, register, login, refresh, logout, google, me. `token/` and `token/refresh/` (SimpleJWT) stay for apps.
- **Email links (D-053):** `emails.py` makes signed, expiring tokens (Django's password-reset tokens; a separate generator with its own salt for verification) and emails website links: `/verify-email?uid=&token=` and `/reset-password?uid=&token=`. Views: `verify-email/`, `verify-email/resend/` (signed in), `password-reset/` (same reply for every email), `password-reset/confirm/` (sets the password, marks the email verified, revokes every refresh token). `User.email_verified` starts False only for password sign-ups; `permissions.require_verified_email()` blocks starting chats, booking requests and projects until then, and `creators/setup.py` makes it a listing step. Templates: `accounts/templates/accounts/email/`.
- **Security rule to remember:** sign-up can never choose Admin, and `/me/` can never change a role.

### 5.3 creators
- **Models:** `Category` (shoot types, admin-managed), `CreatorProfile` (bio, district from the 77-district list, specialisations, languages array, verified flag, `kind` individual/studio, `business_name`, `website`), `StudioMember` (team: invited/active/declined/listed), `Package` (NPR price + per hour/day/package), `Album`, `Photo` (deletes its files when deleted), `Video`.
- **Services (D-043):** `offers_photo`, `offers_video`, `offers_content` (content creators and influencers), `offers_editing`; influencers add `instagram_url`, `tiktok_url`, `youtube_url` (each checked against its site) and a self-reported `followers` count. Search takes `service=photo|video|content|editing`.
- **Required setup (D-045):** `setup.py` has `setup_missing()` (one profile's checklist, served at `creators/me/setup/`) and `listed()` (the same rule as a database filter). `listed_profiles()` in `views.py` builds on it, and `public_profiles()`, the home tiles, featured videos and booking all use it, so unfinished professionals appear nowhere. The website's `SetupGate` and the app's tab layout send them to their checklist. In tests, `creators/testing.make_listed()` finishes a profile. The API adds `https://` to links typed without it (`with_scheme()` in `serializers.py`).
- **`Favourite`** (D-038): saved creators per account, `FavouriteViewSet` at `/favourites/`.
- **`choices.py`**: districts by province, languages (D-015). The website reads them from `GET /choices/`, never its own copy.
- **`media.py`**: photo compression and YouTube/Vimeo link parsing (D-006, D-008).
- **`views.py`**: categories, showcase tiles, featured videos, search with filters (D-017), profile detail, and the creator's own `me/` endpoints (profile, packages, albums, photos, videos, team, invitations). Every `me/` queryset filters by `request.user`, so other people's data returns 404.
- **`management/commands/seed_demo.py`**: demo world (D-022).

### 5.4 bookings
- **`models.py`**: `Booking` (client = hirer, creator profile, prices, delivery link, status, optional `for_booking` = the studio's client job), `Payment` (records, `confirmed_at`), `Deliverable` (status, due date, optional crew assignment).
- **`services.py`** (D-018): the `TRANSITIONS` table, `allowed_actions()` (drives the buttons), `perform_action()` (row lock + rules), delivery-link check (only Drive/Dropbox/OneDrive https).
- **`progress.py`** (D-026): payment totals, record/confirm/delete payments, deliverable moves (`DELIVERABLE_MOVES`), assignment check.
- **`insights.py`** (D-027): all dashboard figures and the CSV ledger.
- **`availability.py`** (D-037): `BusyDate` days plus confirmed bookings make a day unavailable; `check_available()` refuses requests and second confirmations on a taken day. Public calendar at `creators/<id>/availability/`.
- **Projects link (D-044):** `Booking.project` and `Booking.project_role` tie a hire to a project.
- **`serializers.py`**: `BookingSerializer` adds `my_role`, `actions`, `money`, `progress`, and `crew` (studio-only). `person_name()` shows studios by business name.
- **Privacy rules worth knowing for the viva:** clients never see crew or crew costs; freelancers never see the studio's client; deliverable assignment is hidden from the hirer.

### 5.5 reviews, chat, projects, moderation
- **reviews**: one review per booking (database `OneToOne`), rating 1–5 (validator + database `CheckConstraint`), reason ≥ 30 characters, only the booking's client, only after *completed* (D-009).
- **chat**: `Conversation` (one per client–creator pair), `Message`, `services.save_message()` shared by REST and WebSocket, `ChatConsumer`, cookie/`?token=` middleware.
- **projects** (D-044): `Project` (owner, brief, date, place, budget, status open/done/cancelled), `ProjectMessage`, `ProjectReadMark`. `services.py` holds every access rule: `role_in_project()` (owner / member / invited), `can_chat()`, `save_project_message()`, `unread_count()`. `ProjectViewSet` (list, create, edit, complete, cancel, messages) and `ProjectChatConsumer` both use them, and `config/asgi.py` routes `/ws/projects/<id>/` next to `/ws/chat/<id>/`.
- **notifications** (D-060): `Notification` (recipient, text, what it is about as `target_type` + `target_id`, `count` for merged messages, `is_read`). Other apps never build rows themselves: they call one function per event in `notifications/events.py` (the wording lives there), which uses `notify()` / `notify_messages()` in `services.py`. Opening a booking or chat calls `mark_read()`. API: `GET /notifications/`, `POST /notifications/read/`, `POST /notifications/<id>/read/`.
- **moderation**: `Report` about exactly one creator or review (database constraint); admins work the queue in the Django admin (D-020).

### 5.6 Tests
Every app has tests. Run them all with `docker compose exec backend python manage.py test` (179 tests). They create a temporary PostgreSQL database (`test_photosathi`) and delete it afterwards. Useful patterns:
- `self.client.force_authenticate(user)`: act as a user without logging in.
- `APIClient(enforce_csrf_checks=True)`: behave like a real browser (CSRF tests).
- `mock.patch("accounts.google.verify_google_token")`: test Google sign-in without calling Google.

---

## 6. Website in depth (Next.js)

### 6.1 App Router basics
- Each folder in `src/app/` is a URL. `page.tsx` is the page; `[id]` is a URL parameter.
- **Server components** (no `"use client"` at the top) run on the server: `app/page.tsx`, `creators/[id]/page.tsx`, `SiteFooter`. They fetch with `serverGet()` from `lib/server-api.ts`, which uses `API_INTERNAL_URL` (`http://backend:8000` inside Docker).
- **Client components** (`"use client"`) run in the browser: anything with state, clicks or forms. They use `api()` from `lib/api.ts`.
- You can't pass functions (like a Lucide icon component) from a server component into a client component. That's why `ui.tsx` (server-safe) and `Dialog.tsx` (client) are separate files.

### 6.2 `lib/api.ts`: talking to Django
- `api(path, {method, body})`: sends cookies, adds `X-CSRFToken` on POST/PATCH/DELETE, refreshes once on 401, throws `ApiError` with the DRF error body.
- `fieldErrors(err)`: turns DRF's `{"field": ["message"]}` into `{field: "message"}`, so forms can show each error under its field.
- `mediaUrl(path)`: turns `/media/x.webp` into a full URL (or keeps it relative in production).
- `ensureCsrf()`, `ensureFreshSession()`, `downloadFile()`.

### 6.3 Sign-in state: `lib/auth.tsx`
`AuthProvider` wraps every page (in `layout.tsx`). `useAuth()` gives `user`, `loading`, `login`, `register`, `googleSignIn`, `logout`, `refresh`. Pages that need a signed-in user wrap themselves in `<RequireUser>` (`components/RequireUser.tsx`), which redirects to `/login?next=...`. This is only for a nicer experience: the API enforces the real permissions.

### 6.4 Design system (D-023, D-033, D-034)
- **`app/globals.css`**: colour tokens for light (`:root`) and dark (`[data-theme="dark"]`), mapped to Tailwind classes (`bg-surface`, `text-muted`, `border-line`, `bg-brand`...), the type scale (`.type-h1`, `.type-body`...), radius/shadow tokens, focus ring, reduced-motion rule.
- **`lib/theme.ts` + `ThemeToggle`**: light / dark / device. A tiny script in `<head>` applies the saved theme before the first paint (no white flash).
- **`components/ui.tsx`**: `Button`, `ButtonLink`, `Input`, `Select`, `Textarea`, `Field` (label + hint + error), `Checkbox`, `Card`, `Badge`, `Alert`, `EmptyState`, `Loading` (with `CameraLoader`), `Skeleton`, `VerifiedBadge`, `Rating`, `Stars`, `Price`, `Container`, `PageHeader`.
- **`components/Dialog.tsx`**: native `<dialog>` (focus trap, Escape) and `ConfirmDialog`.
- **Loading and photos (D-054):** `Loading` shows a camera that bobs and flashes; buttons show a turning lens while busy; `CreatorCardSkeletons` shimmer while search or saved lists load; `app/loading.tsx` covers page changes. Use `components/Photo.tsx` instead of `<img>`: it loads lazily, shimmers until the picture arrives and then fades in. `LazyExtras` loads the chat box and compare bar after the page. The app has the same pieces in `mobile/src/components/ui.tsx` (`CameraLoader`, `Skeleton`) and fades photos in with expo-image's `transition`. All animations stop when the device asks for less motion.
- **`npm run check:contrast`**: checks every colour pair against WCAG AA.
- Rule of thumb: never write a hex colour in a component; use a token.
- **Typography (D-056):** `.type-display`, `.type-h1` and `.type-h2` use Playfair Display (`--font-display`) and scale with `clamp()`; `.type-h3` and smaller use Geist; `.type-eyebrow` uses Fragment Mono; `.type-accent` sets an italic accent word. The app mirrors this in `mobile/src/lib/theme.ts` (`fonts.display`). `components/Reveal.tsx` eases home-page sections in as they scroll into view.

### 6.5 Main pages

| Route | File | Notes |
|---|---|---|
| `/` | `app/page.tsx`, `HeroMedia.tsx`, `ShootTypeCarousel.tsx` | Media hero (photos or `NEXT_PUBLIC_HERO_VIDEO_URL`), tiles, videos (D-028). |
| `/creators` | `app/creators/page.tsx` | Filters in the URL; mobile filter sheet. |
| `/creators/[id]` | `page.tsx`, `CreatorActions.tsx`, `Portfolio.tsx` | Server-rendered profile; booking form; studio team. |
| `/bookings`, `/bookings/[id]` | `PaymentsPanel`, `DeliverablesPanel`, `CrewPanel` | Status explained in words; actions from the API. |
| `/messages` | `app/messages/page.tsx` | WebSocket with automatic reconnect. |
| `/dashboard` | `ProfileEditor`, `PackagesEditor`, `PortfolioEditor`, `TeamEditor`, `InvitationsPanel` | "My studio". |
| `/insights` | `app/insights/page.tsx`, `components/MonthlyChart.tsx` | Business figures, CSV export. |
| `/compare` | `app/compare/page.tsx`, `components/Compare.tsx`, `lib/compare.ts` | Two creators side by side; picks kept in localStorage (D-035). |
| `/projects`, `/projects/[id]` | `app/projects/` | Projects, the team and the live group chat (D-044). |
| `/saved` | `app/saved/page.tsx`, `components/FavouriteToggle.tsx`, `lib/favourites.ts` | Saved creators, stored on the account (D-038). |
| `/account` | `app/account/page.tsx`, `components/AvatarEditor.tsx`, `components/Avatar.tsx` | Picture and name for every role (D-041). |
| `/creators/[id]` (calendar), `/dashboard` (Availability tab) | `components/AvailabilityCalendar.tsx`, `components/MonthCalendar.tsx`, `app/dashboard/AvailabilityEditor.tsx` | Busy days and confirmed bookings (D-037). |
| every page | `components/ChatDock.tsx`, `lib/chat.ts`, `lib/helper.ts` | Floating chat box and the rule-based Helper (D-036). Open a chat from code with `openChat(id)`. |

---

## 7. Security, in one place

| Threat | Protection | Where |
|---|---|---|
| Someone reads another person's booking, chat or payments | Every queryset filters by the signed-in user; others get 404 | `views.py` `get_queryset()` methods |
| Someone makes themselves Admin | Sign-up only accepts client/creator/studio; `role` is read-only | `accounts/serializers.py`, `google.py` |
| Token stolen by an injected script | Tokens in httpOnly cookies | `accounts/authentication.py` (D-029) |
| Another website submits forms as you (CSRF) | `X-CSRFToken` header required on cookie requests and sign-in | `enforce_csrf()` |
| Two clicks at once corrupt a booking | Row lock in `perform_action` | `bookings/services.py` |
| Fake reviews | Only the booking's client, only after completed, one per booking | `reviews/views.py`, DB constraints |
| Photo reveals a home location | EXIF/GPS removed | `creators/media.py` |
| Huge "decompression bomb" image | Pixel limit, 25 MB limit | `creators/media.py` |
| Phishing delivery links | Only https Drive/Dropbox/OneDrive | `bookings/services.py` |
| Fake team claims | Invited creators must accept | `creators/views.py` (D-025) |
| Listening to someone else's chat | Socket refused for non-participants; origin check | `chat/consumers.py`, `config/asgi.py` |
| Secrets in Git | `.env` ignored; settings read from the environment | `.gitignore`, `settings.py` |
| Banned creator still visible | Deactivated accounts hidden from all public queries | `public_profiles()` |
| SQL injection | Only the Django ORM, which sends values separately from the query; no raw SQL anywhere | every `views.py` |
| Password guessing, sign-up and message spam | Rate limits per IP or per person; 429 when exceeded (D-051) | `REST_FRAMEWORK` in `settings.py`, `throttle_scope` on views |
| Stolen refresh token reused | Logout revokes it; app refreshes rotate it (D-051) | `LogoutView`, `SIMPLE_JWT`, `token_blacklist` |
| Huge text, zero or negative prices, year-9999 dates | Length limits on every field; money NPR 1 to 10 crore; dates within two years (D-050) | `config/limits.py`, serializers, web `ui.tsx`, app `ui.tsx` |
| Duplicate requests from a double-click | Refused while the first is still waiting | `BookingCreateSerializer.validate()` |
| Clickjacking, MIME sniffing | `X-Frame-Options: DENY`, `nosniff`, CSP, Referrer-Policy (D-051) | `web/next.config.ts` |
| Login link sends you to a fake site | `?next=` must stay on this site | `safeNext()` in `web/src/app/login/page.tsx` |
| Fake sign-ups with someone else's email | Must open the emailed link before messaging, booking or being listed (D-053) | `accounts/emails.py`, `require_verified_email()`, `creators/setup.py` |
| Forgotten password, or a reset link abused | Signed one-time links that expire in a day; same reply for unknown emails; 5 emails an hour; all sessions revoked after a reset (D-053) | `accounts/views.py` |
| Admin password guessed or leaked | 5 failed logins per IP lock the admin for 15 minutes; outside development a code from an authenticator app is needed too (D-059) | `accounts/admin_site.py`, `ADMIN_2FA`, `manage.py admin_2fa` |
| Chat keeps listening after logout or a password reset | Sockets close when their access token expires, on that device's logout, and everywhere after a reset (D-059) | `accounts/sessions.py`, both chat consumers |
| Harassment in chat | Either person can block the other; nobody can send while blocked (D-059) | `chat/models.py` `Block`, `chat/services.py` |
| Finding out who has an account | Password reset never tells; sign-up does (accepted risk, rate limited, D-059) | `accounts/views.py` |
| Passwords leaked from the database | Only Argon2id hashes are stored (older PBKDF2 ones upgrade at login); changing a password needs the current one and signs out other devices (D-071) | `PASSWORD_HASHERS` in `settings.py`, `ChangePasswordView` |
| Libraries with known security holes | Check with `pip-audit` (backend) and `npm audit` (web, mobile) before each release; Uvicorn instead of Daphne/Twisted, PostCSS forced to 8.5.32 (D-052) | `requirements*.txt`, `web/package.json` `overrides` |

---

## 8. Docker explained

**Docker** packs a program and everything it needs (Python, Node, PostgreSQL...) into an **image**. A running image is a **container**. A **volume** is a folder Docker keeps between restarts (the database files, `node_modules`). **Docker Compose** starts several containers together from one YAML file and puts them on a private network where they reach each other by service name (`db`, `redis`, `backend`).

### 8.1 Development: `docker-compose.yml`

| Service | Image | What it does | Key settings |
|---|---|---|---|
| `db` | `postgres:16-alpine` | The database | Data kept in volume `postgres_data`; health check so the backend waits for it. |
| `redis` | `redis:7-alpine` | Chat message broker | Health check. |
| `scheduler` | same image as `backend` | Runs `manage.py send_reminders` every hour: shoot-tomorrow and late-delivery reminders as notifications (D-062). Each is sent once, so restarting it is harmless. |
| `backend` | built from `backend/Dockerfile` | Django on port 8000 | `./backend` is **mounted** into the container, so code edits reload instantly; runs `migrate` then Uvicorn with `--reload` (D-052); in development `config/asgi.py` also serves the admin's CSS. |
| `web` | `node:22-alpine` | Next.js on port 3000 | `./web` mounted; `node_modules` and `.next` live in Docker volumes (faster, and avoids Windows/Linux clashes); `WATCHPACK_POLLING` makes file watching work on Windows. |

### 8.2 Production: `docker-compose.prod.yml`
No code is mounted: images contain the built code. Only Nginx publishes a port. `backend/Dockerfile.prod` collects static files and runs Uvicorn as a non-root user; `web/Dockerfile` builds Next.js in one stage and copies only the result into a small second stage. Volumes: `postgres_data`, `media` (photos), `static` (admin CSS/JS).

### 8.3 Useful Docker commands

```bash
docker compose up -d                       # start everything in the background
docker compose ps                          # what's running
docker compose logs -f backend             # follow backend logs (Ctrl+C to stop)
docker compose exec backend sh             # a shell inside the backend container
docker compose restart backend             # restart one service
docker compose down                        # stop (data kept)
docker compose build backend               # rebuild after changing requirements.txt
```

---

## 9. Running everything

### 9.1 First time
1. Install **Docker Desktop** and start it (wait for "Engine running").
2. In the project folder:
   ```bash
   cp .env.example .env
   ```
   Edit `.env`: set `DJANGO_SECRET_KEY` and `POSTGRES_PASSWORD` to long random values.
3. Start:
   ```bash
   docker compose up --build
   ```
   The first start takes several minutes (images download, npm installs).
4. In a second terminal, load the demo data:
   ```bash
   docker compose exec backend python manage.py seed_demo
   ```
5. Open http://localhost:3000. Demo accounts are in the README ("Demo accounts").

### 9.2 Every day

```bash
docker compose up -d                                          # start
docker compose exec backend python manage.py test             # backend tests
docker compose exec backend sh -c "black . && ruff check ."   # format + lint Python
docker compose exec web npm run lint                          # lint website
docker compose exec web npm run typecheck                     # TypeScript check
docker compose exec web npm run check:contrast                # colour contrast
docker compose exec backend python manage.py seed_demo --reset   # fresh demo data
docker compose exec backend python manage.py createsuperuser  # your own admin
```

After changing a model:
```bash
docker compose exec backend python manage.py makemigrations
docker compose exec backend python manage.py migrate
```

### 9.3 Environment variables

| Variable | Used by | Meaning |
|---|---|---|
| `DJANGO_SECRET_KEY` | backend | Signs tokens and cookies. Long and random; never share. |
| `DJANGO_DEBUG` | backend | `True` in development only. |
| `DJANGO_ALLOWED_HOSTS` | backend | Hostnames Django answers to (include `backend` for Docker). |
| `CORS_ALLOWED_ORIGINS` | backend | Website address(es) allowed to call the API with cookies; also CSRF-trusted. |
| `POSTGRES_*` | db, backend | Database name, user, password, host, port. |
| `REDIS_URL` | backend | Set by Compose; empty = in-memory chat (single process only). |
| `GOOGLE_CLIENT_ID` | backend, web | Google Sign-In; empty = off. |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | backend | Gmail address and app password for sending emails (D-053); empty = emails printed in the backend log. |
| `DEFAULT_FROM_EMAIL` | backend | Sender shown on emails, e.g. `PhotoSathi <you@gmail.com>`. |
| `FRONTEND_URL` | backend | Website address used in email links (`http://localhost:3000` in dev). |
| `AUTH_COOKIE_SECURE` | backend | `True` in production (HTTPS-only cookies). |
| `AUTH_COOKIE_DOMAIN` | backend | Only if the website and API are on different sub-domains. |
| `NEXT_PUBLIC_API_URL` | web | Where the browser finds the API (`http://localhost:8000` in dev, empty in production). |
| `API_INTERNAL_URL` | web | Where the Next.js server finds the API inside Docker. |
| `NEXT_PUBLIC_DEMO_MODE` | web | Shows the "demo data" notice. |
| `NEXT_PUBLIC_HERO_VIDEO_URL` | web | Optional looping video for the home hero. |

### 9.4 Switching on Google Sign-In
1. Go to Google Cloud Console → APIs & Services → Credentials → **Create credentials → OAuth client ID** → type **Web application**.
2. Under **Authorised JavaScript origins** add `http://localhost:3000` (and your production address later).
3. Copy the client ID into `.env` as `GOOGLE_CLIENT_ID=...`.
4. Recreate the containers so both pick it up: `docker compose up -d --force-recreate backend web`.
5. The Google button now appears on the login and sign-up pages.

### 9.4b Sending real emails (D-053)
Without settings, verification and reset emails are printed in the backend log: run `docker compose logs backend` and open the link shown there. To send real emails for free with Gmail (500 a day):
1. Turn on 2-Step Verification on the Google account that will send the emails.
2. Open https://myaccount.google.com/apppasswords, create an app password named "PhotoSathi" and copy the 16 letters.
3. In `.env`: `EMAIL_HOST_USER=you@gmail.com`, `EMAIL_HOST_PASSWORD=<the 16 letters>`, `DEFAULT_FROM_EMAIL=PhotoSathi <you@gmail.com>`, and `FRONTEND_URL` set to the website's public address.
4. Recreate the backend: `docker compose up -d --force-recreate backend`.
5. Changing that Google account's password cancels the app password, and emails stop silently (failures are only logged). Make a new app password if that happens.

### 9.5 Production on a Linux server
1. Install Docker on the server; copy the project (or `git clone`).
2. Create `.env.prod` from `.env.example` with real secrets, `DJANGO_DEBUG=False`, `DJANGO_ALLOWED_HOSTS=yourdomain,backend`, `CORS_ALLOWED_ORIGINS=https://yourdomain`, `AUTH_COOKIE_SECURE=True`.
3. Start:
   ```bash
   docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
   ```
4. Put HTTPS in front (the host's load balancer, or Caddy/Certbot on port 443 forwarding to port 80).
5. Create an admin: `docker compose -f docker-compose.prod.yml exec backend python manage.py createsuperuser`, then give them an authenticator app (D-059): `docker compose -f docker-compose.prod.yml exec backend python manage.py admin_2fa <their email>` prints a key to add to Google or Microsoft Authenticator. The admin login then asks for the 6-digit code too. To try this locally, add `ADMIN_2FA=true` to `.env` and restart the backend.
6. Backups: run `COMPOSE="docker compose -f docker-compose.prod.yml --env-file .env.prod" sh scripts/backup-db.sh` daily (cron), which keeps the newest 14 dumps in `backups/` (D-066; restore steps are at the top of the script), and copy the `media` volume. Set `NEXT_PUBLIC_SITE_URL` to the public address so share previews, the sitemap and robots.txt use it.

### 9.6 Continuous integration
`.github/workflows/ci.yml` runs on every push once the project is on GitHub. A red ❌ on a commit means a check failed: open it on GitHub to see which step, fix it locally with the same command (§9.2), commit and push again.

---

### 9.7 Demo photos (D-048, D-058)

Put gallery folders in `photos/` at the project root (git-ignored; see `photos/README.txt` there for the layout). Docker mounts it into the backend at `/demo-photos`. Then:

```bash
docker compose up -d backend          # picks up the mount
docker compose exec backend python manage.py seed_demo --real-photos
```

This rebuilds every demo creator's portfolio from those photos, removes all drawn photos and drawn initial pictures, and adds Vibeshots Nepal's films, without touching any other data (about 3 minutes). Which photos go to which creator and shoot type is the `REAL_PORTFOLIOS` table in `seed_demo.py`: every shoot type gets its own album of at least four photos, and the command refuses a plan that uses a photo twice. Camera files named `_DSC…` are used even though other names starting with `_` are skipped. On the home page the tile, hero and story scenes take a shoot type's 1st, 2nd and 3rd photos and creator cards each creator's newest, so no photo repeats (`CategoryShowcaseView`).

### 9.8 Working on a task (branches, D-046)

```bash
git switch main && git pull
git switch -c feature/<short-name>     # one branch per task
# ...work, run the checks, commit little and often...
git switch main && git merge --no-ff feature/<short-name>
```

Push the branch (`git push -u origin feature/<short-name>`) to open a pull request instead of merging locally.

---

## 10. Common problems and fixes

| Symptom | Cause | Fix |
|---|---|---|
| `failed to connect to the docker API ... dockerDesktopLinuxEngine` | Docker Desktop isn't running | Start Docker Desktop, wait for "Engine running", try again. |
| `request returned 500 Internal Server Error for API route ... /version` | Docker is still starting | Wait 30–60 seconds. |
| `Bind for 0.0.0.0:5432 failed: port is already allocated` (or 8000/3000) | Another program (a local PostgreSQL, another project) uses the port | Stop that program, or change the left number in `ports:` (e.g. `"5433:5432"`). |
| http://localhost:8000/ shows "Not Found" | Normal: the API has no home page | Use http://localhost:3000 for the site, `/api/v1/...` or `/admin/` on 8000. |
| Website shows old code / changes don't appear | File watching across the Windows mount | Already handled by `WATCHPACK_POLLING`; otherwise `docker compose restart web`. Hard-refresh the browser (Ctrl+Shift+R). |
| `Module not found` after adding an npm package | `node_modules` volume is out of date | `docker compose exec web npm install`, or `docker compose down` then `docker volume rm photoapp_web_node_modules` and `up` again. |
| `ModuleNotFoundError` in Django after editing `requirements.txt` | Image built before the change | `docker compose build backend && docker compose up -d backend`. |
| `relation "..." does not exist` | Migrations not applied | `docker compose exec backend python manage.py migrate`. |
| `You have unapplied migrations` / model change not saved | Migration not created | `makemigrations` then `migrate` (§9.2). Commit the new migration file. |
| `ImproperlyConfigured: Set the DJANGO_SECRET_KEY environment variable` | No `.env` | `cp .env.example .env` and fill it in. |
| 403 **"CSRF failed"** on login or saving | The `csrftoken` cookie is missing, or the site's address isn't in `CORS_ALLOWED_ORIGINS` | Reload the page (it fetches `/auth/csrf/`); check `.env` `CORS_ALLOWED_ORIGINS` matches the address in the browser exactly (including port); recreate the backend container. |
| Logged out after 30 minutes / every 7 days | Access/refresh cookie expired | Normal. The site refreshes automatically for up to 7 days. |
| Browser console: **CORS error** | Website address not allowed | Add it to `CORS_ALLOWED_ORIGINS` in `.env`, then `docker compose up -d --force-recreate backend`. |
| Chat says **"Reconnecting…"** | Backend or Redis down, or signed out | `docker compose ps` (redis/backend running?); `docker compose logs backend`; sign in again. |
| Photos don't show (broken images) | Media files missing (database restored without the media folder), or `DEBUG=False` in development | Run `seed_demo --reset`, or keep `DJANGO_DEBUG=True` in development (in production Nginx serves `/media`). |
| Photo upload says "not a readable image" | File isn't JPEG/PNG/WebP (e.g. HEIC from an iPhone) or is corrupt | Export as JPEG first. |
| Google button doesn't appear | `GOOGLE_CLIENT_ID` empty, or containers not recreated | §9.4. |
| Google popup says "origin not allowed" | Website address missing in Google Cloud Console | Add it under Authorised JavaScript origins. |
| `tsc` errors about `.next/types/... not found` | Old build cache after a restart | Wait for the dev server to finish compiling, then run `npm run typecheck` again (or delete `tsconfig.tsbuildinfo`). |
| A shell script fails with `\r: command not found` | Windows line endings | `.gitattributes` forces LF; re-checkout the file or convert it to LF in your editor. |
| Want to start completely fresh | Old data in the database volume | **This deletes all data:** `docker compose down -v`, then `up --build`, then `seed_demo`. |
| Production: `Permission denied` writing media | Volume owned by root | `docker compose -f docker-compose.prod.yml exec -u root backend chown -R photosathi /app/media`. |

Debugging tools:

```bash
docker compose logs -f backend                                   # errors with tracebacks
docker compose exec backend python manage.py shell               # Python with your models loaded
docker compose exec db psql -U photosathi photosathi             # SQL prompt (\dt lists tables, \q quits)
docker compose exec db pg_dump -U photosathi photosathi > backup.sql   # database backup
```

In the Django shell, for example:
```python
from bookings.models import Booking
Booking.objects.filter(status="confirmed").count()
```

The browser's **DevTools** (F12): *Network* tab shows each API call, its status and response; *Console* shows JavaScript errors; *Application → Cookies* shows `csrftoken` (readable) and `ps_access` / `ps_refresh` (marked HttpOnly).

---

## 11. How to change things (cookbook)

**Add a field to creator profiles** (e.g. `years_experience`):
1. `backend/creators/models.py`: add `years_experience = models.PositiveSmallIntegerField(null=True, blank=True)` with a comment saying why.
2. `makemigrations` + `migrate`.
3. `creators/serializers.py`: add it to `CreatorProfileSerializer.Meta.fields`.
4. `web/src/lib/types.ts`: add `years_experience: number | null;` to `CreatorProfile`.
5. Show it in `creators/[id]/page.tsx`; edit it in `dashboard/ProfileEditor.tsx`.
6. Add a test; run tests, lint, typecheck; commit (`feat(creators): ...`).

**Add an API endpoint:** write the view in the right app's `views.py` (set `permission_classes`, filter the queryset by `request.user` if it's private), add a URL in that app's `urls.py`, write tests, add the TypeScript type, call it with `api()` from a page.

**Add a page:** create `web/src/app/<name>/page.tsx`. Use `"use client"` if it needs state or clicks; wrap it in `<RequireUser>` if it needs sign-in; build it from `components/ui.tsx`; add a link in `Navbar.tsx` or `SiteFooter.tsx`.

**Add a booking status move:** add an entry to `TRANSITIONS` in `bookings/services.py`, an `@action` in `BookingViewSet`, handle any extra input in `perform_action`, and test it. The website shows the new button automatically from `actions`.

**Change a colour:** edit the token in `web/src/app/globals.css` for both themes, then run `npm run check:contrast`.

Then log the decision in the README if it changes how something is built.

---

## 12. Glossary

| Term | Meaning |
|---|---|
| API | The set of URLs the website/app calls to read and change data (`/api/v1/...`). |
| REST | API style: nouns as URLs (`/bookings/`), HTTP methods as verbs (GET read, POST create, PATCH edit, DELETE remove). |
| Serializer | DRF class that turns database objects into JSON and checks incoming JSON. |
| ORM | Django's way to use the database with Python classes instead of SQL. |
| Migration | A file describing a database change; applied with `migrate`. |
| JWT | A signed token proving who you are; expires (access 30 min, refresh 7 days). |
| httpOnly cookie | A cookie the browser sends automatically but page scripts can't read. |
| CSRF | An attack where another site makes your browser send a request; blocked by the `X-CSRFToken` check. |
| CORS | Browser rule about which sites may call an API; set by `CORS_ALLOWED_ORIGINS`. |
| WebSocket | A connection that stays open so the server can push messages (chat). |
| ASGI / Uvicorn | The Python server interface/server that handles HTTP and WebSockets. |
| Channel layer | Redis-backed message bus Channels uses to reach every open chat tab. |
| SSR | Server-side rendering: the page's HTML is built on the server (good for SEO and first load). |
| Server/Client component | Next.js parts that run on the server vs in the browser. |
| Design token | A named value (colour, spacing) used everywhere instead of raw numbers. |
| WCAG AA | Accessibility standard; e.g. text contrast at least 4.5:1. |
| Container / image / volume | Running program / its packaged template / Docker-managed saved folder. |
| CI | Continuous integration: automatic checks on every push. |

---

## 13. Mobile app

The phone app in `mobile/` (D-032) does everything the website does for clients, creators and studios. It is a separate front end on the **same API**, so the rules you learned in §5 apply unchanged.

**Stack:** Expo SDK 58, React Native, Expo Router (file-based screens, like Next.js), TypeScript, `expo-secure-store` (encrypted token storage), `expo-image-picker` (camera roll), `expo-image` (fast cached images), `@expo/vector-icons` (Feather icons).

**Why Expo:** one JavaScript/TypeScript codebase for Android and iOS, and React knowledge carries over from the website (D-004). Expo Go lets you run it on a phone without Android Studio or Xcode. *Why not Flutter:* a second language (Dart). *Why not native Kotlin/Swift:* two separate apps to build.

**How sign-in differs from the website:** phones have no browser cookies, so the app uses the Bearer route (D-029):
1. `lib/auth.tsx` `login()` → `POST /api/v1/auth/token/` → access + refresh tokens.
2. `lib/api.ts` stores them with SecureStore (Android Keystore / iOS Keychain), and sends `Authorization: Bearer <access>` on every request with `credentials: "omit"`, so the website's cookie and CSRF rules never apply.
3. On a 401 it calls `/auth/token/refresh/` once and retries.
4. Chat opens `ws://.../ws/chat/<id>/?token=<access>`; `chat/middleware.py` accepts the query token when no cookie is present.

**Screens** (`src/app/`): tabs for Discover, Bookings, Messages, Insights and Account; stacked screens for a creator profile, a booking (actions, deliverables, payments, crew, review), a chat, and studio management (profile, packages, portfolio upload, team, invitations). `components/ui.tsx` mirrors the website's design system: same colours (`lib/theme.ts`), 48 pt buttons, labelled fields with errors underneath, status shown with words.

**Also in the app** (same API as the website): compare two creators (`app/compare.tsx`), saved creators (`app/saved.tsx`), availability (`app/studio/availability.tsx`), the PhotoSathi Helper (`app/helper.tsx`, rules shared with the website in `lib/helper.ts`), profile pictures (`components/AvatarEditor.tsx`), and projects with their group chat (`app/projects/`, D-044). Every tab's top bar shows Log in / Sign up, or your picture once signed in.

**`useApi(path)`** (`lib/useApi.ts`) loads data and reloads it whenever the screen comes back into view, so lists are fresh after you change something on another screen.

**Running it:** see [mobile/README.md](../mobile/README.md). Quick version: `docker compose up -d`, then `cd mobile && npm install && npx expo start`, then press `a` (Android emulator), `w` (web preview), or scan the QR code with Expo Go after setting `EXPO_PUBLIC_API_URL` to your computer's LAN address.

**Common mobile problems:**

| Symptom | Fix |
|---|---|
| "We couldn't reach PhotoSathi" on a phone | The phone can't see `localhost`. Start Expo with `EXPO_PUBLIC_API_URL=http://<your PC's LAN IP>:8000`, add that IP to `DJANGO_ALLOWED_HOSTS` in `.env`, recreate the backend, use the same Wi-Fi, allow port 8000 in the firewall. |
| `DisallowedHost` / 400 Bad Request from Django | The phone's address isn't in `DJANGO_ALLOWED_HOSTS`. |
| Android emulator can't connect | The emulator reaches your computer as `10.0.2.2` (already the default); keep `10.0.2.2` in `DJANGO_ALLOWED_HOSTS`. |
| Web preview: CORS error | `http://localhost:8081` must be in `CORS_ALLOWED_ORIGINS`. |
| Web preview signs out on reload | Expected: SecureStore doesn't exist on the web, so tokens live in memory there. Phones keep them. |
| Photo upload fails with "not a readable image" | iPhones may save HEIC; Expo usually converts, but if not, pick a JPEG/PNG. |
| "Expo Go doesn't support this module" | A package needs native code not in Expo Go; build a development build (`npx expo run:android`) or use EAS Build. |
| Red screen "Unable to resolve module" | Run `npx expo install` (not `npm install`) for Expo packages, then restart with `npx expo start -c` (clears the cache). |

**Building an installable app:** use EAS (`npx eas-cli@latest build -p android --profile preview`) to get an APK for testers, after setting `EXPO_PUBLIC_API_URL` to the production address.
