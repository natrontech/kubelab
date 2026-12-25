<script lang="ts">
	import { ArrowLeft, Circle, Lock } from '@lucide/svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
	import { duration } from '#lib/format.ts';
	import Seo from '#lib/components/Seo.svelte';
	import { ogImage } from '#lib/og.ts';
	import { EXAM_PAGES } from '#lib/curriculum.ts';
	import { breadcrumbs, org } from '#lib/seo.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	let { data } = $props();
	const c = $derived(data.course);
	// A new account is on Free: a paid course is locked, its first exercise is not (plans.ts opens()).
	// Narrowed Free opens the first modules of every course: the course page leads in.
	const open = $derived(
		c.free || data.narrow || !c.first ? `/app/courses/${c.id}` : `/app/learn/${c.first}`
	);
	const start = $derived(
		data.user ? `/app/courses/${c.id}` : href(`/signup?next=${encodeURIComponent(open)}`)
	);
	// The page's language first, then the summary. Search results cut past about 160
	// characters, so a longer one ends at a word.
	const about = $derived.by(() => {
		const s = m.course_seo_description({ summary: c.summary, exercises: c.total });
		return s.length <= 160
			? s
			: `${s.slice(0, s.lastIndexOf(' ', 159)).replace(/[\s,.;:]+$/, '')}…`;
	});
</script>

<Seo
	title={m.course_seo_title({ title: c.title })}
	description={about}
	image={ogImage(`course-${c.id}`)}
	imageAlt={m.course_image_alt({ title: c.title })}
	ld={[
		{
			'@type': 'Course',
			name: c.title,
			description: c.summary,
			url: `${data.origin}${href(`/courses/${c.id}`)}`,
			// The exercises are English on both pages.
			inLanguage: 'en',
			educationalLevel: c.level,
			provider: org(data.origin),
			isAccessibleForFree: c.free,
			offers: [{ '@type': 'Offer', category: c.free ? 'Free' : 'Subscription' }],
			hasCourseInstance: [
				{ '@type': 'CourseInstance', courseMode: 'Online', courseWorkload: `PT${c.minutes}M` }
			],
			syllabusSections: data.modules.map((s) => ({ '@type': 'Syllabus', name: s.title }))
		},
		breadcrumbs(data.origin, [
			[m.courses_title(), href('/courses')],
			[c.title, href(`/courses/${c.id}`)]
		])
	]}
/>

<section
	class="mx-auto grid max-w-page gap-x-10 gap-y-8 px-4 pt-12 md:px-8 lg:grid-cols-[1fr_20rem]"
>
	<div>
		<a
			href={href('/courses')}
			class="inline-flex items-center gap-1 text-sm text-muted hover:text-fg"
		>
			<ArrowLeft class="size-4" />
			{m.courses_title()}
		</a>
		<div class="mt-4 flex gap-2 text-xs">
			<span class="rounded-xs bg-subtle px-2 font-medium text-fg-2 capitalize" lang="en">
				{c.level}
			</span>
			{#if c.track}<a
					href={(EXAM_PAGES as readonly string[]).includes(c.track) ? `/${c.track}` : undefined}
					class="rounded-xs bg-accent-50 px-2 font-medium text-accent-700 hover:underline"
				>
					{m.courses_track({ track: c.track.toUpperCase() })}
				</a>{/if}
		</div>
		<!-- Course content is English, also on the German page. -->
		<h1 class="mt-4 flex items-center gap-4 text-4xl font-semibold" lang="en">
			<CourseMark icon={c.icon} color={c.color} size="lg" />
			<!-- min-w-0: a bare text item can't shrink below its longest word, "administration" is wider than a phone. -->
			<span class="min-w-0 hyphens-auto">{c.title}</span>
		</h1>
		<p class="mt-3 text-lg text-fg-2" lang="en">{c.summary}</p>
		<p class="mt-3 text-sm text-muted">
			{m.course_meta({
				exercises: c.total,
				modules: data.modules.length,
				duration: duration(c.minutes)
			})}
		</p>
	</div>
	<!-- Phones: the start card comes before the exercise list, not after all its rows. -->
	<aside class="lg:sticky lg:top-20 lg:row-span-2 lg:self-start">
		<div class="card p-5">
			<p class="font-semibold">{m.course_start_title()}</p>
			<p class="mt-1 text-sm text-fg-2">{m.course_start_text()}</p>
			<p class="mt-3 text-sm text-muted">
				{c.free
					? m.course_free()
					: data.narrow
						? m.course_free_modules({ n: c.freeModules, total: data.modules.length })
						: m.course_paid()}
			</p>
			<a href={start} class="mt-5 btn-primary w-full">
				{data.user ? m.course_open() : m.cta_start_free()}
			</a>
		</div>
		<div class="mt-4 card p-5 text-sm text-fg-2">
			<p class="font-semibold text-fg">{m.course_need()}</p>
			<p class="mt-1">{m.course_need_text()}</p>
		</div>
	</aside>
	<div class="lg:col-start-1">
		{#each data.modules as mod, i (mod.id)}
			<section class="mt-8 first:mt-0">
				<h2 class="flex items-center gap-2 text-sm font-semibold">
					<!-- Narrowed Free: a label on the free modules, a lock on the others. -->
					{#if data.narrow && !c.free && !mod.free}<Lock
							class="size-3.5 shrink-0 text-muted"
							aria-hidden="true"
						/><span class="sr-only">{m.course_module_locked()}:</span>{/if}
					<span>
						<span class="text-muted">{m.course_module({ n: i + 1 })}</span>
						<span lang="en">{mod.title}</span>
					</span>
					{#if data.narrow && !c.free && mod.free}<span
							class="rounded-xs bg-accent-50 px-2 text-xs font-medium text-accent-700"
						>
							{m.course_module_free()}
						</span>{/if}
				</h2>
				<ol class="mt-3 card-list">
					{#each mod.exercises as e (e.id)}
						<li>
							<a
								href="/courses/{e.id}"
								class="flex items-center gap-3 px-4 py-3 text-sm transition-colors hover:bg-accent-50"
							>
								<Circle class="size-4 shrink-0 text-faint" />
								<span class="min-w-0 flex-1 text-pretty" lang="en">{e.title}</span>
								<!-- Only where it differs from the course, as in the app. -->
								{#if e.difficulty !== c.level}<span
										class="hidden text-xs text-muted capitalize sm:inline"
										lang="en"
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
</section>
