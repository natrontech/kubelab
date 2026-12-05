<script lang="ts">
	import Flask from './Flask.svelte';
	let { href = '/', inverse = false, class: cls = '' } = $props();
</script>

<a
	{href}
	class="inline-flex items-center gap-1.5 font-display font-extrabold tracking-tight {inverse
		? 'text-white'
		: 'text-fg'} {cls}"
	aria-label="KubeLab home"
>
	<Flask class="size-7 {inverse ? 'text-white' : 'text-accent-600'}" />
	<span class="text-[17px]">KubeLab</span>
</a>
