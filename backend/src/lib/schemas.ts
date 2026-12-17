import { z } from 'zod';

export const idParams = z.object({ id: z.uuid() });

export const pagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});

const MAX_DAYS = 92;

export const period = z.object({
  from: z.iso.date().describe('First day, YYYY-MM-DD'),
  to: z.iso.date().describe('Last day, YYYY-MM-DD'),
});

/** Checks that a from/to period is ordered and short enough to report on. */
export const limitPeriod = <Query extends z.ZodType<{ from: string; to: string }>>(query: Query) =>
  query
    .refine(({ from, to }) => from <= to, {
      path: ['from'],
      message: 'The start date must not be after the end date',
    })
    .refine(({ from, to }) => Date.parse(to) - Date.parse(from) < MAX_DAYS * 86_400_000, {
      path: ['to'],
      message: `Choose a period of at most ${MAX_DAYS} days`,
    });
