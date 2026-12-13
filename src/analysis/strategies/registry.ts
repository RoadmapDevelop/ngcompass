import type {
  ExecutionCapabilityClass,
  ExecutionPlanSlice,
  ExecutionStrategy,
  ExecutionStrategyContext,
} from './contracts.js';

/**
 * Registry that selects the highest-priority ExecutionStrategy supporting a slice.
 */
export interface ExecutionStrategyRegistry {
  register(strategy: ExecutionStrategy): void;
  select(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): ExecutionStrategy | undefined;
  selectOrThrow(
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): ExecutionStrategy;
  list(
    capabilityClass?: ExecutionCapabilityClass
  ): ReadonlyArray<ExecutionStrategy>;
}

interface StrategyEntry {
  readonly strategy: ExecutionStrategy;
  readonly order: number;
}

function sortStrategyEntries(entries: StrategyEntry[]): void {
  entries.sort((a, b) => {
    const priorityDiff = (b.strategy.priority ?? 0) - (a.strategy.priority ?? 0);
    return priorityDiff !== 0 ? priorityDiff : a.order - b.order;
  });
}

function selectStrategyEntry(
  entries: readonly StrategyEntry[],
  slice: ExecutionPlanSlice,
  context: ExecutionStrategyContext
): ExecutionStrategy | undefined {
  for (const { strategy } of entries) {
    if (
      strategy.capabilityClasses.includes(slice.capabilityClass) &&
      strategy.supports(slice, context)
    ) {
      return strategy;
    }
  }
  return undefined;
}

function listStrategyEntries(
  entries: readonly StrategyEntry[],
  capabilityClass?: ExecutionCapabilityClass
): ReadonlyArray<ExecutionStrategy> {
  if (!capabilityClass) return entries.map((e) => e.strategy);
  return entries
    .filter((e) => e.strategy.capabilityClasses.includes(capabilityClass))
    .map((e) => e.strategy);
}

/**
 * Creates a fresh, instance-scoped ExecutionStrategyRegistry.
 * Strategies with higher numeric `priority` win ties; equal priorities preserve registration order.
 */
export function createExecutionStrategyRegistry(
  initialStrategies: ReadonlyArray<ExecutionStrategy> = []
): ExecutionStrategyRegistry {
  const entries: StrategyEntry[] = [];
  let nextOrder = 0;

  const register = (strategy: ExecutionStrategy): void => {
    const existingIndex = entries.findIndex((e) => e.strategy.id === strategy.id);
    if (existingIndex >= 0) {
      entries[existingIndex] = { strategy, order: entries[existingIndex].order };
    } else {
      entries.push({ strategy, order: nextOrder++ });
    }
    sortStrategyEntries(entries);
  };

  for (const strategy of initialStrategies) register(strategy);

  const select = (
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): ExecutionStrategy | undefined => selectStrategyEntry(entries, slice, context);

  return {
    register,
    select,
    selectOrThrow: (slice, context): ExecutionStrategy => {
      const selected = select(slice, context);
      if (!selected) {
        throw new Error(
          `No execution strategy registered for capability class "${slice.capabilityClass}"`
        );
      }
      return selected;
    },
    list: (capabilityClass) => listStrategyEntries(entries, capabilityClass),
  };
}
