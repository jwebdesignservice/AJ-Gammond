# AJ Gammond - Safety & Maintenance Checklist

A mobile-first web app for daily safety and maintenance checks.

## Features

- **User Authentication** - Secure login/registration via Supabase Auth
- **Daily Checklist Form** - Tap-friendly Yes/No checkboxes for site induction and machine checks
- **Photo/Video Uploads** - Attach evidence to submissions
- **User Dashboard** - View past submissions and admin feedback
- **Admin Dashboard** - Review all submissions, filter, search, approve/reject, add notes

## Tech Stack

- **Frontend:** Next.js 16 (App Router), TypeScript, Tailwind CSS
- **Backend:** Supabase (Auth, Database, Storage)
- **Icons:** Lucide React

## Getting Started

### 1. Clone the repo

```bash
git clone https://github.com/jwebdesignservice/AJ-Gammond.git
cd AJ-Gammond
npm install
```

### 2. Set up Supabase

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to SQL Editor and run the contents of `supabase/schema.sql`
3. Copy your project URL and anon key from Settings > API

### 3. Configure environment

```bash
cp .env.example .env.local
```

Edit `.env.local` with your Supabase credentials:

```
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### 4. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

### 5. Create an admin user

1. Register a normal user account
2. In Supabase Dashboard, go to Table Editor > profiles
3. Find your user and change `role` from `user` to `admin`

## Deployment

Deploy to Vercel:

```bash
vercel
```

Make sure to add your environment variables in Vercel project settings.

## Design

- **Colors:** White background, dark green (#1B4332) primary
- **Border radius:** 4px on all elements
- **Mobile-first:** Large tap targets, responsive layout
