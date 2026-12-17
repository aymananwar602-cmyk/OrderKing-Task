import { supabase } from './supabase';

const API_URL = (import.meta.env.VITE_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
  }
}

export type Query = Record<string, string | number | undefined>;

async function request(method: string, path: string, options: { query?: Query; body?: unknown } = {}) {
  const { data } = await supabase.auth.getSession();
  const url = new URL(API_URL + path);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
  }

  const headers = new Headers({ authorization: `Bearer ${data.session?.access_token ?? ''}` });
  if (options.body !== undefined) headers.set('content-type', 'application/json');

  const response = await fetch(url, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  }).catch(() => {
    throw new ApiError(0, 'Cannot reach the server. Check that the API is running.');
  });

  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as { message?: string } | null;
    // The session ended on the server. Signing out sends the person to the login page.
    if (response.status === 401) await supabase.auth.signOut({ scope: 'local' });
    throw new ApiError(response.status, error?.message ?? 'Something went wrong. Try again.');
  }
  return response;
}

export const api = {
  get: async <T>(path: string, query?: Query) => (await request('GET', path, { query })).json() as Promise<T>,
  post: async <T>(path: string, body: unknown) => (await request('POST', path, { body })).json() as Promise<T>,
  patch: async <T>(path: string, body: unknown) => (await request('PATCH', path, { body })).json() as Promise<T>,

  async download(path: string, query: Query) {
    const response = await request('GET', path, { query });
    const name = /filename="(.+?)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? 'export';
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  },
};
