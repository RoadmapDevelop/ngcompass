# The Anatomy of a Good Programming Function

**Status:** Active engineering standard  
**Scope:** Handwritten TypeScript/JavaScript functions and methods in the ngcompass repository  
**Companion docs:** [GUIDELINES.md](../../GUIDELINES.md) (§3.2 Functions and methods, §3.3 Complexity, §14 Pull request checklist)

---

A good function is a **small, cohesive, predictable unit of behavior** that fulfils a clearly defined responsibility, exposes an understandable contract, and hides unnecessary implementation details.

## 1. Anatomical structure

Every function can be examined through five fundamental components:

| Component | Responsibility |
| --- | --- |
| **Name** | Communicates intent |
| **Parameters** | Defines the input contract |
| **Return type** | Defines the output contract |
| **Guard clauses** | Handle exceptional or boundary conditions |
| **Body** | Implements the intended behavior |

## 2. The fundamental principles

- **Single responsibility:** A function should perform one cohesive operation and have one primary reason to change.
- **Expressive naming:** Use names that describe behavior, such as `validateSession` or `collectComponents`, rather than generic names like `processData` or `handleStuff`.
- **Explicit contracts:** Inputs, outputs, failure conditions, and side effects should be clear to the caller.
- **Low complexity:** Minimize branching, nesting, mutable state, and unnecessary dependencies.
- **Consistent level of abstraction:** Avoid mixing high-level business orchestration with low-level implementation details.
- **Predictability:** Prefer deterministic behavior and pure functions wherever practical. Make necessary side effects explicit.
- **Testability:** A function should be straightforward to test independently, with minimal setup and mocking.

## 3. Bad function vs good function

### Bad function

```ts
async function process(data: any) {
  if (data) {
    if (data.items.length > 0) {
      let total = 0;

      for (const item of data.items) {
        total += item.price * item.quantity;
      }

      if (data.premium) {
        total = total * 0.9;
      }

      await database.save({ ...data, total });
      await emailService.send(data.email);

      return total;
    }
  }

  return null;
}
```

**Problems:** multiple responsibilities, weak typing (`any`), deep nesting, magic numbers, ambiguous naming, hidden dependencies, and mixed business logic with infrastructure operations.

### Good function

```ts
const PREMIUM_DISCOUNT = 0.1;

function calculateOrderTotal(order: Order): number {
  const subtotal = calculateSubtotal(order.items);

  return order.premium
    ? subtotal * (1 - PREMIUM_DISCOUNT)
    : subtotal;
}

function calculateSubtotal(items: readonly Item[]): number {
  return items.reduce(
    (total, item) => total + item.price * item.quantity,
    0,
  );
}
```

The orchestration is separated:

```ts
async function placeOrder(order: Order): Promise<Order> {
  const total = calculateOrderTotal(order);
  const savedOrder = await orderRepository.save({
    ...order,
    total,
  });

  await notificationService.sendOrderConfirmation(savedOrder);

  return savedOrder;
}
```

Now each function operates at a consistent level of abstraction. The calculation is independent of the database and notification infrastructure.

> **Note:** In production, monetary calculations should use integer minor units or an appropriate decimal representation rather than floating-point arithmetic.

## 4. Ideal execution flow

```text
1. Validate / Guard   →  Reject invalid inputs or handle boundary conditions early
2. Prepare / Query    →  Gather required inputs or derived facts
3. Transform / Decide →  Execute the core domain logic
4. Perform effects    →  Execute explicit I/O or state mutations (commands/orchestrators only)
5. Return result      →  Return a clear, typed output
```

Not every function requires all five stages. Avoid introducing unnecessary validation, transformations, or abstraction simply to follow a pattern.

## 5. Recommended quality metrics

These targets guide design; the production TypeScript function limits below are enforced by `pnpm check:anatomy` and the architecture test (see [GUIDELINES.md §3.2](../../GUIDELINES.md#32-functions-and-methods)).

| Metric | Preferred target |
| --- | --- |
| **Function length** | 5–20 lines (routine target: 5–25; review over ~30–40) |
| **Parameters** | 0–3 |
| **Nesting depth** | 0–2 levels |
| **Cyclomatic complexity** | Prefer simple control flow; enforced maximum 10 |
| **Responsibilities** | One cohesive responsibility |
| **Abstraction levels** | One |
| **Mutable state** | Minimal |
| **Hidden side effects** | Zero |
| **Comments** | Prefer self-explanatory code; document *why*, not *what* |
| **Dependencies** | As few as necessary |

A well-written 30-line function is better than ten fragmented 3-line functions that make the execution flow difficult to understand.

The scanner also requires explicit return types on exported functions. It scans production `.ts` under `src/`; the enforced limits are 40 physical lines, three parameters, two nesting levels, and complexity 10. The current permanent-exception manifest is empty; a justified permanent exception must have a rationale and bounded ceilings in `tests/architecture/function-anatomy-exceptions.json`.

## 6. The four categories of functions

- **Pure function:** Transforms inputs into outputs without side effects.
  - Examples: `calculateTotal(items)`, `sortDiagnostics(diagnostics)`
- **Query function:** Retrieves information without intentionally modifying business state.
  - Examples: `getRuleListEntries(registry)`, `detectAngularWorkspaceIncludes(cwd)`
- **Command function:** Intentionally modifies state or performs an external action.
  - Examples: `initConfig(options)`, `saveBaseline(input)`
- **Orchestration function:** Coordinates multiple operations to fulfil a use case.
  - Examples: `executeInvestigation(request)`, `runAnalysis(options)`

This separation is particularly useful in modular architectures such as **ngcompass** (and Athena.ai), where pure analysis logic, workspace/AST queries, persistence/reporting commands, and top-level orchestration should remain clearly distinguishable.

## 7. Function quality checklist

Use this checklist when authoring or reviewing functions:

- [ ] The name accurately communicates intent.
- [ ] The function has one cohesive responsibility.
- [ ] Inputs and outputs are explicitly defined.
- [ ] The implementation is easy to read from top to bottom.
- [ ] Nesting and branching are minimal.
- [ ] Side effects are intentional and explicit.
- [ ] All operations belong to the same abstraction level.
- [ ] There are no unnecessary dependencies.
- [ ] The function can be tested independently.
- [ ] There is no unnecessary abstraction or verbosity.

## 8. The golden rule

A function should be:

- **Small enough** to understand easily.
- **Complete enough** to represent meaningful behavior.
- **Independent enough** to test in isolation.
- **Explicit enough** to eliminate ambiguity.
- **Simple enough** to maintain without unnecessary cognitive effort.

The ultimate objective is not fewer lines of code. It is **maximum semantic clarity with minimum accidental complexity.**
