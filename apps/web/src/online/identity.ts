const GUEST_ID_KEY = "yavalath:guestId:v1";
let fallbackGuestId: string | null = null;

export interface GuestAssociation {
  readonly guestId: string;
  readonly userId: string;
}

export interface AssociateGuestOnSignInOptions {
  readonly userId: string;
  readonly associate: (association: GuestAssociation) => Promise<void>;
  readonly readGuestId?: () => string;
}

function fallbackUuid(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto?.getRandomValues?.(bytes);
  if (bytes.some((byte) => byte !== 0)) {
    bytes[6] = (bytes[6]! & 0x0f) | 0x40;
    bytes[8] = (bytes[8]! & 0x3f) | 0x80;
    const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
    return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex
      .slice(6, 8)
      .join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
  }
  return `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function newGuestId(): string {
  return globalThis.crypto?.randomUUID?.() ?? fallbackUuid();
}

export function getGuestId(): string {
  try {
    const stored = localStorage.getItem(GUEST_ID_KEY);
    if (stored !== null && stored.trim().length > 0) return stored;
  } catch {
    fallbackGuestId ??= newGuestId();
    return fallbackGuestId;
  }

  const guestId = newGuestId();
  try {
    localStorage.setItem(GUEST_ID_KEY, guestId);
  } catch {
    // Ignore persistence errors; this browser session can still play as a guest.
  }
  return guestId;
}

/**
 * Bridges anonymous play history to a signed-in Clerk user. The caller injects
 * the Convex mutation so this path stays testable and Clerk-free in jsdom.
 */
export async function associateGuestOnSignIn({
  userId,
  associate,
  readGuestId = getGuestId,
}: AssociateGuestOnSignInOptions): Promise<void> {
  await associate({ guestId: readGuestId(), userId });
}
