# Page Pulse

Page Pulse is a React + TypeScript workspace for the production-grade URL audit challenge. The app ships a working demo UI, a deterministic audit engine for local validation, meaningful tests, and the documentation needed to reason about the production backend.

## Run it

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` - start the local app
- `npm run build` - type-check and build for production
- `npm run test` - run the test suite
- `npm run test:watch` - keep tests running in watch mode

## API contract

The production service contract is documented in [docs/api-contract.md](docs/api-contract.md). The app itself includes a deterministic service model in `src/lib/pagePulseService.ts` so the UI and tests can run without a backend.

## Deliverable docs

- [Architecture](docs/architecture.md)
- [Technology decisions](docs/technology-decision-record.md)
- [Failure modes](docs/failure-mode-analysis.md)
- [Observability and rollback](docs/observability-and-rollback.md)
- [API contract](docs/api-contract.md)

## Notes

This workspace is intentionally structured so a backend can be added later without changing the UI layer. The current app is runnable as a standalone React project.