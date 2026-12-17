/**
 * Text inside a printed QR code. The token is the proof; the room ID is only there so the
 * phone can show which room was scanned while it is offline.
 */
export const qrPayload = (room: { id: string; qr_token: string }) =>
  `cleanplan://scan?r=${room.id}&t=${room.qr_token}`;
