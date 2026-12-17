import { API_URL } from './config';

const TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 60_000;

/** The server answered, and said no. */
export class ApiError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** No answer at all: offline, wrong Wi-Fi or server down. Trying again later makes sense. */
export class NetworkError extends Error {
  constructor() {
    super('No connection to the server');
    this.name = 'NetworkError';
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'DELETE';
  token?: string;
  body?: object;
  form?: FormData;
}

export async function request<T>(path: string, { method = 'GET', token, body, form }: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body) headers['content-type'] = 'application/json';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), form ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS);
  try {
    const response = await fetch(API_URL + path, {
      method,
      headers,
      body: form ?? (body && JSON.stringify(body)),
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) throw new ApiError(response.status, messageFrom(text));
    return (text ? JSON.parse(text) : undefined) as T;
  } catch (error) {
    throw error instanceof ApiError ? error : new NetworkError();
  } finally {
    clearTimeout(timer);
  }
}

function messageFrom(text: string): string {
  try {
    const { message } = JSON.parse(text) as { message?: string };
    if (message) return message;
  } catch {
    // Not our API's error format, for example a proxy's HTML page.
  }
  return 'Something went wrong. Try again.';
}
