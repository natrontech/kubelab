<script lang="ts">
	import { enhance } from '$app/forms';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	import { getLocale } from '#lib/paraglide/runtime.js';

	let { data, form } = $props();
	let busy = $state(false);
	// Trusted message from messages/*.json, with a link in place of {email}.
	const stuck = m.newsletter_stuck({
		email: '<a class="underline" href="mailto:privacy@kubelab.ch">privacy@kubelab.ch</a>'
	});
	// German has no /newsletter page: the landing carries the form.
	const again = getLocale() === 'de' ? '/de#newsletter' : '/newsletter';
</script>

<svelte:head>
	<title>{m.newsletter_confirm_title()} · KubeLab</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<section class="mx-auto max-w-xl px-4 pt-16 md:pt-24" aria-live="polite">
	{#if form?.done}
		<h1 class="text-3xl font-semibold">{m.newsletter_done_title()}</h1>
		<p class="mt-3 text-fg-2">{m.newsletter_done_text()}</p>
		<a href={href('/')} class="mt-8 btn-secondary">{m.mail_unsub_home()}</a>
	{:else if !data.valid || form?.error}
		<h1 class="text-3xl font-semibold">{m.mail_unsub_invalid_title()}</h1>
		<p class="mt-3 text-fg-2" role="alert">
			{form?.error === 'expired' ? m.newsletter_link_expired() : m.newsletter_link_invalid()}
		</p>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -->
		<p class="mt-3 text-fg-2">{@html stuck}</p>
		<a href={again} class="mt-8 btn-secondary">{m.newsletter_again()}</a>
	{:else}
		<h1 class="text-3xl font-semibold">{m.newsletter_confirm_title()}</h1>
		<p class="mt-3 text-fg-2">{m.newsletter_confirm_text()}</p>
		<form
			method="POST"
			class="mt-8"
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					await update();
					busy = false;
				};
			}}
		>
			<button class="btn-primary" disabled={busy}>
				{busy ? m.newsletter_confirm_busy() : m.newsletter_confirm_button()}
			</button>
		</form>
	{/if}
</section>
