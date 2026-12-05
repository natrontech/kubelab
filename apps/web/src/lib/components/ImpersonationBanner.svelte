<script lang="ts">
	import { Loader, UserRoundCog } from '@lucide/svelte';

	let { name, email }: { name: string; email: string } = $props();
	let busy = $state(false);
</script>

<!-- Fixed, so it shows on every page, the full-height lab player included. -->
<aside
	class="on-dark fixed bottom-4 left-4 z-60 flex max-w-[calc(100%-2rem)] flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-fg py-2.5 pr-2.5 pl-4 text-sm text-canvas shadow-lg"
	aria-label="Impersonation"
>
	<p class="flex items-center gap-2">
		<UserRoundCog class="size-4 shrink-0" aria-hidden="true" />
		<span>
			You are impersonating <span class="font-semibold">{name}</span>
			<span class="opacity-80">({email})</span>.
		</span>
	</p>
	<form method="POST" action="/app/stop-impersonating" onsubmit={() => (busy = true)}>
		<button
			class="btn btn-sm bg-canvas px-3 text-fg hover:bg-subtle"
			disabled={busy}
			aria-busy={busy}
		>
			{#if busy}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
			Stop impersonating
		</button>
	</form>
</aside>
