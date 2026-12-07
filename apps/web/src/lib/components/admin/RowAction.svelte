<!--
	One button that posts a form action for a row. confirm asks first; with ok the dialog's
	button turns red and says ok. target names the row for screen readers ("Suspend ada@x").
-->
<script lang="ts">
	import { enhance, type SubmitFunction } from '$app/forms';
	import { ask } from '#lib/confirm.svelte.ts';

	let {
		action,
		fields,
		label,
		target,
		confirm,
		ok,
		tone = 'ghost'
	}: {
		action: string;
		fields: Record<string, string>;
		label: string;
		target?: string;
		confirm?: string;
		ok?: string;
		tone?: 'ghost' | 'secondary' | 'danger';
	} = $props();

	let busy = $state(false);
	// Reads the props when pressed, so a row whose role changed asks the new question.
	const submit: SubmitFunction = async ({ cancel }) => {
		if (confirm && !(await ask({ title: confirm, ok, danger: !!ok }))) return cancel();
		busy = true;
		return async ({ update }) => {
			await update();
			busy = false;
		};
	};
	const style = {
		ghost: 'btn-ghost',
		secondary: 'btn-secondary',
		danger: 'btn border border-danger-200 bg-surface text-danger-700 hover:bg-danger-50'
	};
</script>

<form method="POST" {action} use:enhance={submit}>
	{#each Object.entries(fields) as [name, value] (name)}
		<input type="hidden" {name} {value} />
	{/each}
	<button class="{style[tone]} btn-sm whitespace-nowrap" disabled={busy} aria-busy={busy}>
		{label}{#if target}{' '}<span class="sr-only">{target}</span>{/if}
	</button>
</form>
