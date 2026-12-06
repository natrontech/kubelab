<script lang="ts">
	import { enhance } from '$app/forms';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';

	let { data, form } = $props();
	let busy = $state(false);
</script>

<svelte:head>
	<title>{m.mail_unsub_title()} · KubeLab</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<section class="mx-auto max-w-xl px-4 pt-16 md:pt-24" aria-live="polite">
	{#if form?.done}
		<h1 class="text-3xl font-semibold">{m.mail_unsub_done_title()}</h1>
		<p class="mt-3 text-fg-2">{m.mail_unsub_done()}</p>
		<a href={href('/')} class="mt-8 btn-secondary">{m.mail_unsub_home()}</a>
	{:else if !data.kind || form?.error}
		<h1 class="text-3xl font-semibold">{m.mail_unsub_invalid_title()}</h1>
		<p class="mt-3 text-fg-2" role="alert">{m.mail_unsub_invalid()}</p>
		<a href="/app/settings/notifications" class="mt-8 btn-secondary">{m.mail_unsub_settings()}</a>
	{:else}
		<h1 class="text-3xl font-semibold">{m.mail_unsub_title()}</h1>
		<p class="mt-3 text-fg-2">
			{data.kind === 'streak' ? m.mail_unsub_streak() : m.mail_unsub_workshop()}
		</p>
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
				{busy ? m.mail_unsub_busy() : m.mail_unsubscribe()}
			</button>
		</form>
	{/if}
</section>
