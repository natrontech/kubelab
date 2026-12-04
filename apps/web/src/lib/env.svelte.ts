// Client view of the learner's environment, polled from /api/env.
export type EnvStatus = {
	env: {
		id: string;
		state: string;
		size: string;
		expiresAt: string;
		requestedAt: string;
		readyAt: string | null;
		idleMinutes: number;
		queue: number;
	} | null;
	lastError: string | null;
	terminal: { url: string; token: string } | null;
	plan: { id: string; name: string; minutesTotal: number; minutesUsed: number; sizes: string[] };
};

export class Env {
	status = $state<EnvStatus | null>(null);
	error = $state('');
	busy = $state(false);
	#timer: ReturnType<typeof setTimeout> | undefined;

	get state() {
		return this.status?.env?.state ?? 'none';
	}
	get minutesLeft() {
		const p = this.status?.plan;
		return p ? Math.max(0, p.minutesTotal - p.minutesUsed) : 0;
	}

	async #call(method: string, body?: object) {
		const r = await fetch('/api/env', {
			method,
			headers: { 'content-type': 'application/json' },
			body: body ? JSON.stringify(body) : undefined
		});
		const j = await r.json().catch(() => ({}));
		if (!r.ok) {
			this.error = j.message ?? 'Something went wrong. Try again.';
			return null;
		}
		this.error = '';
		this.status = j;
		return j as EnvStatus;
	}

	refresh = () => this.#call('GET');

	async start(size = 'small') {
		this.busy = true;
		await this.#call('POST', { size });
		this.busy = false;
		this.poll();
	}

	async stop() {
		this.busy = true;
		await this.#call('DELETE');
		this.busy = false;
		this.poll();
	}

	/** Polls while the environment is changing state. */
	poll = async () => {
		clearTimeout(this.#timer);
		const s = await this.refresh();
		const st = s?.env?.state;
		if (st && st !== 'ready') this.#timer = setTimeout(this.poll, 1500);
		else if (st === 'ready') this.#timer = setTimeout(this.poll, 30000);
	};

	/** A fresh terminal token (they live 60 s). */
	terminal = async () => (await this.refresh())?.terminal ?? null;

	dispose() {
		clearTimeout(this.#timer);
	}
}
