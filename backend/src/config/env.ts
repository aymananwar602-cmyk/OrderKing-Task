import { existsSync } from 'node:fs';
import { z } from 'zod';

if (existsSync('.env')) process.loadEnvFile('.env');

const optional = z.string().transform((value) => value.trim() || undefined).optional();

const schema = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  SUPABASE_PUBLIC_URL: optional.pipe(z.url().optional()),
  HOST: z.string().default('0.0.0.0'),
  /** Header in which the hosting proxy puts the real client address, for rate limits. */
  CLIENT_IP_HEADER: optional.transform((value) => value?.toLowerCase()),
  PORT: z.coerce.number().int().default(4000),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((value) => value.split(',').map((origin) => origin.trim()).filter(Boolean)),
  PASSWORD_RESET_REDIRECT_URL: z.url().default('http://localhost:5173/reset-password'),
  OVERDUE_CHECK_SECONDS: z.coerce.number().int().min(0).default(60),
  EXPO_ACCESS_TOKEN: optional,
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error(`Invalid environment. See .env.example.\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}

export const env = parsed.data;
