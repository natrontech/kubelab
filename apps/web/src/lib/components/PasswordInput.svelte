<script lang="ts">
	import { Eye, EyeOff } from '@lucide/svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import { m } from '#lib/paraglide/messages.js';

	// A password field with a show toggle: people check what they typed instead of typing it twice.
	let {
		value = $bindable(),
		class: cls = 'field',
		...rest
	}: Omit<HTMLInputAttributes, 'type'> = $props();
	let shown = $state(false);
	let input: HTMLInputElement;

	// Hidden again on submit, so the browser offers to save a password field.
	$effect(() => {
		const f = input.form;
		const hide = () => {
			shown = false;
			input.type = 'password';
		};
		f?.addEventListener('submit', hide);
		return () => f?.removeEventListener('submit', hide);
	});
</script>

<div class="relative">
	<input
		bind:this={input}
		bind:value
		{...rest}
		class="{cls} pr-10"
		type={shown ? 'text' : 'password'}
		autocapitalize="off"
		spellcheck="false"
	/>
	<button
		type="button"
		class="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg text-muted hover:text-fg"
		aria-controls={rest.id}
		aria-pressed={shown}
		aria-label={m.password_show()}
		onclick={() => (shown = !shown)}
	>
		{#if shown}<EyeOff class="size-4" aria-hidden="true" />{:else}<Eye
				class="size-4"
				aria-hidden="true"
			/>{/if}
	</button>
</div>
