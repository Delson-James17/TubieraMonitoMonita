# 🎄 Secret Santa Draw App

## UI refresh

The app now includes a responsive forest-green theme, scrolling mobile layouts,
accessible form labels, participant search, live participant counts, unique-name
validation, password visibility, and invite copying from the event dashboard.
Participants can reveal and hide their recipient. Event creation converts local
expiration dates to UTC; both public pages check expiration.

Run `npm install`, then `npm run dev`. Validate with `npm run build` and `npm run lint`.
Configure `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your local `.env`.

Security setup: run [`supabase/secure_reveal.sql`](supabase/secure_reveal.sql) in
the Supabase SQL editor before deploying. Reveal pages then use private random
participant tokens, and the public event page no longer lists participant names.
Copy each participant's private link from the organizer dashboard after unlocking
assignments, and send it only to that participant. Existing name-based reveal URLs
will stop working. Keep organizer row-level security policies enabled and limited
to events owned by the signed-in user. The browser expiration check is a UI rule;
the reveal database function also checks expiration. Draw updates still use
separate requests, so an interrupted draw can leave partial assignments.

A modern **Secret Santa web application** built with **React, TypeScript, Supabase, and Bootstrap**.  
It allows admins to create Secret Santa events, share them via link or QR code, and lets participants reveal their assigned recipient — **without needing an account**.

---

## ✨ Features

### 👤 Admin Features
- 🔐 Secure login & registration (Supabase Auth)
- 🎁 Create Secret Santa events
- 👥 Add participants
- 🔄 Run a **perfect derangement draw** (no self-picks, no duplicates)
- 📊 Admin dashboard to view results
- ⏳ Event expiration support
- 🚪 Logout

### 🎅 Participant Features (No Login Required)
- 🔗 Open a private participant link from the organizer
- 🎉 Reveal your Secret Santa recipient
- ❄️ Clean, distraction-free UI (no navbar)

### 🎨 UI & UX
- Christmas-themed design 🎄
- Responsive (mobile & desktop)
- Minimal layout for participants
- Admin-only navigation
- Glassmorphism cards & festive styling

---

## 🧠 Key Concepts Used

- **Perfect Derangement Algorithm**
  - Ensures:
    - No participant draws themselves
    - No duplicate assignments
- **Route-based Layouts**
  - Admin layout (with header)
  - Public layout (no navbar)
- **Strict TypeScript + ESLint**
- **Supabase Backend**
  - Auth
  - Database
  - Row-based filtering

---

## 🏗️ Tech Stack

| Layer | Technology |
|-----|-----------|
Frontend | React + TypeScript |
Routing | React Router v6 |
Styling | Bootstrap 5 |
Backend | Supabase |
Auth | Supabase Auth |
Database | PostgreSQL (Supabase) |
Deployment | Vercel / Netlify |

---

## 📁 Project Structure

src/
├─ components/
│ └─ AdminRoute.tsx
├─ context/
│ ├─ AuthContext.ts
│ ├─ AuthProvider.tsx
│ └─ useAuth.ts
├─ lib/
│ └─ supabaseClient.ts
├─ pages/
│ ├─ AuthPage.tsx
│ ├─ CreateEventPage.tsx
│ ├─ AdminDashboardPage.tsx
│ ├─ EventPage.tsx
│ └─ RevealPage.tsx
├─ utils/
│ └─ derangement.ts
├─ App.tsx
└─ main.tsx

---

## 🔐 Authentication Flow

- **Admins**
  - Must log in to create and manage events
- **Participants**
  - No login required
  - Access events via public links

## Ninong Roulette

Before using the roulette admin page, run [`supabase/ninong_roulette.sql`](supabase/ninong_roulette.sql)
in the Supabase SQL editor. Sign in and open **Ninong Roulette** in the app
navigation to create a contest, wheel entries, participants, and attempts. The
admin can review or change unplayed assignments, add people and prize entries,
and add attempts. Share each participant's private link from the results table;
the base contest URL alone does not reveal or allow a spin. Spin requests run
through database functions that save one predetermined assignment per attempt
and serialize concurrent requests for the same participant. Results are
available in the admin history and in the participant's link after refresh.

---

## 🔄 Draw Logic (Perfect Shuffle)

The app uses a **derangement algorithm** to ensure fairness:

Delson → Hazel
Hazel → James
James → Aira
Aira → Delson

Rules:
- ❌ No self-assignment
- ❌ No duplicate receivers
- ✅ Everyone gets exactly one person

---

## 🔗 Routes Overview

| Route | Description |
|-----|------------|
`/` | Create event (admin) |
`/auth` | Login / Register |
`/admin` | Admin dashboard |
`/event/:id` | Public participant page |
`/reveal/:eventId/:token` | Reveal Secret Santa |

---

## 🚀 Getting Started

### 1️⃣ Clone the repository

---

## 🗄️ Supabase Tables (Example)

### `events`
- `id`
- `title`
- `created_by`
- `created_at`
- `expires_at`

### `participants`
- `id`
- `event_id`
- `name`
- `assigned_to`

---

## 🔒 Security Notes

- Admin-only write operations
- Public read-only access for events
- Participants can only view their result
- No sensitive data exposed

---

## 📱 Mobile Friendly

- Fully responsive
- Touch-friendly buttons
- Optimized for QR code access

---

## 🌟 Future Enhancements

- 🎊 Confetti & sound effects on reveal
- 📤 Email notifications
- 🎟️ Event password protection
- 📆 Scheduled auto-draw
- 👨‍👩‍👧‍👦 Group limits

---

## 👨‍💻 Author

**Delson James Tubiera**  
Full-Stack Developer  
React • TypeScript • Supabase • .NET • Node.js

---

## 📜 License

MIT License — free to use, modify, and share.
