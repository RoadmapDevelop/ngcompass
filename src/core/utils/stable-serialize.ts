export class SerializationError extends Error {
  constructor(
    message: string,
    public readonly path: string[]
  ) {
    super(message);
    this.name = 'SerializationError';
  }
}

function serializePrimitive(value: unknown, path: string[]): string | null {
  if (value === null) return 'null';
  if (value === undefined) {
    throw new SerializationError('undefined is not a valid hash input', path);
  }
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'function') {
    throw new SerializationError('Functions are not valid hash inputs', path);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new SerializationError(
        `Non-finite number (${String(value)}) is not a valid hash input`,
        path
      );
    }
    return String(value);
  }
  return null;
}

function serializeArray(
  items: readonly unknown[],
  path: string[],
  seen: WeakSet<object>
): string {
  const serialized = items.map((item, idx) =>
    stableSerialize(item, [...path, String(idx)], seen)
  );
  return `[${serialized.join(',')}]`;
}

function serializeRecord(
  record: Record<string, unknown>,
  path: string[],
  seen: WeakSet<object>
): string {
  const pairs: string[] = [];
  for (const key of Object.keys(record).sort()) {
    const entry = record[key];
    if (entry === undefined) continue;
    pairs.push(
      `${JSON.stringify(key)}:${stableSerialize(entry, [...path, key], seen)}`
    );
  }
  return `{${pairs.join(',')}}`;
}

export const stableSerialize = (
  value: unknown,
  _path: string[] = [],
  _seen: WeakSet<object> = new WeakSet()
): string => {
  const primitive = serializePrimitive(value, _path);
  if (primitive !== null) return primitive;
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value instanceof RegExp) return JSON.stringify(value.toString());
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);

  if (_seen.has(value)) {
    throw new SerializationError(
      `Circular reference detected at path: ${_path.join('.') || '(root)'}`,
      _path
    );
  }

  _seen.add(value);
  const result = Array.isArray(value)
    ? serializeArray(value, _path, _seen)
    : serializeRecord(value as Record<string, unknown>, _path, _seen);
  _seen.delete(value);
  return result;
};
