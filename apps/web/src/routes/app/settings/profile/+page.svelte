<script lang="ts">
	import Combobox from '#lib/components/Combobox.svelte';
	import { enhance } from '$app/forms';

	let { data, form } = $props();
	let busy = $state(false);
	// svelte-ignore state_referenced_locally
	let zone = $state(data.timezone);
	let device = $state('');
	$effect(() => {
		device = Intl.DateTimeFormat().resolvedOptions().timeZone;
	});
</script>

<svelte:head><title>Profile · Settings · KubeLab</title></svelte:head>

<form
	method="POST"
	class="card"
	use:enhance={() => {
		busy = true;
		return async ({ update }) => {
			await update({ reset: false });
			busy = false;
		};
	}}
>
	<div class="space-y-5 p-5">
		<div>
			<h2 class="font-semibold">Profile</h2>
			<p class="mt-0.5 text-sm text-muted">How you appear on certificates and in teams.</p>
		</div>
		<div>
			<label class="label" for="name">Name</label>
			<input
				class="field"
				id="name"
				name="name"
				autocomplete="name"
				maxlength="100"
				required
				value={data.name}
				aria-describedby="name-help"
			/>
			<p id="name-help" class="mt-1.5 text-sm text-muted">
				Shown on your certificates. Use the name you want an employer to read.
			</p>
		</div>
		<div>
			<label class="label" for="timezone">Time zone</label>
			<Combobox
				id="timezone"
				name="timezone"
				bind:value={zone}
				items={data.zones.map((z) => ({ value: z, label: z.replace(/_/g, ' ') }))}
				aria-describedby="tz-help"
			/>
			<p id="tz-help" class="mt-1.5 text-sm text-muted">
				Your streak day ends at midnight in this time zone.
				{#if device && device !== zone && data.zones.includes(device)}
					<button
						type="button"
						class="font-medium text-accent-600 hover:underline"
						onclick={() => (zone = device)}
					>
						Use {device.replace(/_/g, ' ')}
					</button>
				{/if}
			</p>
		</div>
	</div>
	<div class="flex items-center justify-end gap-3 border-t border-line px-5 py-3">
		{#if form?.error}
			<p class="mr-auto text-sm text-danger-700" role="alert">{form.error}</p>
		{:else if form?.saved}
			<p class="mr-auto text-sm text-success-600" role="status">Saved</p>
		{/if}
		<button class="btn-primary btn-sm" disabled={busy} aria-busy={busy}>
			{busy ? 'Saving' : 'Save'}
		</button>
	</div>
</form>
