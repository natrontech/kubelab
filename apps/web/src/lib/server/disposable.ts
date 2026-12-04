// The most common throwaway mail domains. A free lab hour costs real money.
const DOMAINS = new Set(
	'mailinator.com guerrillamail.com guerrillamail.net sharklasers.com 10minutemail.com tempmail.com temp-mail.org yopmail.com trashmail.com getnada.com dispostable.com maildrop.cc throwawaymail.com fakeinbox.com mintemail.com mohmal.com emailondeck.com tempail.com burnermail.io spamgourmet.com mailnesia.com tempr.email discard.email moakt.com tmail.ws inboxkitten.com mailpoof.com tmpmail.org tmpmail.net'.split(
		' '
	)
);

export const isDisposable = (email: string) =>
	DOMAINS.has(email.split('@').pop()?.toLowerCase() ?? '');
