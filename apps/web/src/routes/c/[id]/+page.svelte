<script lang="ts">
	import { Award, Link, Printer, Send, Share2 } from '@lucide/svelte';
	import Certificate from '#lib/components/Certificate.svelte';
	import Logo from '#lib/components/Logo.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { goal } from '#lib/goals.ts';
	let { data } = $props();
	const c = $derived(data.cert);
	// Swiss time, on the server and in every browser: the date must not move by viewer.
	const TZ = 'Europe/Zurich';
	// "7 December 2026": a numeric 07/12/2026 reads as July 12 in the US.
	const long = (d: Date | string) =>
		new Date(d).toLocaleDateString('en-GB', {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			timeZone: TZ
		});
	const date = $derived(long(c.issuedAt));
	const [issueYear, issueMonth] = $derived(
		new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(c.issuedAt)).split('-')
	);
	let copied = $state('');
	let certW = $state(0);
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
				issueYear,
				issueMonth: String(Number(issueMonth)),
				certUrl: c.url,
				certId: c.short
			})
	);
</script>

<!-- A revoked certificate's preview must not claim the course was completed. -->
<Seo
	title="{c.name}: {data.course.title} certificate{c.revokedAt ? ' (revoked)' : ''} · KubeLab"
	description={c.revokedAt
		? `This certificate was revoked. Certificate ID ${c.short}.`
		: `${c.name} completed ${data.course.exercises} hands-on exercises in the KubeLab course ${data.course.title}. Certificate ID ${c.short}.`}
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
			This certificate was revoked on {long(c.revokedAt)}.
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
					<span class="sr-only">(opens in a new tab)</span>
				</a>
				<a
					class="btn-secondary btn-sm"
					href={post}
					target="_blank"
					rel="noopener"
					onclick={() => goal('Share certificate', { via: 'linkedin-post' })}
				>
					<Send class="size-4" aria-hidden="true" /> Post on LinkedIn
					<span class="sr-only">(opens in a new tab)</span>
				</a>
				<button class="btn-secondary btn-sm" onclick={() => copy('link', c.url)}>
					<Link class="size-4" aria-hidden="true" />
					{copied === 'link' ? 'Link copied' : 'Copy link'}
				</button>
			</div>
		{/if}
	</div>

	<div class="mt-8 grid gap-6 lg:grid-cols-[1fr_16rem] print:mt-0 print:block">
		<!-- Phones get the 640 px layout scaled down: at full width the text overflows.
		     Until the width is measured, the card stays hidden there: unscaled, it shows cut off. -->
		<div class="relative aspect-[1.414] sm:contents print:contents" bind:clientWidth={certW}>
			<div
				class={[
					'max-sm:absolute max-sm:top-0 max-sm:left-0 max-sm:w-[640px] max-sm:origin-top-left print:static print:w-auto',
					!certW && 'max-sm:invisible'
				]}
				style:transform={certW && certW < 640 ? `scale(${certW / 640})` : null}
			>
				<Certificate
					name={c.name}
					course={data.course}
					short={c.short}
					{date}
					url={c.url}
					revoked={!!c.revokedAt}
				/>
			</div>
		</div>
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
				{#if data.course.public}
					<a class="mt-3 inline-block font-medium text-accent-600" href="/courses/{data.course.id}">
						View course
					</a>
				{/if}
			</div>
		</aside>
	</div>
	<p class="mt-8 max-w-prose text-sm text-muted">
		This page confirms that KubeLab issued this certificate. It records completed exercises. It is
		not a proctored exam. CKA, CKAD and CKS are trademarks of The Linux Foundation. KubeLab is not
		affiliated with The Linux Foundation.
	</p>
</main>
