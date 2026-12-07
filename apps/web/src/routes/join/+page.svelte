<script lang="ts">
	import Seo from '#lib/components/Seo.svelte';
	import CodeForm from './CodeForm.svelte';
	let { data } = $props();
</script>

<Seo
	title="Join a workshop · KubeLab"
	description="Hands-on Kubernetes and Linux labs in the browser. Every participant gets a cluster of their own."
/>

<div class="card p-6">
	<h1 class="text-2xl font-semibold">Join a workshop</h1>
	<p class="mt-1 mb-6 text-sm text-muted">Enter the code from your trainer.</p>
	<CodeForm code={data.code} error={data.error} />
</div>
