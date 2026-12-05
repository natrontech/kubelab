// Retention policy for inactive accounts (privacy policy, "How long"). Pure, so it is tested.
export const DAY = 86_400_000;
export const INACTIVE_DAYS = 730;
export const NOTICE_DAYS = 30;

/**
 * Warn 30 days before 24 months without activity, delete once both have passed.
 * A sign-in after the warning resets it: the next warning comes 23 months later.
 */
export function retention(lastActive: Date, warnedAt: Date | null, now: Date) {
	const idle = now.getTime() - lastActive.getTime();
	if (idle < (INACTIVE_DAYS - NOTICE_DAYS) * DAY) return null;
	if (!warnedAt || warnedAt < lastActive) return 'warn';
	const noticed = now.getTime() - warnedAt.getTime() >= NOTICE_DAYS * DAY;
	return noticed && idle >= INACTIVE_DAYS * DAY ? 'delete' : null;
}
