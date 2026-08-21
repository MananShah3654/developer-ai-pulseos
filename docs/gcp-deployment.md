# GCP Deployment

> **Status:** stub — not yet implemented.
> **Filled in by:** Milestone 12 — Production Hardening.
>
> Created in Milestone 0 so later milestones append to a known file instead
> of inventing a new one. Product-level source of truth remains
> [architecture.md](architecture.md); this file holds implementation detail.

## Current state (Milestone 0)

No GCP resources are provisioned. The repository contains only the pieces
needed to deploy later:

- `Dockerfile` — Cloud Run compatible image (listens on `$PORT`, stateless,
  non-root, health endpoint at `/api/health`).
- `.env.example` — the variables a deployed instance expects.
- `.github/workflows/ci.yml` — builds the image on every push, but never
  pushes or deploys it.

## Intended pipeline (§60)

```text
GitHub → CI (lint, typecheck, test, build) → Docker image
       → Artifact Registry → Cloud Run
```

## Deployment authorization

Production deployment must be an explicit, human-triggered step. No coding
agent and no automatic merge may deploy production (§60, §68).

## Resources to provision

_Not yet defined._
