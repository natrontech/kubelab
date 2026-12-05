<script lang="ts">
	import NewsletterForm from '#lib/components/NewsletterForm.svelte';
	import Seo from '#lib/components/Seo.svelte';

	let { data, form } = $props();
</script>

<Seo
	title="Newsletter · KubeLab"
	description="New KubeLab courses and exercises, and one Kubernetes practice tip. At most once a month."
/>

<section class="mx-auto max-w-xl px-4 pt-16 md:pt-24">
	<h1 class="text-4xl font-semibold">The KubeLab newsletter</h1>
	<p class="mt-3 text-lg text-fg-2">
		New courses and exercises, and one practice tip. At most once a month. Every mail has a link to
		unsubscribe.
	</p>
	<!-- Without JavaScript the forms on other pages land here with the result. -->
	<div class="mt-8" aria-live="polite">
		{#if form?.sent}
			<p class="text-fg-2">
				Check your inbox and confirm with the link. Nothing arrives until you do.
			</p>
		{/if}
	</div>
	{#if !form?.sent}
		<NewsletterForm id="page" captcha={data.captcha} />
		{#if form?.error}<p class="mt-2 text-sm text-danger-600" role="alert">{form.error}</p>{/if}
	{/if}
	<p class="mt-8 text-sm text-muted">
		We keep your address and when you confirmed it, nothing else. See the
		<a class="underline" href="/legal/privacy">privacy policy</a>.
	</p>
</section>
