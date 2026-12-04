<script lang="ts">
	import { ArrowLeft, Circle } from '@lucide/svelte';
	import { duration } from '#lib/format.ts';
	let { data } = $props();
	const c = $derived(data.course);
	const start = $derived(data.user ? `/app/courses/${c.id}` : `/signup`);
</script>

<svelte:head>
	<title>{c.title} · KubeLab</title>
	<meta name="description" content={c.summary} />
</svelte:head>

<section class="mx-auto grid max-w-page gap-10 px-4 pt-12 md:px-8 lg:grid-cols-[1fr_20rem]">
	<div>
		<a href="/courses" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
			<ArrowLeft class="size-4" /> Courses
		</a>
		<div class="mt-4 flex gap-2 text-xs">
			<span class="rounded-xs bg-subtle px-2 font-medium text-fg-2 capitalize">{c.level}</span>
			{#if c.track}<span class="rounded-xs bg-accent-50 px-2 font-medium text-accent-700">
					Aligned with the {c.track.toUpperCase()} curriculum
				</span>{/if}
		</div>
		<h1 class="mt-3 text-4xl font-semibold">{c.title}</h1>
		<p class="mt-3 text-lg text-fg-2">{c.summary}</p>
		<p class="mt-3 text-sm text-muted">
			{c.total} exercises · {data.modules.length} modules · {duration(c.minutes)}
		</p>

		{#each data.modules as m, i (m.id)}
			<section class="mt-8">
				<h2 class="text-sm font-semibold">
					<span class="text-muted">Module {i + 1} ·</span>
					{m.title}
				</h2>
				<ol class="mt-3 divide-y divide-line card">
					{#each m.exercises as e (e.id)}
						<li class="flex items-center gap-3 px-4 py-3 text-sm">
							<Circle class="size-4 shrink-0 text-faint" />
							<span class="min-w-0 flex-1 truncate">{e.title}</span>
							<span class="hidden text-xs text-muted capitalize sm:inline">{e.difficulty}</span>
							<span class="w-14 text-right text-xs text-muted">{e.minutes} min</span>
						</li>
					{/each}
				</ol>
			</section>
		{/each}
	</div>
	<aside class="lg:sticky lg:top-20 lg:self-start">
		<div class="card p-5">
			<p class="font-semibold">Start this course</p>
			<p class="mt-1 text-sm text-fg-2">
				Your own cluster with root. Checks tell you when each task is done.
			</p>
			<a
				href={start}
				class="mt-5 btn-primary w-full"
				data-event="cta_clicked"
				data-cta="course_start"
			>
				{data.user ? 'Open course' : 'Start free'}
			</a>
		</div>
		<div class="mt-4 card p-5 text-sm text-fg-2">
			<p class="font-semibold text-fg">What you need</p>
			<p class="mt-1">A browser. Your lab: a VM with k3s, single node.</p>
		</div>
	</aside>
</section>
