/**
 * @deprecated Anonymous cookie auth removed — use @/lib/auth/session.
 */
export {
  getUserId as getUserIdFromCookie,
  requireUserId as ensureUserIdCookie,
} from '@/lib/auth/session';
