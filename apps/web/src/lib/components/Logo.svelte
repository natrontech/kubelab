<script lang="ts">
	let { href = '/', class: cls = '' } = $props();
</script>

<a
	{href}
	class="inline-flex items-center gap-2 font-display font-extrabold tracking-tight {cls ||
		'text-fg'}"
	aria-label="KubeLab home"
>
	<svg viewBox="0 0 32 32" class="size-7" aria-hidden="true">
		<rect width="32" height="32" rx="8" fill="var(--color-accent-600)" /><path
			d="M10 9v14M10 16l8-7M12.5 14l6 9"
			stroke="#fff"
			stroke-width="3"
			stroke-linecap="round"
			stroke-linejoin="round"
			fill="none"
		/><circle cx="23" cy="22" r="2.2" fill="#fff" />
	</svg>
	<span class="text-[17px]">KubeLab</span>
</a>
