// Client view of the learner's environment, polled from /api/env.
import { createContext } from 'svelte';
import { net, request } from '#lib/net.svelte.ts';
import { goal } from '#lib/goals.ts';
import { m } from '#lib/paraglide/messages.js';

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
		/** A pass with its own hours (Week Pass): they end with it, at this time. */
		until?: string | null;
		/** The learner can buy hour packs now. */
		packs?: boolean;
	};
	/** On POST: this was the account's first lab. */
	first?: boolean;
	/** The server's clock (ms): countdowns run on it, not on the browser's. */
	now: number;
};

export const fmtMin = (m: number) =>
	m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;

/** The lab in a word, for the header's lab control. */
export type Pill = {
	dot: string;
	text: string;
	/** Hides on phones, where a bar has no room for it. */
	detail?: string;
	/** Nothing to look at: the dot says it without the text. */
	quiet?: boolean;
};

/** The app layout's lab: its header, the dashboard and the exam page show the same one. */
export const [appLab, setAppLab] = createContext<Env>();

export class Env {
	status = $state<EnvStatus | null>(null);
	error = $state('');
	busy = $state(false);
	/** The last call got no answer. Polling goes on with backoff until one does. */
	lost = $state(false);
	/** Server clock minus browser clock, in ms. */
	skew = $state(0);
	/** The server's time in ms. It ticks while watch() runs. */
	now = $state(0);
	#stopAt = $state(0);
	#timer: ReturnType<typeof setTimeout> | undefined;
	#gen = 0;
	#fails = 0;

	/** With the status the server rendered, if it did. */
	constructor(status: EnvStatus | null = null) {
		this.status = status;
		this.now = status?.now ?? Date.now();
	}

	get state() {
		return this.status?.env?.state ?? 'none';
	}
	#seconds(from: string | number) {
		return Math.max(0, Math.round((this.now - new Date(from).getTime()) / 1000));
	}
	/** Seconds since the start was asked for. */
	get bootSeconds() {
		return this.status?.env ? this.#seconds(this.status.env.requestedAt) : 0;
	}
	/** Seconds since the stop, as this page saw it: the wait has a size. */
	get stopSeconds() {
		return this.#stopAt ? this.#seconds(this.#stopAt) : 0;
	}
	/** Lab minutes this lab used so far. */
	get minutesRun() {
		return this.status?.env?.readyAt
			? Math.floor(this.#seconds(this.status.env.readyAt) / 60)
			: 0;
	}
	/** Minutes to the session limit. */
	get sessionLeft() {
		const e = this.status?.env;
		return e
			? Math.max(0, Math.round((new Date(e.expiresAt).getTime() - this.now) / 60_000))
			: 0;
	}
	/** Seconds to the idle stop, from the last activity the server saw (terminal input, Keep running). */
	get idleLeft() {
		const e = this.status?.env;
		if (e?.state !== 'ready') return Infinity;
		const at = new Date(e.lastActivityAt).getTime() + e.idleMinutes * 60_000;
		return Math.round((at - this.now) / 1000);
	}
	/** Stopping now keeps the learner's work. A lab that never got ready has none. */
	get saves() {
		const e = this.status?.env;
		return !!e?.readyAt && !e.unsaved;
	}

	get pill(): Pill {
		const busy = 'bg-warning-500 animate-pulse';
		if (this.lost || !net.online)
			return { dot: busy, text: 'Connection lost', detail: 'retrying' };
		switch (this.state) {
			case 'ready':
				return {
					dot: 'bg-success-600',
					text: 'Running',
					detail: `${fmtMin(this.sessionLeft)} left`,
					quiet: true
				};
			case 'stopping':
				return {
					dot: busy,
					text: this.saves ? 'Saving' : 'Stopping',
					detail: `${this.stopSeconds} s`
				};
			case 'none':
				return this.status?.lastError
					? { dot: 'bg-danger-600', text: 'Lab failed' }
					: { dot: 'bg-faint', text: 'Stopped' };
			default:
				return { dot: busy, text: 'Booting', detail: `${this.bootSeconds} s` };
		}
	}
	get minutesLeft() {
		const p = this.status?.plan;
		return p ? Math.max(0, p.minutesTotal - p.minutesUsed) : 0;
	}

	// A failed start, stop or keep stays on screen until the next of them, or until the lab
	// changes: the poll that follows it must not clear it. A failed poll clears with the next answer.
	#sticky = false;
	/** Signed out, or no right to a lab: asking again does not help. */
	#denied = false;

	#take(s: EnvStatus) {
		this.status = s;
		if (s.now) this.skew = s.now - Date.now();
		this.now = Date.now() + this.skew;
		this.#stopAt = this.state === 'stopping' ? this.#stopAt || this.now : 0;
	}

	/** Takes the status a page load brought, unless a poll knows more, and follows the lab. */
	sync(s: EnvStatus) {
		if (s.now <= (this.status?.now ?? 0)) return;
		this.#take(s);
		// Not at once: a poll's news reloads the dashboard, whose status lands here again.
		clearTimeout(this.#timer);
		if (s.env) this.#timer = setTimeout(this.poll, 1500);
	}

	async #call(method: string, body?: object) {
		const r = await request('/api/env', { method, json: body });
		this.lost = r.status === 0;
		this.#denied = r.status === 401 || r.status === 403;
		if (!r.ok) {
			this.#sticky = method !== 'GET';
			// A sticky error outlives the outage: "You are offline" would turn false.
			this.error = this.lost && this.#sticky ? m.net_no_answer() : r.message;
			return null;
		}
		const was = this.state;
		this.#take(r.data);
		if (method !== 'GET' || !this.#sticky || this.state !== was) {
			this.error = '';
			this.#sticky = false;
		}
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
		if (gen !== this.#gen || this.#denied) return; // a newer poll owns the loop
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

	/**
	 * Ticks the clock, and asks for the state when the network or the tab is back, not after
	 * the backoff. Returns the cleanup.
	 */
	watch() {
		const wake = () => document.visibilityState === 'visible' && this.poll();
		const clock = setInterval(() => (this.now = Date.now() + this.skew), 1000);
		addEventListener('online', wake);
		document.addEventListener('visibilitychange', wake);
		return () => {
			clearInterval(clock);
			removeEventListener('online', wake);
			document.removeEventListener('visibilitychange', wake);
			this.dispose();
		};
	}

	/** A fresh terminal token (they live 60 s). */
	terminal = async () => (await this.refresh())?.terminal ?? null;

	dispose() {
		this.#gen++;
		clearTimeout(this.#timer);
	}
}
