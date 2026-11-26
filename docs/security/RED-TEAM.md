# Red-team report: PhotoSathi

Date: 26 Nov 2026 · Code: `main` at `d07b47d` plus branch `security/red-team` · Decision: README D-082

Authorised self-test of PhotoSathi by its owner, run against the local development stack only. Nothing was sent to any real person or outside service.

## 1. Scope and method

| Area | How it was tested |
|---|---|
| Access control (IDOR) | 13 attack tests (`backend/redteam/tests.py`): two attacker accounts, a client and a creator, try to read, change, delete or act on another user's bookings, payments, deliverables, chats, projects, notifications, saved creators, calendar, packages, studio invitations and business records (jobs, clients, quotes and invoices, tasks, money, stock). |
| Mass assignment | Attackers try to make themselves admin, mark their own email verified, change their email, verify their own creator profile or follower count, register as admin, create a booking already confirmed or for someone else, and book a hidden or banned creator. |
| Business logic | Reviewing someone else's booking, reviewing before completion, confirming your own payment, accepting someone else's studio invitation, linking other owners' records into your own tasks, money lines and invoices. |
| Injection | CSV export, PDF generation, smart search and team matcher (prompt-injection and SQL-like input in the AI eval set, `backend/evals/datasets/search_adversarial.jsonl`), website rendering of user text. |
| Tokens and secrets | Committed secrets, where login tokens end up (logs, URLs), app token storage, signed PDF links. |
| Uploads and SSRF | Photo and avatar limits, image-bomb protection, the Google Maps short-link resolver, delivery links. |
| Dependencies | `npm audit` on the website and the app. |
| Earlier rounds | Rate-limit bypass and other infrastructure gaps fixed in D-076; admin 2FA and session handling in D-051 and D-059. |

## 2. Results

**Held (no finding):** every access-control and mass-assignment attack was refused. Other users' ids lead to "not found", owner-only fields are read-only, a booking always starts as a request from the person signed in, and only the other side can confirm a payment. Linking someone else's job or client into your own records is rejected. Prompt-injection and SQL-like searches produce no filters. No secrets are committed (only `.env.example`). The app keeps tokens in the phone's encrypted SecureStore. Uploads are size-capped and protected against image bombs. The map-link resolver only ever calls Google's short-link hosts.

### Findings, all fixed

| # | Finding | Severity | Fix | Test |
|---|---|---|---|---|
| 1 | **CSV formula injection.** The payments CSV export wrote the other party's name and payment note as typed. A client could record a payment note such as `=HYPERLINK("http://evil…")`, which would run when the creator opened their ledger in Excel or Google Sheets. | Medium | Text cells starting with `= + - @`, tab or carriage return get a leading apostrophe, so spreadsheets show them as text (`bookings/insights.py`, `safe_cell`). | `redteam.tests.ExportInjectionTests` |
| 2 | **Login tokens in server logs.** The app opens chat sockets as `/ws/…?token=<access token>`, and Nginx's access log records the full address, so working 30-minute login tokens were written to log files. | Medium | Chat socket requests are logged without the query string (`deploy/nginx.conf`, `log_format no_query`). Uvicorn's own access log was already off. | `nginx -t` |
| 3 | **Vulnerable Next.js.** Next.js 15.5.28 had three moderate advisories, including response injection between clients in self-hosted apps, which is how PhotoSathi runs. | Medium | Updated to 15.5.29; `npm audit --omit=dev` now reports 0 vulnerabilities for the website. | `npm audit` |

### Accepted risks (documented, not changed)

| Risk | Why it's accepted |
|---|---|
| **Sign-up reveals whether an email is registered** ("An account with this email exists"). | Needed so people know to log in instead; sign-up is rate limited to 20 an hour per address. Password reset already gives the same answer for every email. |
| **Signed PDF links put a token in the address.** | The token only opens one PDF for 10 minutes and is signed, so it can't be changed or reused later. |
| **App build tools have advisories** (Expo CLI, glob, minimatch, zod; 2 high, 8 moderate). | They run on the developer's computer while building, not inside the app on phones. Fixing needs a major Expo upgrade; revisit before release. |
| **No Content-Security-Policy header.** | React escapes all user text, and the only raw HTML (structured data on profiles) is escaped. A strict policy needs testing against Google Sign-In, YouTube and map embeds first. Recommended before going public. |
| **Python packages not scanned.** | `pip-audit` isn't installed and installing packages was blocked in this session. Run it in CI or before release. |

## 3. How to re-run

```bash
docker compose exec backend python manage.py test redteam
docker compose exec backend python manage.py run_evals --sha <commit>
```

```bash
docker compose exec web npm audit --omit=dev
```

The red-team tests run with the rest of the backend tests in CI, so any change that reopens one of these holes fails the build.
