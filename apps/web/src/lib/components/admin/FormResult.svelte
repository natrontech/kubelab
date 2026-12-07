<!--
	What a form action returned: { done } in green, { error } as an alert.
	Both take focus, because the button that was pressed may be gone.
-->
<script lang="ts">
	import { CircleAlert, CircleCheck } from '@lucide/svelte';

	let { form }: { form?: { done?: string; error?: string } | null } = $props();
</script>

<div aria-live="polite">
	{#if form?.done}
		<p
			class="mt-4 flex gap-2 text-sm text-success-600 outline-none"
			tabindex="-1"
			{@attach (el) => el.focus()}
		>
			<CircleCheck class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{form.done}
		</p>
	{/if}
</div>
{#if form?.error}
	<p
		class="mt-4 flex gap-2 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
		role="alert"
		tabindex="-1"
		{@attach (el) => el.focus()}
	>
		<CircleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />{form.error}
	</p>
{/if}
