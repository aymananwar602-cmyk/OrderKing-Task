import type { FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import fp from 'fastify-plugin';
import { AppError } from '../lib/errors.js';
import { createUserDb, tokenVerifier, type Db } from '../lib/supabase.js';
import type { UserRole } from '../types/database.js';

export interface CurrentUser {
  id: string;
  role: UserRole;
  /** Database client that runs as this user, with row level security. */
  db: Db;
}

declare module 'fastify' {
  interface FastifyRequest {
    currentUser: CurrentUser | null;
  }
}

/** preHandler for any signed-in user. */
export const authenticate: preHandlerAsyncHookHandler = async (request) => {
  const token = /^Bearer (.+)$/i.exec(request.headers.authorization ?? '')?.[1];
  if (!token) throw new AppError(401, 'Sign in to continue');

  // Verifies the signature (locally with asymmetric keys, through Auth otherwise) and the expiry.
  const { data, error } = await tokenVerifier.auth.getClaims(token).catch(() => ({ data: null, error: true }));
  if (error || !data?.claims.sub) throw new AppError(401, 'Your session has expired. Sign in again.');

  request.currentUser = {
    id: data.claims.sub,
    // app_metadata is server-controlled. Anything that is not exactly "admin" is staff.
    role: data.claims.app_metadata?.role === 'admin' ? 'admin' : 'staff',
    db: createUserDb(token),
  };
};

const checkAdmin: preHandlerAsyncHookHandler = async (request) => {
  if (userOf(request).role !== 'admin') throw new AppError(403, 'Only admins can do this');
};

export const requireAdmin = [authenticate, checkAdmin];

/** The signed-in user. Only call it in routes guarded by `authenticate` or `requireAdmin`. */
export function userOf(request: FastifyRequest): CurrentUser {
  if (!request.currentUser) throw new AppError(401, 'Sign in to continue');
  return request.currentUser;
}

export const authPlugin = fp(async (app) => {
  app.decorateRequest('currentUser', null);
});
