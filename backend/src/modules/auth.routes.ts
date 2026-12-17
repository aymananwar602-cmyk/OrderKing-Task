import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { env } from '../config/env.js';
import { AppError, unwrap } from '../lib/errors.js';
import { createAuthClient } from '../lib/supabase.js';
import { authenticate, userOf } from '../plugins/auth.js';

const email = z.email('Enter a valid email address').trim().toLowerCase();
const name = z.string().trim().min(1, 'Enter your name').max(80);

/** Guessing passwords should be slow, so these routes get a much lower limit than the rest. */
const strictLimit = { rateLimit: { max: 20, timeWindow: '1 minute' } };

const toSession = (session: { access_token: string; expires_at?: number }) => ({
  access_token: session.access_token,
  expires_at: session.expires_at ?? Math.floor(Date.now() / 1000) + 3600,
});

export const authRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    '/auth/register',
    {
      config: strictLimit,
      schema: {
        tags: ['Auth'],
        summary: 'Create a cleaning staff account',
        body: z.object({ name, email, password: z.string().min(8, 'Use at least 8 characters').max(72) }),
      },
    },
    async (request, reply) => {
      const { data, error } = await createAuthClient().auth.signUp({
        email: request.body.email,
        password: request.body.password,
        options: { data: { name: request.body.name } },
      });
      if (error) {
        if (error.code === 'user_already_exists') {
          throw new AppError(409, 'An account with this email already exists. Sign in instead.');
        }
        if (error.code === 'over_email_send_rate_limit') {
          throw new AppError(429, 'Too many confirmation emails were sent. Try again in an hour, or ask your admin.');
        }
        throw authFailure(error);
      }
      // With email confirmation switched on there is no session until the link is opened.
      return reply.code(201).send({ session: data.session ? toSession(data.session) : null });
    },
  );

  app.post(
    '/auth/login',
    {
      config: strictLimit,
      schema: {
        tags: ['Auth'],
        summary: 'Sign in and receive a JWT',
        body: z.object({ email, password: z.string().min(1, 'Enter your password').max(72) }),
      },
    },
    async (request) => {
      const { data, error } = await createAuthClient().auth.signInWithPassword(request.body);
      if (error?.code === 'invalid_credentials') throw new AppError(401, 'Email or password is incorrect');
      if (error?.code === 'email_not_confirmed') {
        throw new AppError(403, 'Confirm your email first. The link is in your inbox.');
      }
      if (error) throw authFailure(error);
      return { session: toSession(data.session) };
    },
  );

  app.post(
    '/auth/forgot-password',
    {
      config: strictLimit,
      schema: { tags: ['Auth'], summary: 'Send a password reset email', body: z.object({ email }) },
    },
    async (request) => {
      const { error } = await createAuthClient().auth.resetPasswordForEmail(request.body.email, {
        redirectTo: env.PASSWORD_RESET_REDIRECT_URL,
      });
      if (error) request.log.warn(error, 'Password reset email was not sent');
      // Same answer either way, so this route cannot be used to find out who has an account.
      return { message: 'If this email has an account, a reset link is on its way.' };
    },
  );

  app.get(
    '/auth/me',
    { preHandler: authenticate, schema: { tags: ['Auth'], summary: 'Current user with role' } },
    async (request) => {
      const { id, db } = userOf(request);
      return unwrap(await db.from('profiles').select('id, name, email, role, created_at').eq('id', id).single());
    },
  );
};

function authFailure(error: { status?: number; message: string }): Error {
  const status = error.status ?? 500;
  return status >= 400 && status < 500 ? new AppError(status, error.message) : new Error(error.message);
}
