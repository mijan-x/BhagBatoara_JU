# Bhag-Batoara

Helps a family in Bangladesh turn inheritance shares into a division of plots, flats and cash that every heir accepts.

## Run it on your laptop

You need Node.js 22.18 or newer.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Ask Member 2 for the values that go in `.env.local`, and never commit that file.

## Before each pull request

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
