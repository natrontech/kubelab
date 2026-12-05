<script lang="ts">
	import { ArrowRight } from '@lucide/svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { ogImage } from '#lib/og.ts';
	let { data } = $props();
</script>

<Seo
	title="Help · KubeLab"
	description="How KubeLab works: your first lab, the terminal, checks and hints, lab hours, workshops and your account."
	image={ogImage('help')}
	imageAlt="KubeLab help"
/>

<section class="mx-auto max-w-page px-4 pt-16 md:px-8">
	<h1 class="text-4xl font-semibold">Help</h1>
	<p class="mt-3 max-w-2xl text-lg text-fg-2">
		How KubeLab works, from your first lab to deleting your account.
	</p>
	<ul class="mt-10 grid gap-5 md:grid-cols-3">
		{#each data.pages as p (p.slug)}
			<li>
				<a
					href="/help/{p.slug}"
					class="group flex h-full flex-col card p-6 hover:border-line-strong"
				>
					<h2 class="font-semibold group-hover:text-accent-600">{p.title}</h2>
					<p class="mt-1 text-sm text-fg-2">{p.summary}</p>
					<span
						class="mt-auto inline-flex items-center gap-1 pt-5 text-sm font-medium text-accent-600"
						aria-hidden="true"
					>
						Read <ArrowRight class="size-4" />
					</span>
				</a>
			</li>
		{/each}
	</ul>
	<p class="mt-10 text-fg-2">
		Not answered here? Write to <a
			class="text-accent-600 underline underline-offset-2"
			href="mailto:support@kubelab.ch"
		>
			support@kubelab.ch
		</a>.
	</p>
</section>
