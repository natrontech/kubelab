<script lang="ts">
	import Logo from '#lib/components/Logo.svelte';
	let { children } = $props();
</script>

<!-- A join link can name a customer's workshop and its trainers: never a search result. -->
<svelte:head><meta name="robots" content="noindex" /></svelte:head>

<main class="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-12">
	<Logo class="mb-8" />
	<div class="w-full max-w-sm">
		{@render children()}
	</div>
</main>
