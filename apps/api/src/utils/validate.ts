import type { ZodTypeAny, z } from 'zod';
import { badRequest } from './errors';

/** Parse untrusted input; unknown keys are stripped, failures become a 400 with field messages. */
export function parse<S extends ZodTypeAny>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fields = result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    throw badRequest(fields[0]?.message ?? 'Invalid input', { fields });
  }
  return result.data;
}
