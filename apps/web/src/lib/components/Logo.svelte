<script lang="ts">
	import Flask from './Flask.svelte';
	import { m } from '#lib/paraglide/messages.js';
	// href={null}: the mark alone, no link (the certificate).
	let {
		href = '/',
		inverse = false,
		class: cls = ''
	}: { href?: string | null; inverse?: boolean; class?: string } = $props();
</script>

<svelte:element
	this={href == null ? 'span' : 'a'}
	{href}
	class="inline-flex items-center gap-1.5 font-display font-extrabold tracking-tight {inverse
		? 'text-white'
		: 'text-fg'} {cls}"
	aria-label={href == null ? undefined : m.nav_home()}
>
	<Flask class="size-7" />
	<span class="text-[17px]">KubeLab</span>
</svelte:element>
