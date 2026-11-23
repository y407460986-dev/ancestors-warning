// Result helpers in the graph's `Result` shape. Messages name ids only, never names or health details.
import type { GraphError, GraphErrorCode, PersonId } from '../graph';

export function ok<T>(value: T): { ok: true; value: T } {
  return { ok: true, value };
}

export function fail(code: GraphErrorCode, message: string): { ok: false; error: GraphError } {
  return { ok: false, error: { code, message } };
}

/** Quoted id for error messages. */
export function quoteId(id: PersonId): string {
  return JSON.stringify(id);
}
