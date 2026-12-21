# NASCH documentation

> Drafted 2026-12-22. Start with `../CLAUDE.md`. Status: **proposed, awaiting owner validation** — no application code written yet.

When code and a document disagree, that is a bug in the document: fix it in the same change.

## Living documents

| File | Answers | Update when |
|---|---|---|
| [`PROJECT_CONTEXT.md`](PROJECT_CONTEXT.md) | How is it built and why? Decisions D-xx, deviations, audit | an architectural decision changes |
| [`PROGRESS_TRACKER.md`](PROGRESS_TRACKER.md) | What is done, and how far (Not Started … Verified)? | a unit of work finishes |
| [`OPEN_ITEMS.md`](OPEN_ITEMS.md) | What is unresolved: questions, risks, assumptions | something is opened or closed |
| [`IMPLEMENTATION_ROADMAP.md`](IMPLEMENTATION_ROADMAP.md) | What comes next? Phases, modules M-xx, Phase 1 plan | a milestone moves |

## Reference documents

| File | Contents |
|---|---|
| [`PRODUCT_REQUIREMENTS.md`](PRODUCT_REQUIREMENTS.md) | Prioritised requirements (P0–P3) condensed from the master prompt |
| [`SYSTEM_ARCHITECTURE.md`](SYSTEM_ARCHITECTURE.md) | Apps, folder layout, module dependency map, request/order/payment flows, cross-cutting concerns |
| [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md) | Conventions, model inventory per Prisma file, ER diagrams, key relationships |
| [`API_SPECIFICATION.md`](API_SPECIFICATION.md) | Envelope, conventions, endpoint inventory with permissions and phases |
| [`ORDER_LIFECYCLE.md`](ORDER_LIFECYCLE.md) | Order/payment/shipment/return state machines, timeline, placement guarantees |
| [`SECURITY.md`](SECURITY.md) | Auth, RBAC, input, payments, data protection, audit, threat checklist |
| [`DEPLOYMENT.md`](DEPLOYMENT.md) | Environments, topology, Neon specifics, env vars, CI/CD, backups, observability |

## Created later

`RUNBOOK.md` (operations, restore drill log) · `CLOSED_ITEMS.md` · `modules/NN-*.md` (one per module as it is built:
purpose, what exists, what remains, decisions, known issues, test status) · `qa/` (browser QA harness and results).
