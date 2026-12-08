export function attempt(fn) {
  try {
    const value = fn();
    if (value && typeof value.then === 'function') {
      return value.then(resolved => ({ ok: true, value: resolved }), error => failure(error));
    }
    return { ok: true, value };
  } catch (error) {
    return failure(error);
  }
}

function failure(error) {
  return { ok: false, error: `${error?.name ?? 'Error'}: ${error?.message ?? String(error)}`.slice(0, 300) };
}

export function describe(value) {
  if (value === null || typeof value !== 'object') return { type: typeof value, value };
  const prototype = Object.getPrototypeOf(value);
  return {
    type: 'object',
    prototype: prototype === null ? 'null' : prototype === Object.prototype ? 'Object' : prototype.constructor?.name ?? 'other',
    keys: Object.keys(value),
    frozen: Object.isFrozen(value),
  };
}
