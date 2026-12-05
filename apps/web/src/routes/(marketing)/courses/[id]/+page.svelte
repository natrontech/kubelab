<script lang="ts">
	import { ArrowLeft, Circle } from '@lucide/svelte';
	import { duration } from '#lib/format.ts';
	import Seo from '#lib/components/Seo.svelte';
	import { ogImage } from '#lib/og.ts';
	import { EXAM_PAGES } from '#lib/curriculum.ts';
	import { breadcrumbs, org } from '#lib/seo.ts';
	let { data } = $props();
	const c = $derived(data.course);
	const start = $derived(
		data.user
			? `/app/courses/${c.id}`
			: `/signup?next=${encodeURIComponent(`/app/courses/${c.id}`)}`
	);
</script>

<Seo
	title="{c.title} · KubeLab"
	description="{c.summary} {c.total} exercises with automatic checks."
	image={ogImage(`course-${c.id}`)}
	imageAlt="{c.title}: a KubeLab course"
	ld={[
		{
			'@type': 'Course',
			name: c.title,
			description: c.summary,
			url: `${data.origin}/courses/${c.id}`,
			inLanguage: 'en',
			educationalLevel: c.level,
			provider: org(data.origin),
			isAccessibleForFree: c.free,
			offers: [{ '@type': 'Offer', category: c.free ? 'Free' : 'Subscription' }],
			hasCourseInstance: [
				{ '@type': 'CourseInstance', courseMode: 'Online', courseWorkload: `PT${c.minutes}M` }
			],
			syllabusSections: data.modules.map((m) => ({ '@type': 'Syllabus', name: m.title }))
		},
		breadcrumbs(data.origin, [
			['Courses', '/courses'],
			[c.title, `/courses/${c.id}`]
		])
	]}
/>

<section class="mx-auto grid max-w-page gap-10 px-4 pt-12 md:px-8 lg:grid-cols-[1fr_20rem]">
	<div>
		<a href="/courses" class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
			<ArrowLeft class="size-4" /> Courses
		</a>
		<div class="mt-4 flex gap-2 text-xs">
			<span class="rounded-xs bg-subtle px-2 font-medium text-fg-2 capitalize">{c.level}</span>
			{#if c.track}<a
					href={(EXAM_PAGES as readonly string[]).includes(c.track) ? `/${c.track}` : undefined}
					class="rounded-xs bg-accent-50 px-2 font-medium text-accent-700 hover:underline"
				>
					Aligned with the {c.track.toUpperCase()} curriculum
				</a>{/if}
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
						<li>
							<a
								href="/courses/{e.id}"
								class="flex items-center gap-3 px-4 py-3 text-sm hover:bg-subtle"
							>
								<Circle class="size-4 shrink-0 text-faint" />
								<span class="min-w-0 flex-1 truncate">{e.title}</span>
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
			<p class="font-semibold">Start this course</p>
			<p class="mt-1 text-sm text-fg-2">
				Your own VM with root. Checks tell you when each task is done.
			</p>
			<p class="mt-3 text-sm text-muted">
				{c.free ? 'Included in the Free plan.' : 'Included in Pro, Exam Pass and Team.'}
			</p>
			<a href={start} class="mt-5 btn-primary w-full">
				{data.user ? 'Open course' : 'Start free'}
			</a>
		</div>
		<div class="mt-4 card p-5 text-sm text-fg-2">
			<p class="font-semibold text-fg">What you need</p>
			<p class="mt-1">A browser. Your lab: a VM with k3s, single node.</p>
		</div>
	</aside>
</section>
