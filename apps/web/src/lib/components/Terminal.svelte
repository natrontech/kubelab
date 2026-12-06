<script lang="ts">
	import { onMount } from 'svelte';
	import '@xterm/xterm/css/xterm.css';
	import { terminalTheme } from '#lib/terminal-theme.ts';

	type Conn = { url: string; token: string };
	let {
		connect,
		onstate,
		tabMoves = false
	}: {
		connect: () => Promise<Conn | null>;
		/** failing: five tries in a row closed without output. The lab does not answer. */
		onstate?: (s: 'connecting' | 'open' | 'closed' | 'failing') => void;
		tabMoves?: boolean;
	} = $props();

	let el: HTMLDivElement;

	onMount(() => {
		let ws: WebSocket | null = null;
		let disposed = false;
		let retry = 0;
		let timer: ReturnType<typeof setTimeout> | undefined;
		let waiting = false;
		let focused = false;
		const enc = new TextEncoder();
		let term: import('@xterm/xterm').Terminal;
		let fit: import('@xterm/addon-fit').FitAddon;

		const send = (msg: object) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg));

		// The shell exited, the network dropped or no token came back: try again with a fresh
		// token. The state stays 'closed' until a socket opens, so the banner stays up.
		function again() {
			if (disposed) return;
			retry = Math.min(retry + 1, 5);
			onstate?.(retry >= 5 ? 'failing' : 'closed');
			waiting = true;
			timer = setTimeout(open, retry * 1000);
		}

		async function open() {
			waiting = false;
			if (disposed) return;
			const c = await connect().catch(() => null);
			if (disposed) return;
			if (!c) return again();
			ws = new WebSocket(
				`${c.url}?token=${encodeURIComponent(c.token)}&cols=${term.cols}&rows=${term.rows}`
			);
			ws.binaryType = 'arraybuffer';
			// The gateway accepts the socket even when the lab's agent is gone, then closes it.
			// Only output from the shell counts as connected.
			let live = false;
			ws.onopen = () => {
				// The shell outlives the socket. A real size change makes bash redraw its prompt
				// on the blank screen after a reload; a same-size signal does not.
				send({ type: 'resize', cols: term.cols, rows: term.rows - 1 });
				setTimeout(() => send({ type: 'resize', cols: term.cols, rows: term.rows }), 100);
			};
			ws.onmessage = (m) => {
				if (!live) {
					live = true;
					retry = 0;
					onstate?.('open');
					// Once, and never out of an editor or a form the learner is typing in.
					const a = document.activeElement;
					if (!focused && (!a || a === document.body || el.contains(a))) term.focus();
					focused = true;
				}
				term.write(typeof m.data === 'string' ? m.data : new Uint8Array(m.data));
			};
			ws.onclose = again;
		}

		// Back online: skip the rest of the backoff.
		const wake = () => {
			if (!waiting) return;
			clearTimeout(timer);
			retry = 0;
			open();
		};
		addEventListener('online', wake);

		(async () => {
			const [{ Terminal }, { FitAddon }, { WebLinksAddon }] = await Promise.all([
				import('@xterm/xterm'),
				import('@xterm/addon-fit'),
				import('@xterm/addon-web-links')
			]);
			if (disposed) return;
			// Cell metrics break if the font loads after open().
			await document.fonts.load('14px "JetBrains Mono Variable"').catch(() => {});
			if (disposed) return;
			term = new Terminal({
				fontFamily: '"JetBrains Mono Variable", ui-monospace, monospace',
				fontSize: 14,
				lineHeight: 1.35,
				cursorBlink: true,
				scrollback: 5000,
				theme: terminalTheme
			});
			fit = new FitAddon();
			term.loadAddon(fit);
			term.loadAddon(new WebLinksAddon());
			term.open(el);
			fit.fit();
			// Ctrl+Shift+M mode: Tab leaves the terminal instead of completing.
			term.attachCustomKeyEventHandler((e) => !(tabMoves && e.key === 'Tab'));
			term.onData((d) => ws?.readyState === WebSocket.OPEN && ws.send(enc.encode(d)));
			term.onResize(({ cols, rows }) => send({ type: 'resize', cols, rows }));
			new ResizeObserver(() => fit.fit()).observe(el);
			open();
		})();

		return () => {
			disposed = true;
			removeEventListener('online', wake);
			clearTimeout(timer);
			ws?.close();
			term?.dispose();
		};
	});
</script>

<div
	bind:this={el}
	class="h-full w-full bg-term-bg p-2"
	role="application"
	aria-label="Terminal. Press Control Shift M, then Tab to leave."
></div>
