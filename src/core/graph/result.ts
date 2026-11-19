import type { GraphError, GraphErrorCode } from './types';

export function ok<T>(value: T): { ok: true; value: T } {
  return { ok: true, value };
}

export function fail(code: GraphErrorCode, message: string): { ok: false; error: GraphError } {
  return { ok: false, error: { code, message } };
}
