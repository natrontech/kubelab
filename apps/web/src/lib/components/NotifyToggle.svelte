<script lang="ts">
	// The opt-in for browser notifications. It asks the browser only on a click.
	import { onMount, tick } from 'svelte';
	import { Bell } from '@lucide/svelte';
	import { disableNotify, enableNotify, notifyState, type NotifyState } from '#lib/notify.ts';

	let {
		label = 'Notify me',
		on = 'Notifications are on in this browser.',
		manage = false,
		class: cls = ''
	}: {
		label?: string;
		/** Said once notifications are on. */
		on?: string;
		/** Settings: offer Turn off, and say when notifications are blocked or impossible. */
		manage?: boolean;
		/** Classes of the Notify me button. */
		class?: string;
	} = $props();

	let perm = $state<NotifyState>('unsupported');
	let status = $state<HTMLElement>();
	let btn = $state<HTMLButtonElement>();
	// Outside Settings a blocked browser hears about it only after its own click.
	let asked = $state(false);
	onMount(() => (perm = notifyState()));

	async function enable() {
		asked = true;
		perm = await enableNotify();
		// The button is gone: keep focus on what replaced it.
		await tick();
		status?.focus();
	}
</script>

{#if perm === 'off'}
	<button
		bind:this={btn}
		type="button"
		class="inline-flex items-center gap-1.5 {cls}"
		onclick={enable}
	>
		<Bell class="size-3.5" aria-hidden="true" />
		{label}
	</button>
{:else if perm === 'on'}
	<p bind:this={status} tabindex="-1" class="text-sm outline-none">
		{on}
		{#if manage}
			<button
				type="button"
				class="ml-1 underline underline-offset-4"
				onclick={async () => {
					disableNotify();
					perm = notifyState();
					await tick();
					btn?.focus();
				}}
			>
				Turn off
			</button>
		{/if}
	</p>
{:else if perm === 'denied' && (manage || asked)}
	<p bind:this={status} tabindex="-1" class="text-sm outline-none">
		Notifications are blocked for KubeLab in this browser. To allow them, change the notification
		permission in your browser's site settings, then reload this page.
	</p>
{:else if perm === 'unsupported' && manage}
	<p class="text-sm">KubeLab cannot show notifications in this browser.</p>
{/if}
