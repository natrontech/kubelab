<script lang="ts">
	import {
		ArrowLeft,
		ArrowRight,
		Check,
		ChevronDown,
		CircleDashed,
		CircleDot,
		Lock,
		Award
	} from '@lucide/svelte';
	import CourseGlyph from '#lib/components/CourseGlyph.svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
	import { hue } from '#lib/course-look.ts';
	import { duration } from '#lib/format.ts';
	let { data } = $props();
	const c = $derived(data.course);
	const pct = $derived(c.total ? Math.round((c.completed / c.total) * 100) : 0);
	const finished = $derived(c.total > 0 && c.completed === c.total);
	const nextTitle = $derived(
		data.modules.flatMap((m) => m.exercises).find((e) => e.id === c.next)?.title
	);
	const doneIn = (m: (typeof data.modules)[number]) =>
		m.exercises.filter((e) => e.status === 'done').length;
	// Finished modules start folded, so a long course opens near where the learner is.
	let toggled = $state<Record<string, boolean>>({});
	const isOpen = (m: (typeof data.modules)[number]) =>
		toggled[m.id] ?? (finished || doneIn(m) < m.exercises.length);
	const STATUS = { done: 'Done', started: 'Started', new: 'Not started' } as const;
</script>

<svelte:head><title>{c.title} · KubeLab</title></svelte:head>

<a href="/app" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
	<ArrowLeft class="size-4" /> Home
</a>

<div class="mt-4 grid gap-8 lg:grid-cols-[1fr_300px]">
	<div class="min-w-0">
		<header
			class="relative isolate overflow-hidden rounded-lg bg-(--hue-soft) p-6"
			style={hue(c.color)}
		>
			<CourseGlyph
				icon={c.icon}
				class="absolute -right-6 -bottom-10 -z-10 size-48 text-(--hue) opacity-10"
			/>
			<CourseMark icon={c.icon} color={c.color} size="lg" />
			<h1 class="mt-4 text-2xl font-semibold">{c.title}</h1>
			<p class="mt-2 max-w-2xl text-fg-2">{c.summary}</p>
			<div class="mt-4 flex items-center gap-2 text-xs">
				<span class="badge capitalize">{c.level}</span>
				{#if c.track}<span class="badge">{c.track.toUpperCase()} track</span>{/if}
			</div>
		</header>

		{#each data.modules as m, mi (m.id)}
			{@const done = doneIn(m)}
			{@const open = isOpen(m)}
			<section class="mt-8">
				<p class="eyebrow">Module {String(mi + 1).padStart(2, '0')}</p>
				<h2 class="mt-1 text-sm font-semibold">
					<button
						class="flex w-full items-center gap-3 rounded-xs text-left"
						aria-expanded={open}
						aria-controls="module-{mi}"
						onclick={() => (toggled[m.id] = !open)}
					>
						<span class="min-w-0 flex-1">{m.title}</span>
						{#if done === m.exercises.length}<span
								class="inline-flex items-center gap-1 text-xs font-medium text-success-600"
							>
								<Check class="size-3.5" aria-hidden="true" /> Done
							</span>
						{:else}<span class="font-mono text-xs font-normal text-muted tabular-nums">
								{done} of {m.exercises.length}
							</span>{/if}
						<ChevronDown
							class="size-4 shrink-0 text-muted transition-transform duration-(--duration-fast) {open
								? 'rotate-180'
								: ''}"
							aria-hidden="true"
						/>
					</button>
				</h2>
				<ol id="module-{mi}" class="mt-3 card-list" hidden={!open}>
					{#each m.exercises as e (e.id)}
						{@const upNext = !data.locked && !finished && e.id === c.next}
						<li>
							<a
								href={data.locked ? '/pricing' : `/app/learn/${e.id}`}
								class="flex items-center gap-3 px-4 py-3 text-sm transition-colors {upNext
									? 'bg-accent-50 hover:bg-accent-100'
									: 'hover:bg-accent-50'}"
								aria-current={upNext ? 'step' : undefined}
							>
								{#if data.locked}<Lock class="size-4 shrink-0 text-muted" aria-hidden="true" />
								{:else if e.status === 'done'}<Check
										class="size-4 shrink-0 text-success-600"
										aria-hidden="true"
									/>
								{:else if e.status === 'started'}<CircleDot
										class="size-4 shrink-0 text-accent-600"
										aria-hidden="true"
									/>
								{:else}<CircleDashed class="size-4 shrink-0 text-muted" aria-hidden="true" />{/if}
								<span class="sr-only">{data.locked ? 'Locked' : STATUS[e.status]}:</span>
								<span class="min-w-0 flex-1 truncate {e.status === 'done' ? 'text-muted' : ''}">
									{e.title}
								</span>
								{#if upNext}<span class="font-mono text-2xs font-medium text-accent-700 uppercase">
										Up next
									</span>{/if}
								{#if e.difficulty !== c.level}<span
										class="hidden text-xs text-muted capitalize sm:inline"
									>
										{e.difficulty}
									</span>{/if}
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
				<div class="h-full rounded-full bg-accent-500" style="width: {pct}%"></div>
			</div>
			<p class="mt-2 text-xs text-muted">
				{c.completed} of {c.total} exercises · {c.modules}
				{c.modules === 1 ? 'module' : 'modules'} · {duration(c.minutes)}
			</p>
			{#if data.locked}
				<a href="/pricing" class="mt-5 btn-primary w-full">Unlock with Pro</a>
			{:else if c.next}
				<a href="/app/learn/{c.next}" class="mt-5 btn-primary w-full">
					{finished ? 'Review from the start' : c.completed ? 'Continue' : 'Start course'}
					<ArrowRight class="size-4" />
				</a>
				{#if nextTitle && !finished}<p class="mt-2 truncate text-xs text-muted">
						Up next: {nextTitle}
					</p>{/if}
			{/if}
		</div>
		<div class="mt-4 flex gap-3 card p-5 text-sm">
			<Award class="size-5 shrink-0 text-warning-700" />
			{#if data.certificate}
				<p>
					You completed this course. <a
						class="font-medium text-accent-600"
						href="/c/{data.certificate}"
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
