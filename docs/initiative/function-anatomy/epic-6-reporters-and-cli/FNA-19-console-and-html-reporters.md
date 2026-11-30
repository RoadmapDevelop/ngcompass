# FNA-19 — Refactor `src/reporters/console/`, `formatting/`, and `html/`

| Field | Value |
| --- | --- |
| **Epic** | [Epic 6 — Reporters & CLI](./EPIC.md) |
| **Size** | `M` |
| **Priority** | P1 |
| **Status** | Open |
| **Dependencies** | `FNA-02` |

## Context & Goal

Console and HTML reporters mix view-model bucketing, formatting, and large HTML/SVG/JS string builders.

## Primary Hotspots

- `src/reporters/html/template.ts` — `buildHtml` (238L, 5 params)
- `src/reporters/html/script.ts` — `buildScript` (121L)
- `src/reporters/html/charts.ts` — `buildSeverityChart` (71L)
- `src/reporters/html/view-model.ts` — `bucketFiles` (49L, nest=3)
- `src/reporters/console/console-reporter.ts` — `report` (71L)
- `src/reporters/formatting/code-frame.ts` — `renderCodeFrame` (61L, 4 params)
- `src/reporters/console/diagnostic-formatter.ts` — `renderCompactBlocks` (nest=3), `renderRichBlocks` (4 params)

## Scope & Tasks

- [ ] Decompose `buildHtml` into cohesive section builders (head/styles, header/summary, charts, diagnostics table, footer) and pass a single `HtmlReportViewModel` parameter instead of 5 positional params.
- [ ] Evaluate `buildScript` (embedded client JS template literal): decompose logical sections or record a single reviewed `permanentException` if splitting hurts readability.
- [ ] Flatten `bucketFiles`, `report`, `renderCodeFrame`, `renderCompactBlocks`, and `renderRichBlocks`; group >3 params into typed formatting options.
- [ ] Remove covered entries from `tests/architecture/function-anatomy-exceptions.json`.

## Functional Parity Requirements

- Console, code-frame, and HTML reporter outputs match golden fixtures byte-for-byte.

## Acceptance Criteria (Definition of Done)

- [ ] Zero unreviewed legacy manifest entries remain for `console/`, `formatting/`, and `html/`.
- [ ] Console and HTML reporter tests pass cleanly.
- [ ] `pnpm build`, `pnpm typecheck`, and `pnpm test` pass cleanly.
