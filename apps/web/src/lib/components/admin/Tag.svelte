<!-- A short status label next to a name: Admin, Suspended, Unconfirmed. -->
<script lang="ts">
	import type { Snippet } from 'svelte';

	let { tone = 'accent', children }: { tone?: 'accent' | 'danger' | 'warning'; children: Snippet } =
		$props();
	const style = {
		accent: 'bg-accent-50 text-accent-700',
		danger: 'bg-danger-50 text-danger-700',
		warning: 'bg-warning-50 text-warning-700'
	};
</script>

<span class="rounded-xs px-1.5 text-xs font-medium whitespace-nowrap {style[tone]}">
	{@render children()}
</span>
