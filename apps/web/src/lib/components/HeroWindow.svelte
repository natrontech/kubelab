<script lang="ts">
	import { onMount } from 'svelte';
	import { Circle, CircleCheck } from '@lucide/svelte';

	const cmd = 'kubectl run web --image nginx -n app1';
	let typed = $state('');
	let phase = $state(0); // 0 typing, 1 output, 2 checked

	onMount(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			typed = cmd;
			phase = 2;
			return;
		}
		let i = 0;
		const timers: ReturnType<typeof setTimeout>[] = [];
		const tick = () => {
			typed = cmd.slice(0, ++i);
			if (i < cmd.length) timers.push(setTimeout(tick, 45 + Math.random() * 40));
			else {
				timers.push(setTimeout(() => (phase = 1), 400));
				timers.push(setTimeout(() => (phase = 2), 1400));
			}
		};
		timers.push(setTimeout(tick, 900));
		return () => timers.forEach(clearTimeout);
	});
</script>

<div
	class="overflow-hidden rounded-xl border border-term-line bg-term-bg text-left shadow-window"
	aria-hidden="true"
>
	<div class="flex h-10 items-center gap-2 bg-term-chrome px-4">
		<span class="size-2.5 rounded-full bg-term-line"></span><span
			class="size-2.5 rounded-full bg-term-line"
		></span><span class="size-2.5 rounded-full bg-term-line"></span>
		<span class="ml-4 truncate font-mono text-xs text-term-muted">
			kubelab.ch/app/learn/kubernetes-basics/first-steps/run-pod
		</span>
	</div>
	<div class="grid md:grid-cols-[18rem_1fr]">
		<div class="hidden border-r border-line bg-surface p-5 md:block">
			<p class="text-sm font-semibold text-fg">Run your first pod</p>
			<p class="mt-1 text-xs text-muted">Beginner · 5 min · 20 XP</p>
			<p class="mt-4 text-sm text-fg-2">
				Create a pod called <code class="rounded-xs bg-subtle px-1 font-mono text-xs">web</code>
				with the image <code class="rounded-xs bg-subtle px-1 font-mono text-xs">nginx</code> in the
				namespace <code class="rounded-xs bg-subtle px-1 font-mono text-xs">app1</code>.
			</p>
			<p class="mt-5 text-xs font-semibold text-fg">
				Checks <span class="float-right font-normal text-muted tabular-nums">
					{phase === 2 ? 2 : 0} of 2
				</span>
			</p>
			{#each ['Pod web exists in app1', 'Pod runs the nginx image'] as c (c)}
				<p
					class="mt-2 flex items-center gap-2 rounded-md border px-3 py-2 text-xs {phase === 2
						? 'border-success-200 bg-success-50'
						: 'border-line'}"
				>
					{#if phase === 2}<CircleCheck class="size-4 animate-pop text-success-600" />{:else}<Circle
							class="size-4 text-faint"
						/>{/if}
					{c}
				</p>
			{/each}
		</div>
		<div
			class="min-h-56 overflow-x-auto p-5 font-mono text-[13px] leading-6 whitespace-pre text-term-fg"
		>
			<p><span class="text-term-accent">kubelab</span>:~# kubectl get nodes</p>
			<p class="text-term-muted">NAME STATUS ROLES AGE</p>
			<p>kubelab <span class="text-term-success">Ready</span> control-plane 12s</p>
			<p class="mt-2">
				<span class="text-term-accent">kubelab</span>:~# {typed}{#if phase === 0}<span
						class="ml-px inline-block h-4 w-2 translate-y-0.5 animate-pulse bg-term-accent"
					></span>{/if}
			</p>
			{#if phase >= 1}<p>pod/web created</p>
				<p>
					<span class="text-term-accent">kubelab</span>:~#
					<span class="inline-block h-4 w-2 translate-y-0.5 bg-term-accent"></span>
				</p>{/if}
		</div>
	</div>
</div>
