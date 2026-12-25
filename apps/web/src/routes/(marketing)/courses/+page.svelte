<script lang="ts">
	import { Lock } from '@lucide/svelte';
	import CourseGlyph from '#lib/components/CourseGlyph.svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
	import CourseProgress from '#lib/components/CourseProgress.svelte';
	import Platform from '#lib/components/landing/Platform.svelte';
	import { hue } from '#lib/course-look.ts';
	import { duration } from '#lib/format.ts';
	import Seo from '#lib/components/Seo.svelte';
	import { ogImage } from '#lib/og.ts';
	import { breadcrumbs } from '#lib/seo.ts';
	import { href } from '#lib/i18n.ts';
	import { m } from '#lib/paraglide/messages.js';
	import PauseAnimations from '#lib/components/PauseAnimations.svelte';
	let { data } = $props();
</script>

<Seo
	title={m.courses_seo_title()}
	description={m.courses_seo_description({
		courses: data.facts.courses.length,
		exercises: data.facts.exercises
	})}
	image={ogImage('courses')}
	imageAlt={m.courses_image_alt()}
	ld={[
		{
			'@type': 'ItemList',
			itemListElement: data.facts.courses.map((c, i) => ({
				'@type': 'ListItem',
				position: i + 1,
				url: `${data.origin}${href(`/courses/${c.id}`)}`
			}))
		},
		breadcrumbs(data.origin, [[m.courses_title(), href('/courses')]])
	]}
/>

<section class="mx-auto max-w-page px-4 pt-16 md:px-8">
	<h1 class="text-4xl font-semibold">{m.courses_title()}</h1>
	<p class="mt-3 max-w-2xl text-lg text-fg-2">
		{m.courses_intro({ exercises: data.facts.exercises, courses: data.facts.courses.length })}
	</p>
	<div class="mt-10 grid gap-5 md:grid-cols-2">
		{#each data.facts.courses as c (c.id)}
			<a
				href={href(`/courses/${c.id}`)}
				class="group relative isolate flex flex-col overflow-hidden card p-6 hover:border-line-strong"
				style={hue(c.color)}
			>
				<CourseGlyph
					icon={c.icon}
					class="absolute -top-8 -right-8 -z-10 size-40 text-(--hue) opacity-[0.07] transition-transform duration-(--duration-slow) ease-(--ease-out) motion-safe:group-hover:-rotate-6"
				/>
				<div class="flex items-center gap-3">
					{#if data.solved}<CourseProgress
							icon={c.icon}
							color={c.color}
							done={data.solved[c.id]}
							total={c.exercises}
							label={m.courses_progress({ done: data.solved[c.id], total: c.exercises })}
							completedLabel={m.courses_completed()}
						/>{:else}<CourseMark icon={c.icon} color={c.color} />{/if}
					<!-- Course text stays English (ADR 0013); lang tells screen readers. -->
					<span
						class="w-fit rounded-xs bg-surface px-2 text-xs font-medium text-fg-2 capitalize"
						lang="en"
					>
						{c.level}
					</span>
					<!-- Free leaves part of this course shut (opens() in lib/plans.ts). -->
					{#if data.locked[c.id] !== false}<span
							class="ml-auto inline-flex items-center gap-1 text-xs text-muted"
						>
							<Lock class="size-3.5" aria-hidden="true" />
							<!-- Narrowed Free names its free modules, the old rule just Pro. -->
							{data.locked[c.id] === 1
								? m.courses_free_module()
								: data.locked[c.id]
									? m.courses_free_modules({ n: data.locked[c.id] as number })
									: 'Pro'}
						</span>{/if}
				</div>
				<h2 class="mt-3 text-lg font-semibold group-hover:text-accent-600" lang="en">{c.title}</h2>
				<p class="mt-1 text-sm text-fg-2" lang="en">{c.summary}</p>
				<p class="mt-auto pt-5 text-sm text-muted">
					{m.courses_count({ exercises: c.exercises })} · {duration(c.minutes)}
				</p>
				{#if c.track}<p class="mt-1 text-sm text-muted">
						{m.courses_track({ track: c.track.toUpperCase() })}
					</p>{/if}
			</a>
		{/each}
	</div>
</section>

<section class="mx-auto max-w-page px-4 pt-16 md:px-8">
	<Platform />
	<PauseAnimations class="mt-3 text-fg-2 hover:text-fg" />
</section>
