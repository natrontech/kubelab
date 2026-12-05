<script lang="ts">
	import { page } from '$app/state';
	import { CircleAlert } from '@lucide/svelte';
</script>

<svelte:head><title>Error · Admin · KubeLab</title></svelte:head>

<!-- Inside the admin layout, so the navigation stays usable. -->
<div class="flex flex-col items-center card px-5 py-12 text-center" role="alert">
	<span class="flex size-10 items-center justify-center rounded-full bg-danger-50">
		<CircleAlert class="size-5 text-danger-600" aria-hidden="true" />
	</span>
	<p class="mt-3 font-mono text-sm text-muted">{page.status}</p>
	<h1 class="mt-1 text-xl font-semibold">
		{page.status === 404 ? 'Not found' : 'This page did not load'}
	</h1>
	<p class="mt-1 max-w-md text-sm text-fg-2">
		{page.error?.message && page.status < 500
			? page.error.message
			: 'The server did not answer as expected. Try again in a moment.'}
	</p>
	<div class="mt-6 flex gap-3">
		<a class="btn-secondary" href="/admin">Overview</a>
		{#if page.status !== 404}
			<button class="btn-primary" onclick={() => location.reload()}>Try again</button>
		{/if}
	</div>
</div>
