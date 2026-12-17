import type { PostgrestError } from '@supabase/supabase-js';
import { STATUS_CODES } from 'node:http';

/** An error whose message is safe and useful to show to the person using the app. */
export class AppError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const errorBody = (statusCode: number, message: string) => ({
  statusCode,
  error: STATUS_CODES[statusCode] ?? 'Error',
  message,
});

const POSTGRES_ERRORS: Record<string, [status: number, message: string]> = {
  '23505': [409, 'That already exists'],
  '23503': [400, 'A linked record does not exist'],
  '23514': [400, 'One of the values is not allowed'],
  PGRST116: [404, 'Not found'],
};

/** Turns a database error into an AppError. Unknown ones stay plain errors and become a logged 500. */
function fromDatabase(error: PostgrestError): Error {
  // Our SQL functions raise PTxxx, where xxx is the HTTP status and the message is meant for users.
  const raised = /^PT(\d{3})$/.exec(error.code);
  if (raised) return new AppError(Number(raised[1]), error.message);
  if (error.code === '42501') return new AppError(403, 'You do not have access to this');

  const known = POSTGRES_ERRORS[error.code];
  if (known) return new AppError(...known);
  return new Error(`Database error ${error.code}: ${error.message}`, { cause: error });
}

export function throwIfError(error: PostgrestError | null): void {
  if (error) throw fromDatabase(error);
}

/** Unwraps a Supabase response: returns the data or throws. */
export function unwrap<Result extends { data: unknown; error: PostgrestError | null }>(
  result: Result,
): Extract<Result, { error: null }>['data'] {
  throwIfError(result.error);
  return result.data;
}
