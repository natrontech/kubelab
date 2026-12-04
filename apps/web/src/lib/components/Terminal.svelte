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
		onstate?: (s: 'connecting' | 'open' | 'closed') => void;
		tabMoves?: boolean;
	} = $props();

	let el: HTMLDivElement;

	onMount(() => {
		let ws: WebSocket | null = null;
		let disposed = false;
		let retry = 0;
		const enc = new TextEncoder();
		let term: import('@xterm/xterm').Terminal;
		let fit: import('@xterm/addon-fit').FitAddon;

		const send = (msg: object) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify(msg));

		async function open() {
			if (disposed) return;
			onstate?.('connecting');
			const c = await connect();
			if (!c || disposed) return onstate?.('closed');
			ws = new WebSocket(
				`${c.url}?token=${encodeURIComponent(c.token)}&cols=${term.cols}&rows=${term.rows}`
			);
			ws.binaryType = 'arraybuffer';
			ws.onopen = () => {
				retry = 0;
				onstate?.('open');
				term.focus();
			};
			ws.onmessage = (m) =>
				term.write(typeof m.data === 'string' ? m.data : new Uint8Array(m.data));
			ws.onclose = () => {
				onstate?.('closed');
				if (disposed) return;
				// The shell exited or the network dropped: reconnect with a fresh token.
				retry = Math.min(retry + 1, 5);
				setTimeout(open, retry * 1000);
			};
		}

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
