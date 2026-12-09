<script lang="ts" module>
	import { GOALS, goalName, type Goal } from '#lib/next-step.ts';
	type Option = {
		id: Goal;
		courses: number;
		exercises: number;
		pro: number;
		started: string | null;
	};
	const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
	/** The status line once a goal is saved (null: cleared, skipped: no goal was set before). */
	export function savedNote(goals: Option[], g: Goal | null, skipped = false) {
		const o = goals.find((x) => x.id === g);
		if (o)
			return `Plan set for ${goalName(o.id)}: ${plural(o.courses, 'course')}, ${o.exercises} exercises.`;
		return skipped
			? 'No goal for now. Kubernetes basics comes first.'
			: 'Goal cleared. Kubernetes basics is where the path starts.';
	}
</script>

<script lang="ts">
	import { enhance } from '$app/forms';
	import { ArrowRight, Check, Lock } from '@lucide/svelte';
	let {
		goals,
		current = null,
		tone = 'plain',
		labelledby,
		id,
		onsaved
	}: {
		goals: Option[];
		current?: Goal | null;
		/** hero: white cards on the blue card. plain: a list in a card. */
		tone?: 'hero' | 'plain';
		labelledby: string;
		/** The form's id, for a skip button placed elsewhere (form="…"). */
		id?: string;
		/** Runs once the goal is saved: close a panel, move focus. */
		onsaved?: () => void;
	} = $props();
	const uid = $props.id();
	/** The value of the button being saved; only that card says so. */
	let pressed = $state<string | null>(null);
</script>

<!-- Each goal is a submit button: choosing one saves it, no second step (WCAG 3.2.2 holds,
     because pressing a button is expected to act). -->
<form
	{id}
	method="POST"
	action="?/goal"
	use:enhance={({ submitter }) => {
		pressed = submitter?.getAttribute('value') ?? '';
		return async ({ update, result }) => {
			await update({ reset: false });
			pressed = null;
			if (result.type === 'success') onsaved?.();
		};
	}}
>
	<div class="grid gap-2 sm:grid-cols-2 sm:gap-3" role="group" aria-labelledby={labelledby}>
		{#each goals as g (g.id)}
			{@const on = g.id === current}
			<button
				name="goal"
				value={g.id}
				disabled={pressed !== null}
				aria-current={on ? 'true' : undefined}
				aria-labelledby="{uid}-{g.id}-t"
				aria-describedby="{uid}-{g.id}-d"
				class={[
					'group/goal flex flex-col items-start gap-1 rounded-xl p-3 text-left transition-[box-shadow,background-color,scale] duration-(--duration-fast) motion-safe:active:scale-[0.98] sm:p-4',
					tone === 'hero'
						? 'bg-white text-fg hover:ring-2 hover:ring-white hover:ring-offset-2 hover:ring-offset-hero focus-visible:outline-white'
						: 'bg-surface hover:bg-accent-100',
					on && 'ring-2 ring-accent-500'
				]}
			>
				<span class="flex w-full items-center justify-between gap-2 font-semibold">
					<span id="{uid}-{g.id}-t">{GOALS[g.id].title}</span>
					{#if pressed === g.id}
						<span class="flex-none text-xs font-medium text-muted">Saving…</span>
					{:else if on}
						<span
							class="grid size-5 flex-none place-items-center rounded-full bg-pop-yellow text-fg"
						>
							<Check class="size-3.5" aria-hidden="true" />
						</span>
					{:else}
						<ArrowRight
							class="size-4 flex-none text-muted transition-transform duration-(--duration-fast) motion-safe:group-hover/goal:translate-x-0.5"
							aria-hidden="true"
						/>
					{/if}
				</span>
				<span id="{uid}-{g.id}-d" class="flex flex-col gap-1">
					<span class="text-sm text-fg-2">{GOALS[g.id].hint}</span>
					<!-- Separators stay in the text, so the description reads well; each part wraps whole. -->
					<span class="mt-1 font-mono text-xs text-muted tabular-nums">
						<span class="whitespace-nowrap">{plural(g.courses, 'course')} ·</span>{' '}
						<span class="whitespace-nowrap">{g.exercises} exercises{g.pro ? ' ·' : ''}</span>
						{#if g.pro}{' '}<span class="whitespace-nowrap">
								<Lock class="inline size-3 align-[-1px]" aria-hidden="true" />
								{plural(g.pro, 'course')}
								{g.pro === 1 ? 'needs' : 'need'} Pro
							</span>{/if}
					</span>
					{#if g.started}<span class="text-xs text-accent-700">
							Includes “{g.started}”, which you started.
						</span>{/if}
				</span>
			</button>
		{/each}
	</div>
	{#if current}
		<button name="goal" value="" disabled={pressed !== null} class="mt-3 btn-ghost btn-sm">
			Clear goal
		</button>
	{/if}
</form>
