<script lang="ts">
	import CodeForm from './CodeForm.svelte';
	let { data } = $props();
</script>

<svelte:head><title>Join a workshop · KubeLab</title></svelte:head>

<div class="card p-6">
	<h1 class="text-2xl font-semibold tracking-tight">Join a workshop</h1>
	<p class="mt-1 mb-6 text-sm text-muted">Enter the code from your trainer.</p>
	<CodeForm code={data.code} error={data.error} />
</div>
