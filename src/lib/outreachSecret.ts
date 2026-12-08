/**
 * The Gmail-script secret shown in Outreach settings before it is saved.
 * Kept in localStorage so closing and reopening the panel shows the same secret you pasted into Apps Script.
 */
const KEY = "swejobs.outreach.pending-secret";

function randomSecret(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function pendingSecret(): string {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored) return stored;
    const secret = randomSecret();
    localStorage.setItem(KEY, secret);
    return secret;
  } catch {
    return randomSecret();
  }
}

export function clearPendingSecret(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Storage blocked: nothing to clear.
  }
}
