<script lang="ts">
	let { data } = $props();
</script>

<svelte:head><title>{data.title} · KubeLab</title></svelte:head>

<section class="mx-auto max-w-prose px-4 pt-16 md:px-8">
	<p class="mb-8 rounded-md border border-warning-200 bg-warning-50 p-3 text-sm text-warning-700">
		Draft. This text is not reviewed yet and will change before launch.
	</p>
	<!-- Trusted repo content. -->
	<!-- eslint-disable-next-line svelte/no-at-html-tags -->
	<article class="prose max-w-none prose-kubelab">{@html data.html}</article>
</section>
