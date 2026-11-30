---
name: anatomy-of-a-good-function
description: >-
  Applies NgCompass's function design standards (structure, single
  responsibility, abstraction levels, quality metrics, pure/query/command/
  orchestration separation, and 10-point review checklist). Use whenever
  writing, refactoring, decomposing, or reviewing TypeScript/JavaScript
  functions and methods.
---

# Anatomy of a Good Function

Authoritative reference: `docs/guides/anatomy-of-a-good-function.md` (companion to `GUIDELINES.md` §3.2, §3.3, §14).

## 1. Five Anatomical Components

Design every function around five clear parts:

| Component | Responsibility |
| --- | --- |
| **Name** | Communicates intent (`validateSession`, `collectComponents`, never `processData` / `handleStuff`) |
| **Parameters** | Explicit, strongly typed input contract (prefer 0–3; use a named typed object for cohesive concepts, never generic option bags) |
| **Return type** | Explicit output contract (required on exported functions and module contracts) |
| **Guard clauses** | Handle invalid inputs and boundary conditions early to keep nesting flat |
| **Body** | Implements one cohesive behavior at a single level of abstraction |

## 2. Core Design Principles

1. **Single responsibility:** One cohesive operation, one primary reason to change.
2. **Explicit contracts:** Clear inputs, outputs, failure modes, and side effects; zero `any`.
3. **Low complexity:** Minimize branching, nesting (0–2 levels), mutable state, and dependencies.
4. **Consistent abstraction level:** Never mix high-level orchestration with low-level loops, parsing, or I/O.
5. **Predictability:** Prefer deterministic pure functions; make side effects explicit.
6. **Testability:** Independently testable with minimal setup and mocking.

## 3. Ideal Execution Flow

```text
Validate / Guard → Prepare / Query → Transform / Decide → Explicit side effects (if any) → Return
```

Skip stages a function does not need—never add boilerplate validation or abstraction just to fit a pattern.

## 4. Target Quality Metrics (Heuristics)

- **Length:** 5–20 lines preferred (routine target 5–25; review over ~30–40). A clear 30-line function beats ten fragmented 3-line functions.
- **Parameters:** 0–3.
- **Nesting depth:** 0–2 levels.
- **Cyclomatic complexity:** 1–5.
- **Hidden side effects:** Zero.
- **Comments:** Prefer self-explanatory code; document *why*, not *what*.

## 5. Separate the Four Function Categories

Keep these roles distinct across modular boundaries:

- **Pure:** Transforms inputs into outputs with zero side effects (`calculateOrderTotal`, `sortDiagnostics`).
- **Query:** Retrieves information without modifying business state (`findSessionById`, `resolveWorkspaceConfig`).
- **Command:** Intentionally mutates state or performs external I/O (`deleteSession`, `writeCacheEntry`).
- **Orchestration:** Coordinates named steps to fulfil a use case (`placeOrder`, `runAnalysis`).

## 6. 10-Point Function Review Checklist

Verify before finishing any function write or refactor:

- [ ] Name accurately communicates intent.
- [ ] Single cohesive responsibility.
- [ ] Inputs and outputs are explicitly defined.
- [ ] Easy to read from top to bottom.
- [ ] Minimal nesting and branching (guard clauses used where helpful).
- [ ] Side effects are intentional and explicit.
- [ ] All operations stay at the same level of abstraction.
- [ ] No unnecessary dependencies.
- [ ] Testable independently without heavy mocking.
- [ ] No unnecessary abstraction or verbosity.

**Golden rule:** Optimize for **maximum semantic clarity with minimum accidental complexity**—not merely fewer lines of code.
