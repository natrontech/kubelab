<script lang="ts">
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	let busy = $state(false);
</script>

<svelte:head>
	<title>Unsubscribe from the newsletter · KubeLab</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<section class="mx-auto max-w-xl px-4 pt-16 md:pt-24" aria-live="polite">
	{#if form?.done}
		<h1 class="text-3xl font-semibold">You are unsubscribed</h1>
		<p class="mt-3 text-fg-2">We deleted your address. You get no more newsletters.</p>
		<a href="/" class="mt-8 btn-secondary">Back to KubeLab</a>
	{:else if !data.valid || form?.error}
		<h1 class="text-3xl font-semibold">This link does not work</h1>
		<p class="mt-3 text-fg-2" role="alert">{form?.error ?? 'This link is not valid.'}</p>
		<p class="mt-3 text-fg-2">
			Still stuck? Write to <a class="underline" href="mailto:privacy@kubelab.ch">
				privacy@kubelab.ch
			</a> and we remove or confirm your address by hand.
		</p>
		<a href="/newsletter" class="mt-8 btn-secondary">Go to the newsletter</a>
	{:else}
		<h1 class="text-3xl font-semibold">Unsubscribe from the newsletter</h1>
		<p class="mt-3 text-fg-2">Press the button and we stop sending you the KubeLab newsletter.</p>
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
			<button class="btn-primary" disabled={busy}>{busy ? 'Unsubscribing' : 'Unsubscribe'}</button>
		</form>
	{/if}
</section>
