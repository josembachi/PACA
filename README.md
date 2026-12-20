# PACA

PACA — Plataforma Aberta de Conhecimento e Aprendizagem — is a modern educational platform designed to connect students, teachers, communities, and learning experiences in one environment.

## Overview

PACA brings together:

- **Learning**: courses, lessons, classroom flows, and progress tracking
- **Collaboration**: communities, messaging, and group interactions
- **Work & opportunities**: tutors, jobs, contracts, and professional matching
- **Finance**: secure payments, milestones, and payouts
- **AI**: contextual study assistance and learning support

## Core capabilities

- **Authentication & profiles** with role-based experiences for students and teachers
- **Course catalog and learning journeys**
- **Tutor and student discovery**
- **Messaging and collaboration tools**
- **Contract management and milestone flows**
- **Admin dashboard** for moderation and platform settings
- **AI-powered educational assistant**

## Tech Stack

- **Frontend**: Next.js 14, React 18, Tailwind CSS 3
- **Backend**: Supabase (Auth, Database, Storage, Realtime, Edge Functions)
- **Payments**: provider abstraction; production payment processing requires a configured provider and verified server-side callbacks
- **AI**: Groq and OpenAI integrations
- **TypeScript**: full application typing

## Getting Started

### Prerequisites

- Node.js 18+
- npm
- Supabase project

### Installation

```bash
cd /home/jose/PACA/PACA
npm install
cp .env.example .env
npm run dev -- --hostname 0.0.0.0 --port 3000
```

Open [http://localhost:3000](http://localhost:3000) to view the app.

## Environment

Configure the required variables in `.env` for Supabase, AI, and local app settings before enabling full platform features. Keep service-role and payment-provider secrets on the server; never expose them through `NEXT_PUBLIC_*` variables or client-side HTML.

## Production readiness

The standalone PACA Mobile v6 screen keeps authentication inside the profile, then uses Supabase for free-explanation search, course discovery and enrolment, private messaging, personal study reminders, notifications, and free text-course publishing by approved tutors. Tutor profiles are changed through authenticated RPCs; verification remains controlled by the platform, and only verified tutors can publish or appear in public discovery. Database writes use authenticated policies or transactional RPC functions. Live calls, file uploads, and payment/card actions remain unavailable until their production services are configured; the app does not claim that those actions succeeded.

The schema and seed content are local until the migrations are applied to the intended Supabase project. This environment has no database connection credentials or working Supabase CLI binary, so no remote schema changes have been made. Before releasing it as a production app:

1. Apply `supabase/migrations/00000000000000_paca_core_schema.sql` first, then apply the remaining migrations in version order, including `supabase/migrations/20261211000000_mobile_production_database.sql`, through the project's approved database deployment process.
2. Verify the tables, Row Level Security policies, triggers, and RPC functions against the intended Supabase project and test with separate student, tutor, and anonymous accounts.
3. Configure and test a payment provider's server-side credentials, callbacks, idempotency, and reconciliation before enabling deposits, withdrawals, paid enrolments, or escrow. Card payments remain disabled.
4. Configure and test any live-call and file-storage providers before enabling those controls in the app.

The production build command alone does not deploy database migrations, configure payment providers, or make unavailable services production-ready.

The mobile HTML's Tailwind stylesheet and Supabase browser client are generated/copied from the locked npm dependencies during `npm run build`. The public Supabase URL and anon key are generated into a local asset from the `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` environment variables; never place service-role or payment secrets in client-side configuration. The APK packages these assets locally instead of relying on third-party CDNs at startup.

## Deployment

```bash
npm run build
npm start
```

## License

MIT License - see [LICENSE](LICENSE) for details.
