<script lang="ts">
	import { enhance } from '$app/forms';
	import NotifyToggle from '#lib/components/NotifyToggle.svelte';

	let { data, form } = $props();
	let busy = $state(false);
	const options = [
		{
			name: 'streakMail',
			title: 'Streak reminders',
			text: 'A reminder when your streak is about to end.'
		},
		{
			name: 'workshopMail',
			title: 'Workshop messages',
			text: 'A reminder the day before a workshop you joined starts.'
		}
	] as const;
</script>

<svelte:head><title>Notifications · Settings · KubeLab</title></svelte:head>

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
	<fieldset class="p-5">
		<legend class="float-left w-full font-semibold">Email</legend>
		<p class="clear-both pt-0.5 text-sm text-muted">
			Choose what we send you. Mails about your account and payments always arrive.
		</p>
		<div class="mt-4 divide-y divide-line">
			{#each options as o (o.name)}
				<label class="flex items-start gap-3 py-3">
					<input
						type="checkbox"
						name={o.name}
						checked={data.prefs[o.name]}
						class="mt-0.5 size-4 rounded-xs border-control accent-accent-600"
						aria-describedby="{o.name}-help"
					/>
					<span>
						<span class="block text-sm font-medium">{o.title}</span>
						<span id="{o.name}-help" class="block text-sm text-muted">{o.text}</span>
					</span>
				</label>
			{/each}
		</div>
		<p class="text-sm text-muted">
			News about courses and features goes out as a <a class="underline" href="/newsletter">
				newsletter
			</a>, which you subscribe to on its own.
		</p>
	</fieldset>
	<div class="flex items-center justify-end gap-3 border-t border-line px-5 py-3">
		{#if form?.saved}<p class="mr-auto text-sm text-success-600" role="status">Saved</p>{/if}
		<button class="btn-primary btn-sm" disabled={busy} aria-busy={busy}>
			{busy ? 'Saving' : 'Save'}
		</button>
	</div>
</form>

<section class="mt-6 card p-5" aria-labelledby="browser-heading">
	<h2 id="browser-heading" class="font-semibold">Browser notifications</h2>
	<p class="mt-0.5 text-sm text-muted">
		Get a notification when your lab is ready, before it stops, when it stops, and when exam time
		runs low. Only while KubeLab is open in another tab. Applies to this browser only.
		{#if data.me.role === 'admin'}Admin pages also notify you when a system check turns red.{/if}
	</p>
	<div class="mt-4">
		<NotifyToggle label="Turn on notifications" manage class="btn-secondary btn-sm" />
	</div>
</section>
