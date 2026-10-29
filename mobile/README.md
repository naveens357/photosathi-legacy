# PhotoSathi mobile app

The Expo (React Native) app for clients, creators and studios (D-032). It uses the same Django API as the website (D-001). See the main [README](../README.md) and the [developer guide](../docs/DEVELOPER_GUIDE.md#13-mobile-app) for details.

## Run it

1. Start the backend first, from the project root: `docker compose up -d`.
2. Install packages (first time only):
   ```bash
   cd mobile
   npm install
   ```
3. Start Expo:
   ```bash
   npx expo start
   ```
4. Then pick one:
   - **Phone:** install **Expo Go**, scan the QR code. Set the API address to your computer's LAN IP first (see below).
   - **Android emulator:** press `a`. The app reaches your computer at `10.0.2.2:8000` automatically.
   - **Web preview** (quick checks only): press `w`, or open http://localhost:8081. Tokens are kept in memory there, so a page reload signs you out.

## Using a real phone

The phone must reach Django on your computer:

1. Find your computer's LAN IP (Windows: `ipconfig`, look for IPv4, e.g. `192.168.1.20`).
2. In the project root `.env`, add it to `DJANGO_ALLOWED_HOSTS`, then `docker compose up -d --force-recreate backend`.
3. Start Expo with the address:
   ```bash
   EXPO_PUBLIC_API_URL=http://192.168.1.20:8000 npx expo start
   ```
   On PowerShell: `$env:EXPO_PUBLIC_API_URL="http://192.168.1.20:8000"; npx expo start`.
4. Phone and computer must be on the same Wi-Fi. Allow port 8000 through the Windows firewall if asked.

## Checks

```bash
npx tsc --noEmit   # types
npx eslint src     # lint
```

## Structure

```
src/
├── app/                 one file per screen (Expo Router)
│   ├── _layout.tsx      sign-in state, theme, screen stack
│   ├── (tabs)/          Discover, Bookings, Messages, Insights, Account
│   ├── sign-in.tsx, register.tsx
│   ├── creator/[id].tsx profile, book / hire (optionally into a project) / message
│   ├── booking/[id].tsx actions, deliverables, payments, crew, review
│   ├── chat/[id].tsx    live chat (WebSocket)
│   ├── projects/        project list + "Start a project", one project with team and group chat (D-044)
│   └── studio/          profile (services, social links, followers), packages, portfolio, team, invitations
├── components/          ui.tsx (design system), cards, badges
└── lib/                 api.ts (Bearer tokens in SecureStore), auth.tsx, types.ts, format.ts, theme.ts
```
