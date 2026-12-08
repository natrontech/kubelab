// Client view of the learner's environment, polled from /api/env.
import { request } from '#lib/net.svelte.ts';
import { goal } from '#lib/goals.ts';

export type EnvStatus = {
	env: {
		id: string;
		state: string;
		size: string;
		expiresAt: string;
		requestedAt: string;
		readyAt: string | null;
		idleMinutes: number;
		lastActivityAt: string;
		/** The restore failed: the lab started empty and is not archived. */
		unsaved: boolean;
		queue: number;
		/** The VM's agent answers. False after a reboot or a shutdown from inside the lab. */
		responding: boolean;
	} | null;
	lastError: string | null;
	/** Why the last lab stopped on its own: idle, session limit, account suspended, vm lost or vm off. */
	stopReason: string | null;
	/** The last lab was archived when it stopped. */
	saved: boolean;
	terminal: { url: string; token: string } | null;
	plan: {
		id: string;
		name: string;
		minutesTotal: number;
		minutesUsed: number;
		sizes: string[];
		/** The hours never reset (Free). */
		once?: boolean;
	};
	/** On POST: this was the account's first lab. */
	first?: boolean;
	/** The server's clock (ms): countdowns run on it, not on the browser's. */
	now: number;
};

export class Env {
	status = $state<EnvStatus | null>(null);
	error = $state('');
	busy = $state(false);
	/** The last call got no answer. Polling goes on with backoff until one does. */
	lost = $state(false);
	/** Server clock minus browser clock, in ms. */
	skew = $state(0);
	#timer: ReturnType<typeof setTimeout> | undefined;
	#gen = 0;
	#fails = 0;

	get state() {
		return this.status?.env?.state ?? 'none';
	}
	get minutesLeft() {
		const p = this.status?.plan;
		return p ? Math.max(0, p.minutesTotal - p.minutesUsed) : 0;
	}

	// A failed start, stop or keep stays on screen until the next of them: the poll that
	// follows it must not clear it. A failed poll clears with the next answer.
	#sticky = false;

	async #call(method: string, body?: object) {
		const r = await request('/api/env', { method, json: body });
		this.lost = r.status === 0;
		if (!r.ok) {
			this.error = r.message;
			this.#sticky = method !== 'GET';
			return null;
		}
		if (method !== 'GET' || !this.#sticky) {
			this.error = '';
			this.#sticky = false;
		}
		this.status = r.data;
		if (r.data.now) this.skew = r.data.now - Date.now();
		return r.data as EnvStatus;
	}

	refresh = () => this.#call('GET');

	/** fresh deletes the saved cluster first. */
	async start(size = 'small', fresh = false) {
		this.busy = true;
		if ((await this.#call('POST', { size, fresh }))?.first) goal('First lab');
		this.busy = false;
		this.poll();
	}

	/** Counts as activity, so the idle stop waits. */
	keep = () => this.#call('PATCH');

	async stop() {
		this.busy = true;
		await this.#call('DELETE');
		this.busy = false;
		this.poll();
	}

	/** Polls while the environment is changing state, and with backoff while the network is gone. */
	poll = async () => {
		const gen = ++this.#gen;
		clearTimeout(this.#timer);
		const s = await this.refresh();
		if (gen !== this.#gen) return; // a newer poll owns the loop
		// Any failed call backs off and retries: a 502 during a deploy or a 429 must not
		// leave the boot screen counting forever.
		this.#fails = s ? 0 : this.#fails + 1;
		const st = s?.env?.state;
		const wait = !s
			? Math.min(15_000, 1000 * 2 ** this.#fails)
			: st === 'ready'
				? // A VM that does not answer either comes back or ends: show either soon.
					s.env?.responding === false
					? 5000
					: 30_000
				: st
					? 1500
					: 0;
		if (wait) this.#timer = setTimeout(this.poll, wait);
	};

	/** A fresh terminal token (they live 60 s). */
	terminal = async () => (await this.refresh())?.terminal ?? null;

	dispose() {
		this.#gen++;
		clearTimeout(this.#timer);
	}
}
