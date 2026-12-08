<!-- A short status label next to a name: Admin, Suspended, Unconfirmed, Resolved. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		tone = 'accent',
		children
	}: {
		tone?: 'accent' | 'danger' | 'warning' | 'success' | 'neutral';
		children: Snippet;
	} = $props();
	const style = {
		accent: 'bg-accent-50 text-accent-700',
		danger: 'bg-danger-50 text-danger-700',
		warning: 'bg-warning-50 text-warning-700',
		success: 'bg-success-50 text-success-600',
		neutral: 'bg-subtle text-fg-2'
	};
</script>

<span class="rounded-xs px-1.5 text-xs font-medium whitespace-nowrap {style[tone]}">
	{@render children()}
</span>
