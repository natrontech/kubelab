<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { pending } from '#lib/confirm.svelte.ts';

	let dlg: HTMLDialogElement | undefined = $state();

	$effect(() => {
		if (!pending.ask || !dlg || dlg.open) return;
		dlg.returnValue = '';
		dlg.showModal();
	});

	// A question belongs to the page that asked it: a page change answers it with no.
	// The exam's automatic finish goes to the result page while "Finish the exam?" is open.
	afterNavigate(() => {
		if (dlg?.open) dlg.close();
	});

	function closed() {
		pending.ask?.resolve(dlg?.returnValue === 'ok');
		pending.ask = null;
	}
</script>

<!-- Focus starts on Cancel: Enter right after a click never confirms by accident. -->
<dialog
	bind:this={dlg}
	onclose={closed}
	class="m-auto w-full max-w-md rounded-2xl bg-surface p-6 text-fg shadow-lg backdrop:bg-fg/40"
	aria-labelledby="confirm-title"
	aria-describedby={pending.ask?.body ? 'confirm-body' : undefined}
>
	{#if pending.ask}
		<form method="dialog">
			<h2 id="confirm-title" class="text-lg font-semibold">{pending.ask.title}</h2>
			{#if pending.ask.body}
				<p id="confirm-body" class="mt-2 text-sm text-fg-2">{pending.ask.body}</p>
			{/if}
			<div class="mt-6 flex justify-end gap-2">
				<button value="cancel" class="btn-secondary">Cancel</button>
				<button value="ok" class={pending.ask.danger ? 'btn-danger' : 'btn-primary'}>
					{pending.ask.ok ?? 'Confirm'}
				</button>
			</div>
		</form>
	{/if}
</dialog>
