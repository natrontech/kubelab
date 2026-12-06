<script lang="ts">
	import { onMount } from 'svelte';
	import { getLocale } from '#lib/paraglide/runtime.js';

	// Proof of work for public forms, checked by lib/server/altcha.ts. Nothing renders
	// when the server has no key (local dev). Attribute names follow the altcha 3 widget.
	// The widget reads its language from <html lang>.
	let { enabled }: { enabled: boolean } = $props();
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

{#if enabled}<altcha-widget
		challenge="/api/altcha"
		auto="onload"
		configuration={JSON.stringify({ hideFooter: true, hideLogo: true })}
		style="--altcha-max-width:100%"
	></altcha-widget>{/if}
