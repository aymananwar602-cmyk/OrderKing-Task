const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const PATTERN = new RegExp(`^cleanplan://scan\\?r=(${UUID})&t=(${UUID})$`, 'i');

/** Reads a room's QR code. Returns null for any other code, also while offline. */
export function parseRoomQr(text: string): { roomId: string; token: string } | null {
  const match = PATTERN.exec(text.trim());
  return match?.[1] && match[2] ? { roomId: match[1], token: match[2] } : null;
}
