const url = process.env.EXPO_PUBLIC_API_URL;
if (!url) throw new Error('Set EXPO_PUBLIC_API_URL in mobile/.env. See .env.example.');

export const API_URL = url.replace(/\/$/, '');
