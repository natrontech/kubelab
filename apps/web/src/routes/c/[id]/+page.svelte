<script lang="ts">
	import { Award, Link, Printer, Send, Share2 } from '@lucide/svelte';
	import CourseGlyph from '#lib/components/CourseGlyph.svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
	import Logo from '#lib/components/Logo.svelte';
	import { hue } from '#lib/course-look.ts';
	import Seo from '#lib/components/Seo.svelte';
	import { goal } from '#lib/goals.ts';
	let { data } = $props();
	const c = $derived(data.cert);
	const date = $derived(
		new Date(c.issuedAt).toLocaleDateString('en-GB', {
			day: 'numeric',
			month: 'long',
			year: 'numeric'
		})
	);
	const issued = $derived(new Date(c.issuedAt));
	let copied = $state('');
	async function copy(what: 'link' | 'badge', text: string) {
		await navigator.clipboard.writeText(text);
		copied = what;
		goal('Share certificate', { via: what });
	}
	const post = $derived(
		'https://www.linkedin.com/sharing/share-offsite/?' + new URLSearchParams({ url: c.url })
	);
	const markdown = $derived(`[![KubeLab: ${data.course.title} completed](${c.badge})](${c.url})`);
	const linkedin = $derived(
		'https://www.linkedin.com/profile/add?' +
			new URLSearchParams({
				startTask: 'CERTIFICATION_NAME',
				name: `${data.course.title} (completed)`,
				organizationName: 'KubeLab by Natron Tech AG',
				issueYear: String(issued.getFullYear()),
				issueMonth: String(issued.getMonth() + 1),
				certUrl: c.url,
				certId: c.short
			})
	);
</script>

<Seo
	title="{c.name}: {data.course.title} certificate · KubeLab"
	description="{c.name} completed {data.course
		.exercises} hands-on exercises in the KubeLab course {data.course
		.title}. Certificate ID {c.short}."
	image={data.course.image}
	imageAlt="KubeLab course {data.course.title}"
/>
<svelte:head>
	<meta name="robots" content="noindex" />
</svelte:head>

<header class="border-b border-line bg-surface print:hidden">
	<div class="mx-auto flex h-topbar max-w-page items-center px-4 md:px-8">
		<Logo />
		{#if !data.user}<a href="/signup" class="ml-auto btn-primary btn-sm">Start free</a>{/if}
	</div>
</header>

<main class="mx-auto max-w-page px-4 py-10 md:px-8">
	{#if c.revokedAt}
		<p
			class="mb-6 rounded-md border border-danger-200 bg-danger-50 p-3 text-sm text-danger-700"
			role="alert"
		>
			This certificate was revoked on {new Date(c.revokedAt).toLocaleDateString('en-GB')}.
		</p>
	{/if}
	<div class="print:hidden">
		<p class="text-sm text-muted">Certificate of completion</p>
		<h1 class="mt-1 text-3xl font-semibold">{data.course.title}</h1>
		<p class="mt-2 text-fg-2">
			Issued to {c.name} on {date} · ID <span class="font-mono">{c.short}</span>
		</p>
		{#if data.owner}
			<div class="mt-5 flex flex-wrap gap-2">
				<button class="btn-secondary btn-sm" onclick={() => print()}>
					<Printer class="size-4" /> Save as PDF
				</button>
				<a
					class="btn-secondary btn-sm"
					href={linkedin}
					target="_blank"
					rel="noopener"
					onclick={() => goal('Share certificate', { via: 'linkedin-profile' })}
				>
					<Share2 class="size-4" aria-hidden="true" /> Add to LinkedIn
				</a>
				<a
					class="btn-secondary btn-sm"
					href={post}
					target="_blank"
					rel="noopener"
					onclick={() => goal('Share certificate', { via: 'linkedin-post' })}
				>
					<Send class="size-4" aria-hidden="true" /> Post on LinkedIn
				</a>
				<button class="btn-secondary btn-sm" onclick={() => copy('link', c.url)}>
					<Link class="size-4" aria-hidden="true" />
					{copied === 'link' ? 'Link copied' : 'Copy link'}
				</button>
			</div>
		{/if}
	</div>

	<div class="mt-8 grid gap-6 lg:grid-cols-[1fr_16rem] print:mt-0 print:block">
		<article
			class="relative isolate aspect-[1.414] overflow-hidden rounded-xl border border-line bg-surface p-8 [print-color-adjust:exact] md:p-12 {c.revokedAt
				? 'opacity-50 grayscale'
				: ''}"
			style={hue(data.course.color)}
			aria-label="Certificate"
		>
			<div class="absolute inset-x-0 top-0 h-1.5 bg-(--hue)"></div>
			<CourseGlyph
				icon={data.course.icon}
				class="absolute -right-[6%] -bottom-[12%] -z-10 w-[42%] text-(--hue) opacity-[0.06]"
			/>
			<div class="flex items-start justify-between">
				<Logo href="" /><span class="font-mono text-xs text-muted">{c.short}</span>
			</div>
			<div class="mt-[6%] flex items-center gap-3">
				<CourseMark icon={data.course.icon} color={data.course.color} />
				<p class="eyebrow">Certificate of completion</p>
			</div>
			<p class="mt-4 text-3xl font-semibold md:text-4xl">{c.name}</p>
			<p class="mt-3 text-lg text-fg-2">
				completed <strong class="font-semibold text-fg">
					{data.course.title}
				</strong>{#if data.course.exercises}: {data.course.exercises} hands-on exercises{/if}
			</p>
			{#if data.course.track}<p class="mt-1 text-sm text-muted">
					Exercises aligned with the {data.course.track.toUpperCase()} curriculum
				</p>{/if}
			<div
				class="absolute inset-x-8 bottom-8 flex items-end justify-between text-sm text-muted md:inset-x-12 md:bottom-12"
			>
				<span>{date}</span><span class="font-mono text-xs">
					{c.url.replace(/^https?:\/\//, '')}
				</span>
			</div>
		</article>
		<aside class="space-y-4 text-sm print:hidden">
			{#if data.owner && !c.revokedAt}
				<div class="card p-5">
					<p class="flex items-center gap-2 font-semibold">
						<Award class="size-4 text-accent-600" aria-hidden="true" /> Badge
					</p>
					<p class="mt-1 text-fg-2">For your GitHub profile or a README. It links here.</p>
					<img class="mt-3" src={c.badge} alt="KubeLab: {data.course.title} completed" />
					<label class="mt-3 block text-xs font-medium text-fg-2" for="badge-md">Markdown</label>
					<textarea
						id="badge-md"
						class="mt-1 field h-24 resize-none font-mono text-xs"
						readonly
						value={markdown}
						onfocus={(e) => e.currentTarget.select()}></textarea>
					<button class="mt-2 btn-secondary btn-sm" onclick={() => copy('badge', markdown)}>
						{copied === 'badge' ? 'Markdown copied' : 'Copy Markdown'}
					</button>
				</div>
			{/if}
			<div class="card p-5">
				<p class="font-semibold">Issued by</p>
				<p class="mt-1 text-fg-2">KubeLab, operated by Natron Tech AG, Bern, Switzerland.</p>
			</div>
			<div class="card p-5">
				<p class="font-semibold">Course</p>
				<p class="mt-1 text-fg-2">
					{data.course.exercises} hands-on exercises, each in a VM of its own.
				</p>
				<a class="mt-3 inline-block font-medium text-accent-600" href="/courses/{data.course.id}">
					View course
				</a>
			</div>
		</aside>
	</div>
	<p class="mt-8 max-w-prose text-sm text-muted">
		This page confirms that KubeLab issued this certificate. It records completed exercises. It is
		not a proctored exam. CKA, CKAD and CKS are trademarks of The Linux Foundation. KubeLab is not
		affiliated with The Linux Foundation.
	</p>
</main>
