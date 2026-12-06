<script lang="ts">
	import { onMount } from 'svelte';
	import { getLocale } from '#lib/paraglide/runtime.js';
	import { m } from '#lib/paraglide/messages.js';

	// Proof of work for public forms, checked by lib/server/altcha.ts. Nothing renders
	// when the server has no key (local dev). Attribute names follow the altcha 3 widget.
	// The widget reads its language from <html lang>.
	// It is a custom element, so inline by default: `block` lets the form's spacing apply.
	let { enabled }: { enabled: boolean } = $props();
	let widget = $state<
		HTMLElement & { getState(): string; reset(): void; verify(): Promise<unknown> }
	>();
	// A solution passes once (lib/server/altcha.ts). A submit that stays on the page (a wrong
	// field, a rate limit, a lost answer) needs a new one. The form data is read by then.
	// A submit without a solution leaves a running check alone: a reset would restart it.
	$effect(() => {
		const form = widget?.closest('form');
		const again = () => {
			if (widget?.getState() !== 'verified') return;
			setTimeout(() => {
				widget?.reset();
				void widget?.verify();
			});
		};
		form?.addEventListener('submit', again);
		return () => form?.removeEventListener('submit', again);
	});
	onMount(async () => {
		if (!enabled) return;
		await import('altcha');
		if (getLocale() !== 'de') return;
		await import('altcha/i18n/de');
		// The bundled German says "Sie"; the site says "du".
		const i18n = globalThis.$altcha.i18n;
		i18n.set('de', {
			...i18n.get('de'),
			error: 'Prüfung fehlgeschlagen. Versuch es später noch einmal.',
			expired: 'Prüfung abgelaufen. Versuch es noch einmal.',
			enterCodeAria: 'Gib den Code ein, den du hörst. Mit der Leertaste spielst du ihn ab.',
			enterCodeFromImage: 'Gib den Code aus dem Bild ein.'
		});
	});
</script>

{#if enabled}<noscript>
		<p class="text-sm text-danger-600">{m.captcha_noscript()}</p>
	</noscript><altcha-widget
		challenge="/api/altcha"
		auto="onload"
		configuration={JSON.stringify({ hideFooter: true, hideLogo: true })}
		class="block"
		style="--altcha-max-width:100%"
		bind:this={widget}
	></altcha-widget>{/if}
