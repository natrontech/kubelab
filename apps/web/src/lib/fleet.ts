// The live fleet view on /admin/fleet and its JSON twin, /admin/fleet/labs.json.
// Shared by server and browser: the page filters what it loaded, the JSON filters on the server.

/** One running lab. Times are epoch ms. No terminal content, commands or URLs. */
export type Lab = {
	env: string;
	/** requested | provisioning | ready | stopping */
	state: string;
	size: string;
	user: { id: string; name: string; email: string; banned: boolean };
	vm: {
		id: string;
		state: string;
		provider: string;
		ip: string | null;
		/** Set while the VM is in quarantine or on its way there. */
		quarantineUntil: number | null;
	} | null;
	workshop: { id: string; title: string; code: string } | null;
	/** The exercise opened last in this lab. */
	exercise: { id: string; title: string; course: string } | null;
	requestedAt: number;
	readyAt: number | null;
	/** When the state last changed. */
	updatedAt: number;
	expiresAt: number;
	lastActivityAt: number;
	checks: number;
	/** Null until the meter counted this lab, or without a meter (local, dev). */
	traffic: Traffic | null;
	/** Open flags of this lab; the details are in the fleet's flag list. */
	flags: { id: string; rule: string; severity: Severity }[];
};

export type LabFilter = { size?: string; workshop?: string; flagged?: boolean };

export const filterOf = (q: Pick<URLSearchParams, 'get'>): LabFilter => ({
	size: q.get('size') || undefined,
	workshop: q.get('workshop') || undefined,
	flagged: q.get('flagged') === '1' || undefined
});

export const filterLabs = (labs: Lab[], f: LabFilter) =>
	labs.filter(
		(l) =>
			(!f.size || l.size === f.size) &&
			(!f.workshop || l.workshop?.id === f.workshop) &&
			(!f.flagged || l.flags.length > 0)
	);

/** A VM in quarantine (ADR 0021): no internet, its files archived as evidence until `until`, then deleted. */
export type Quarantined = {
	vm: string;
	size: string;
	ip: string | null;
	/** ready while its archive runs, quarantined once it is kept. */
	state: string;
	until: number;
	/** The learner whose lab ran on it. */
	user: { id: string; name: string | null; email: string | null } | null;
};

/**
 * What a lab sent and was refused through the egress layer since it started, within the
 * last 15 minutes (ADR 0021). The orchestrator writes it every minute; `env` is the lab
 * it was counted for, `at` when.
 */
export type Traffic = {
	at: number;
	env: string;
	out: number;
	in: number;
	requests: number;
	proxyDenied: number;
	internal: number;
	dnsRefused: number;
	destinations: number;
	refusedNames: number;
};

export type Severity = 'low' | 'medium' | 'high';

/**
 * A flag from the orchestrator's threshold rules over a lab's traffic (ADR 0021), or from the
 * gateway's rules over terminal and saved-file lines (ADR 0026). Rules only flag: an admin
 * decides what happens. evidence is our text; names are the refused hosts or the lines.
 */
export type Flag = {
	id: string;
	rule: string;
	severity: Severity;
	evidence: string;
	// Learner text: show as text only. Not in labs.json.
	names: string[];
	env: string;
	vm: string;
	ip: string | null;
	user: { id: string; name: string | null; email: string | null };
	firstSeen: number;
	lastSeen: number;
	dismissedAt: number | null;
};

/** What each rule watches, in the admin's words. */
export const RULES: Record<string, string> = {
	internal_target: 'Internal targets',
	proxy_denied: 'Blocked connects',
	dns_refused: 'Blocked lookups',
	bytes_out: 'Large upload',
	destinations: 'Many destinations',
	terminal_rule: 'Terminal or file line'
};

/** The label of a flag's evidence list. */
export const namesLabel = (rule: string) => (rule === 'terminal_rule' ? 'Lines' : 'Refused names');

/** What dismissing a flag means, for the confirm dialog (ADR 0021, 0026). */
export const dismissNote = (rule: string) =>
	rule === 'terminal_rule'
		? 'A line it has not stored opens it again.'
		: 'It stays dismissed for this lab, and the rules keep watching its other signals.';
