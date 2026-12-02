/**
 * Returns a safe client-facing message. Internal exception text is never exposed.
 */
export function toPublicErrorMessage(
  err: unknown,
  fallback = 'Something went wrong. Please try again.',
): string {
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (
      msg.includes('env') ||
      msg.includes('token') ||
      msg.includes('password') ||
      msg.includes('secret') ||
      msg.includes('tranzila') ||
      msg.includes('replicate') ||
      msg.includes('fetch failed') ||
      msg.includes('econnrefused')
    ) {
      return fallback;
    }
  }
  return fallback;
}
