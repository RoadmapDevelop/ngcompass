# Epic 5 — Analysis Artifact Store & Infrastructure Ports

- **Phase:** Phase 5
- **Status:** Todo
- **Estimated Effort:** 7–10 dev-days (3–5 days AI-assisted)
- **Parent Initiative:** [NgCompass Architecture Redesign](../README.md)
- **Standards:** [GUIDELINES.md](../../../../GUIDELINES.md) · [architecture-redesign.md](../../architecture-redesign.md)

## Objective

Introduce real-boundary infrastructure ports (`FileSystemPort`, `CachePort`, `WorkerPort`, `GitPort`), centralize lazy parsing/deduplication/caching/invalidation in `AnalysisArtifactStore`, and eliminate remaining direct `node:fs` leaks from domain modules and reporters.

## Functional Parity Gate

> Cold/warm/incremental cache hits, cache schema versioning, baseline-after-cache ordering, and HTML/console code-frame rendering behave identically.

## Exit Criterion

Every file or project artifact is computed at most once per run, persistent cache invalidation is centralized and mutation-tested, and domain/reporter packages have zero direct `node:fs` or cache-driver coupling.

## Tickets (5)

| Ticket | Title | Size | Priority | Dependencies | Status |
| --- | --- | :---: | :---: | --- | :---: |
| [`ARC-21`](./ARC-21-infrastructure-ports-and-adapters.md) | Define FileSystemPort, CachePort, WorkerPort, GitPort + Node & in-memory adapters | `M` | P1 | `ARC-20` | Done |
| [`ARC-22`](./ARC-22-analysis-artifact-store-core.md) | Implement AnalysisArtifactStore with lazy materialization and deduplication | `M` | P1 | `ARC-21` | Done |
| [`ARC-23`](./ARC-23-wrap-parsers-as-artifact-providers.md) | Wrap Oxc TS/JS, CSS, and Angular parsers as ArtifactProviders | `M` | P1 | `ARC-22` | Done |
| [`ARC-24`](./ARC-24-persistent-cache-behind-artifact-store.md) | Move persistent disk cache and versioned cache keys behind AnalysisArtifactStore | `M` | P1 | `ARC-23` | Todo |
| [`ARC-25`](./ARC-25-artifact-metrics-and-invalidation-tests.md) | Add artifact-level metrics and cache-invalidation mutation tests | `S` | P1 | `ARC-24` | Todo |

## Epic Verification Checklist

- [ ] All child tickets merged and passing `pnpm build`, `pnpm typecheck`, and `pnpm test`.
- [ ] Golden functional parity suite (`ARC-01`) passes with zero unintended diagnostic, CLI, JSON, SARIF, or exit-code diffs.
- [ ] Performance & memory benchmarks (`ARC-02`) show no unapproved regressions.
- [ ] Architecture & 300-line structure checks (`ARC-03`) pass.
- [ ] Epic Exit Criterion verified.

