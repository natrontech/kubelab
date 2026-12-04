<script lang="ts">
	import {
		ArrowLeft,
		ArrowRight,
		Check,
		CircleDashed,
		CircleDot,
		Lock,
		Award
	} from '@lucide/svelte';
	import { duration } from '#lib/format.ts';
	let { data } = $props();
	const c = $derived(data.course);
	const pct = $derived(c.total ? Math.round((c.completed / c.total) * 100) : 0);
</script>

<svelte:head><title>{c.title} · KubeLab</title></svelte:head>

<a href="/app" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
	<ArrowLeft class="size-4" /> Home
</a>

<div class="mt-4 grid gap-8 lg:grid-cols-[1fr_300px]">
	<div>
		<div class="flex items-center gap-2 text-xs">
			<span
				class="rounded-full bg-surface px-2 py-0.5 font-medium text-muted capitalize ring-1 ring-line"
			>
				{c.level}
			</span>
			{#if c.track}<span
					class="rounded-full bg-accent-50 px-2 py-0.5 font-medium text-accent-600 uppercase"
				>
					{c.track} prep
				</span>{/if}
		</div>
		<h1 class="mt-3 text-2xl font-semibold tracking-tight">{c.title}</h1>
		<p class="mt-2 max-w-2xl text-muted">{c.summary}</p>

		{#each data.modules as m, mi (m.id)}
			<section class="mt-8">
				<h2 class="text-sm font-semibold">
					<span class="text-muted">Module {mi + 1} ·</span>
					{m.title}
				</h2>
				<ol class="mt-3 divide-y divide-line card">
					{#each m.exercises as e (e.id)}
						<li>
							<a
								href={data.locked ? '/pricing' : `/app/learn/${e.id}`}
								class="flex items-center gap-3 px-4 py-3 text-sm hover:bg-subtle"
							>
								{#if data.locked}<Lock class="size-4 shrink-0 text-muted" />
								{:else if e.status === 'done'}<Check class="size-4 shrink-0 text-success-600" />
								{:else if e.status === 'started'}<CircleDot
										class="size-4 shrink-0 text-accent-600"
									/>
								{:else}<CircleDashed class="size-4 shrink-0 text-muted" />{/if}
								<span class="min-w-0 flex-1 truncate {e.status === 'done' ? 'text-muted' : ''}">
									{e.title}
								</span>
								<span class="hidden text-xs text-muted capitalize sm:inline">{e.difficulty}</span>
								<span class="w-14 text-right text-xs text-muted">{e.minutes} min</span>
							</a>
						</li>
					{/each}
				</ol>
			</section>
		{/each}
	</div>

	<aside class="lg:sticky lg:top-20 lg:self-start">
		<div class="card p-5">
			<p class="text-sm font-medium">{pct}% complete</p>
			<div class="mt-2 h-1.5 rounded-full bg-subtle">
				<div class="h-full rounded-full bg-accent-600" style="width: {pct}%"></div>
			</div>
			<p class="mt-2 text-xs text-muted">
				{c.completed} of {c.total} exercises · {c.modules} modules · {duration(c.minutes)}
			</p>
			{#if data.locked}
				<a href="/pricing" class="mt-5 btn-primary w-full">Unlock with Pro</a>
			{:else if c.next}
				<a href="/app/learn/{c.next}" class="mt-5 btn-primary w-full">
					{c.completed ? 'Continue' : 'Start course'}
					<ArrowRight class="size-4" />
				</a>
			{/if}
		</div>
		<div class="mt-4 flex gap-3 card p-5 text-sm">
			<Award class="size-5 shrink-0 text-warning-700" />
			{#if data.certificate}
				<p>
					You completed this course. <a
						class="font-medium text-accent-600"
						href="/certificates/{data.certificate}"
					>
						View certificate
					</a>
				</p>
			{:else if data.certificates}
				<p class="text-muted">
					Finish every exercise to get a completion certificate you can share.
				</p>
			{:else}
				<p class="text-muted">
					Certificates come with Pro and the Exam Pass. <a
						class="font-medium text-accent-600"
						href="/pricing"
					>
						See plans
					</a>
				</p>
			{/if}
		</div>
	</aside>
</div>
