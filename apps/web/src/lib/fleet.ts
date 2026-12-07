// The live fleet view on /admin/fleet and its JSON twin, /admin/fleet/labs.json.
// Shared by server and browser: the page filters what it loaded, the JSON filters on the server.

/** One running lab. Times are epoch ms. No terminal content, commands or URLs. */
export type Lab = {
	env: string;
	/** requested | provisioning | ready | stopping */
	state: string;
	size: string;
	user: { id: string; name: string; email: string; banned: boolean };
	vm: { id: string; state: string; provider: string; ip: string | null } | null;
	workshop: { id: string; title: string; code: string } | null;
	/** The exercise opened last in this lab. */
	exercise: { id: string; title: string; course: string } | null;
	requestedAt: number;
	readyAt: number | null;
	expiresAt: number;
	lastActivityAt: number;
	checks: number;
};

export type LabFilter = { size?: string; workshop?: string };

export const filterOf = (q: Pick<URLSearchParams, 'get'>): LabFilter => ({
	size: q.get('size') || undefined,
	workshop: q.get('workshop') || undefined
});

export const filterLabs = (labs: Lab[], f: LabFilter) =>
	labs.filter(
		(l) => (!f.size || l.size === f.size) && (!f.workshop || l.workshop?.id === f.workshop)
	);
