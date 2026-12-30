# Bhag-Batoara (ভাগ-বাটোয়ারা)

Helps a family in Bangladesh turn inheritance shares into a division of plots, flats and cash that every heir accepts.

**Live site:** https://bhag-batoara.vercel.app

Inheritance shares say how much each heir gets, but not who gets which plot. In Bhag-Batoara, each heir privately enters what every item is worth to them. The app then compares possible divisions, and nothing is final until every heir accepts.

The most important promise: **nobody can read another heir's private values.**

> The app does not give legal or religious rulings, and it does not replace a registered deed. Use made-up families only.

## Status

| Part | State |
| --- | --- |
| Home page in Bangla | Done |
| Database tables with Row Level Security | Done |
| Login refresh, and `/cases` sends signed-out visitors to `/login` | Done |
| Permission helpers and shared error format for routes | Done |
| Demo family script | Done |
| Read rules, and routes for cases, invites, rounds, values and votes | Done |
| Share rules, fairness solver, and the heirs and options screens | Done |
| Property routes and screen | Done, with photo upload |
| Fixed Bangla explanation of a division | Done |
| Login, case list, case home, values and vote screens | Done |
| Final summary screen, with print | Done |
| Gemini: reading documents and explaining results | Built, not tested with a real key yet |

Update this table in the pull request that finishes a part.

## Built with

Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, Supabase (Postgres and login), Zod and Vitest. Hosted on Vercel.

## Run it on your laptop

You need Node.js 22.18 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The home page works without any keys.

On Windows, if PowerShell says that running scripts is disabled, type `npm.cmd` instead of `npm`.

### Settings in `.env.local`

This repo is public, so never commit `.env.local` or paste a secret into a chat. Get the Supabase values from the project dashboard, under API Keys.

| Name | Used for | Secret? |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Address of the Supabase project | No |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Login, and reads that the access rules allow | No |
| `SUPABASE_SECRET_KEY` | Server work and the demo script. It ignores every access rule. | **Yes** |
| `INPUT_HASH_SECRET` | The solver, to mark which values it used | **Yes** |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Reading a sample paper and explaining a result. The app works without them. | Key: **yes** |
| `ALLOW_DEMO_SEED`, `DEMO_PASSWORD` | The demo script on your laptop. Never add these to Vercel. | Password: **yes** |

Never put `NEXT_PUBLIC_` in front of a secret. It would show the value to every visitor.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app on your laptop |
| `npm run build`, `npm start` | Builds and runs the production version |
| `npm run lint` | Checks code style |
| `npm run typecheck` | Checks types |
| `npm test` | Runs the tests. They need no keys and no real database. |
| `npm run seed:demo` | Adds the demo family |

## Demo family

This adds one mediator, four heirs and six items, all made up. Set `ALLOW_DEMO_SEED=true` and a `DEMO_PASSWORD` of at least 12 characters in `.env.local`, then run one of these:

```bash
npm run seed:demo                    # shares and items
npm run seed:demo -- --with-values   # also opens round one with every value
```

It prints the login emails. If the family is already there, it changes nothing. Set `ALLOW_DEMO_SEED` back to `false` afterwards.

## Folders

```text
app/cases/[caseId]/   screens for one case
app/api/              server routes
lib/contracts.ts      names and types that all parts share
lib/shares/           share rules and number formatting
lib/solver/           fairness solver
lib/ai/               fixed explanation, and sample papers for testing
lib/supabase/
  client.ts           Supabase in the browser
  server.ts           Supabase as the signed-in user
  admin.ts            Supabase with the secret key, server only
  guards.ts           who may do what in a case
  api.ts              request checks and the shared error format
  proxy.ts            login refresh and the /cases redirect
  database.types.ts   types for the tables
proxy.ts              runs the login refresh on each request
scripts/seed-demo.mts the demo family
supabase/migrations/  every database change
tests/                tests, grouped by part
```

## Database

| Tables | What they hold |
| --- | --- |
| `cases`, `heirs`, `invites` | The family, their shares and invite links |
| `assets` | Up to eight plots, flats or other items per case |
| `rounds`, `valuations` | Each round and the heirs' **private** values |
| `proposals`, `allocations`, `transfers` | Possible divisions, who gets what, and cash |
| `votes`, `events` | Accept or object, and the case history |

A case can have up to five heirs and one round in progress. Amounts are whole taka.

## Privacy rules for code

1. In a route, call `requireMember`, `requireMediator` or `requireHeir` before `createAdminClient()`.
2. Take `heirId` from the helper, never from the browser.
3. Never return or log rows from `valuations`, and never put an amount in `events`.
4. Wrap routes in `handleRoute`, so database errors never reach the user.
5. Change the database only with a new file in `supabase/migrations`, never in the dashboard. Turn on Row Level Security for every new table.

## Before each pull request

Work on your own branch and open a pull request into `main`. Run these first. GitHub runs the same checks.

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Deployment

The site runs on Vercel and the database on Supabase, both in Singapore. Merging into `main` does **not** update them. After a merge, the person who owns the deployment updates the database first and then the site.
