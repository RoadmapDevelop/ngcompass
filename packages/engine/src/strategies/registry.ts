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

/**
 * Creates a fresh, instance-scoped ExecutionStrategyRegistry.
 * Strategies with higher numeric `priority` win ties; equal priorities preserve registration order.
 */
export function createExecutionStrategyRegistry(
  initialStrategies: ReadonlyArray<ExecutionStrategy> = []
): ExecutionStrategyRegistry {
  const entries: Array<{ readonly strategy: ExecutionStrategy; readonly order: number }> = [];
  let nextOrder = 0;

  const sortEntries = (): void => {
    entries.sort((a, b) => {
      const priorityDiff = (b.strategy.priority ?? 0) - (a.strategy.priority ?? 0);
      return priorityDiff !== 0 ? priorityDiff : a.order - b.order;
    });
  };

  const register = (strategy: ExecutionStrategy): void => {
    const existingIndex = entries.findIndex((e) => e.strategy.id === strategy.id);
    if (existingIndex >= 0) {
      entries[existingIndex] = { strategy, order: entries[existingIndex].order };
    } else {
      entries.push({ strategy, order: nextOrder++ });
    }
    sortEntries();
  };

  for (const strategy of initialStrategies) {
    register(strategy);
  }

  const select = (
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): ExecutionStrategy | undefined => {
    for (const { strategy } of entries) {
      if (
        strategy.capabilityClasses.includes(slice.capabilityClass) &&
        strategy.supports(slice, context)
      ) {
        return strategy;
      }
    }
    return undefined;
  };

  const selectOrThrow = (
    slice: ExecutionPlanSlice,
    context: ExecutionStrategyContext
  ): ExecutionStrategy => {
    const selected = select(slice, context);
    if (!selected) {
      throw new Error(
        `No execution strategy registered for capability class "${slice.capabilityClass}"`
      );
    }
    return selected;
  };

  const list = (
    capabilityClass?: ExecutionCapabilityClass
  ): ReadonlyArray<ExecutionStrategy> => {
    if (!capabilityClass) {
      return entries.map((e) => e.strategy);
    }
    return entries
      .filter((e) => e.strategy.capabilityClasses.includes(capabilityClass))
      .map((e) => e.strategy);
  };

  return {
    register,
    select,
    selectOrThrow,
    list,
  };
}
