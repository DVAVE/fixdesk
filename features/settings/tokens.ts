/** Invite tokens are 32 random bytes in URL-safe base64 (43 characters). */
const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && INVITE_TOKEN_PATTERN.test(value);
}

/** Where an invite link sends people after they sign up or log in. */
export function joinPath(token: string): string {
  return `/join/${token}`;
}

/** Whether a (validated) next path is an invite link. */
export function isJoinPath(path: string): boolean {
  return /^\/join\/[A-Za-z0-9_-]{43}$/.test(path);
}
