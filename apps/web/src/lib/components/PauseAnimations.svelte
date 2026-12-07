<!-- WCAG 2.2.2: pages that loop animations longer than five seconds get this button. It sets
     data-paused on <html>, and layout.css pauses every animation under it. Under reduced motion
     nothing moves, so the button is hidden. -->
<script module lang="ts">
	// One state for the site: the choice holds when the learner opens the next page.
	let paused = $state(false);
</script>

<script lang="ts">
	import { Pause, Play } from '@lucide/svelte';
	import { m } from '#lib/paraglide/messages.js';

	let { class: cls = '' }: { class?: string } = $props();
	$effect(() => {
		document.documentElement.toggleAttribute('data-paused', paused);
		return () => document.documentElement.removeAttribute('data-paused');
	});
</script>

<button
	class="inline-flex items-center gap-1.5 text-sm hover:underline motion-reduce:hidden {cls}"
	onclick={() => (paused = !paused)}
>
	{#if paused}
		<Play class="size-3.5" aria-hidden="true" />{m.play_animations()}
	{:else}
		<Pause class="size-3.5" aria-hidden="true" />{m.pause_animations()}
	{/if}
</button>
