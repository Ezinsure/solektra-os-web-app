# Solektra OS Frontend

Web application for Solektra OS. It talks to the backend only through the versioned API.

## Setup

1. Copy environment defaults:

```bash
cp .env.example .env
```

`VITE_API_URL=/api/v1` uses the Vite development proxy so session cookies stay on the frontend origin.

2. Install and start:

```bash
npm install
npm run dev
```

The application runs at `http://localhost:5173`. Start the backend separately.

## Checks

```bash
npm test
npm run lint
npm run typecheck
npm run build
```

## Boundaries

This repository is independent of the backend repository. Product documentation lives outside this repository in `../doc` and is not part of this Git history.
