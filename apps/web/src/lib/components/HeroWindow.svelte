<script lang="ts">
	import { onMount } from 'svelte';
	import { Circle, CircleCheck, Loader } from '@lucide/svelte';

	// A scripted run of a real exercise: type, run, check, pass. Loops while visible.
	type Line = { prompt?: boolean; text: string; ok?: boolean };
	const script = [
		{ cmd: 'kubectl run web --image nginx:1.29-alpine -n app1', out: ['pod/web created'], pass: 0 },
		{
			cmd: 'kubectl get pod web -n app1',
			out: ['NAME   READY   STATUS    AGE', 'web    1/1     Running   4s'],
			pass: 1
		}
	];
	const checks = ['Pod web exists in app1', 'Pod web is running'];

	let lines = $state<Line[]>([]);
	let typed = $state('');
	let passed = $state(0);
	let checking = $state(false);
	let done = $state(false);

	function finalState() {
		lines = script.flatMap((s) => [
			{ prompt: true, text: s.cmd },
			...s.out.map((t) => ({ text: t }))
		]);
		passed = 2;
		done = true;
	}

	onMount(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finalState();
		let stop = false;
		const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
		(async () => {
			while (!stop) {
				lines = [];
				passed = 0;
				done = false;
				await wait(900);
				for (const s of script) {
					for (let i = 1; i <= s.cmd.length && !stop; i++) {
						typed = s.cmd.slice(0, i);
						await wait(28 + Math.random() * 40);
					}
					await wait(250);
					lines = [...lines, { prompt: true, text: s.cmd }];
					typed = '';
					await wait(350);
					lines = [...lines, ...s.out.map((t) => ({ text: t, ok: t.includes('Running') }))];
					checking = true;
					await wait(700);
					checking = false;
					passed = s.pass + 1;
					await wait(900);
				}
				done = true;
				await wait(5200);
			}
		})();
		return () => (stop = true);
	});
</script>

<div
	class="relative overflow-hidden rounded-xl border border-white/10 bg-term-bg/90 text-left shadow-window backdrop-blur"
	aria-hidden="true"
>
	<div class="flex h-10 items-center gap-2 border-b border-term-line bg-term-chrome/80 px-4">
		<span class="size-2.5 rounded-full bg-term-line"></span><span
			class="size-2.5 rounded-full bg-term-line"
		></span><span class="size-2.5 rounded-full bg-term-line"></span>
		<span class="ml-4 truncate font-mono text-xs text-term-muted">
			kubernetes-basics / first-steps / run-a-pod
		</span>
		<span class="ml-auto font-mono text-xs text-term-muted tabular-nums">
			<span class="mr-1.5 inline-block size-1.5 rounded-full bg-term-success"></span>Running
		</span>
	</div>
	<div class="grid md:grid-cols-[19rem_1fr]">
		<div class="hidden border-r border-term-line p-5 text-term-fg md:block">
			<p class="font-mono text-2xs text-term-muted uppercase">Exercise 7 of 58</p>
			<p class="mt-2 font-semibold">Run a pod</p>
			<p class="mt-3 text-sm leading-6 text-term-muted">
				Start a pod <code class="rounded-xs bg-white/8 px-1 font-mono text-xs text-term-fg">
					web
				</code>
				from <code class="rounded-xs bg-white/8 px-1 font-mono text-xs text-term-fg">nginx</code> in
				namespace
				<code class="rounded-xs bg-white/8 px-1 font-mono text-xs text-term-fg">app1</code>.
			</p>
			<p class="mt-6 flex justify-between font-mono text-2xs text-term-muted uppercase">
				Checks <span class="tabular-nums">{passed} of 2</span>
			</p>
			{#each checks as c, i (c)}
				<p
					class="relative mt-2 flex items-center gap-2.5 rounded-md border px-3 py-2.5 text-xs transition-colors duration-(--duration-base) {i <
					passed
						? 'border-term-success/40 bg-term-success/10 text-term-fg'
						: 'border-term-line text-term-muted'}"
				>
					{#if i < passed}<span
							class="burst relative flex [--burst-color:var(--color-term-success)]"
						>
							<CircleCheck class="size-4 animate-pop text-term-success" />
						</span>{:else if checking && i === passed}<Loader
							class="size-4 animate-spin text-term-accent"
						/>{:else}<Circle class="size-4" />{/if}
					{c}
				</p>
			{/each}
			<div
				class="mt-5 flex h-10 items-center justify-between rounded-md px-3 text-sm transition-[opacity,transform] duration-(--duration-slow) {done
					? 'translate-y-0 bg-accent-600 text-white opacity-100'
					: 'translate-y-1 opacity-0'}"
			>
				<span class="font-medium">All checks pass</span>
				{#if done}<span class="animate-pop font-mono tabular-nums">+20 XP</span>{/if}
			</div>
		</div>
		<div
			class="min-h-72 overflow-x-auto p-5 font-mono text-[13px] leading-6 whitespace-pre text-term-fg"
		>
			<p class="text-term-muted"># your VM is ready. You are root.</p>
			{#each lines as l, i (i)}
				<p class={l.prompt ? 'mt-2' : l.ok ? 'text-term-success' : 'text-term-muted'}>
					{#if l.prompt}<span class="text-term-accent">kubelab</span>:~#&nbsp;{/if}{l.text}
				</p>
			{/each}
			<p class="mt-2">
				<span class="text-term-accent">kubelab</span>:~# {typed}<span
					class="ml-px inline-block h-4 w-2 translate-y-0.5 animate-blink bg-term-accent"
				></span>
			</p>
		</div>
	</div>
</div>
