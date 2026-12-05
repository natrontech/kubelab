<!-- The exercise player in miniature, for the blue field. One 12 s loop: the second command
     types, its output appears, the second check passes and the XP pill pops. Decoration only.
     Under reduced motion every element shows its final state. -->
<div
	class="player grid w-[52rem] grid-cols-[18rem_1fr] overflow-hidden rounded-[20px] bg-white text-fg shadow-[0_30px_60px_-20px_rgb(0_0_0/0.35)]"
	aria-hidden="true"
>
	<div class="flex flex-col p-7">
		<p class="text-sm text-muted">Kubernetes basics · 3 of 12</p>
		<p class="mt-1.5 font-display text-3xl font-extrabold tracking-tight">Run a pod</p>
		<p class="mt-3 text-[15px] leading-normal text-fg-2">
			Start a pod named <code>web</code> from <code>nginx</code> in the namespace <code>app1</code>.
		</p>
		<ul class="mt-7 space-y-2 text-[15px] font-medium">
			<li class="row"><span class="dot">✓</span>Pod web exists</li>
			<li class="row second"><span class="dot">✓</span>Pod web is Running</li>
		</ul>
		<div class="mt-7 flex items-center justify-between">
			<span class="rounded-full bg-accent-600 px-5 py-2.5 text-[15px] font-semibold text-white">
				Check
			</span>
			<span class="xp rounded-full bg-pop-yellow px-3.5 py-1.5 font-display text-xl font-extrabold">
				+20 XP
			</span>
		</div>
	</div>
	<pre class="bg-term-bg p-7 font-mono text-sm leading-[1.75] text-term-fg"><span
			class="text-term-accent">#</span
		> kubectl run web --image nginx -n app1
pod/web created
<span class="text-term-accent">#</span> <span class="type">kubectl get pod web -n app1</span>
<span class="out"
			><span class="text-term-muted">NAME   READY   STATUS    AGE</span>
web    1/1     <span class="text-term-success">Running</span>   9s
<span class="text-term-accent">#</span> <span class="cur"></span></span
		></pre>
</div>

<style>
	code {
		border-radius: 4px;
		background: var(--color-accent-50);
		padding: 1px 5px;
		font-family: var(--font-mono);
		font-size: 13px;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 10px;
		border-radius: 12px;
		background: var(--color-accent-50);
		padding: 12px 14px;
	}
	.dot {
		display: grid;
		flex: none;
		place-items: center;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: var(--color-success-600);
		color: #fff;
		font-size: 12px;
		font-weight: 700;
	}
	.type {
		display: inline-block;
		overflow: hidden;
		vertical-align: bottom;
		width: 27ch;
		animation: type 12s infinite;
	}
	.out {
		animation: show 12s infinite;
	}
	.second {
		animation: row 12s infinite;
	}
	.second .dot {
		animation: pass 12s infinite;
	}
	.xp {
		animation: pop 12s infinite;
	}
	.cur {
		display: inline-block;
		width: 8px;
		height: 16px;
		background: var(--color-term-accent);
		vertical-align: -3px;
		animation: blink 1.1s steps(1) infinite;
	}
	@keyframes type {
		0%,
		4% {
			width: 0;
			animation-timing-function: steps(27, end);
		}
		18%,
		100% {
			width: 27ch;
		}
	}
	@keyframes show {
		0%,
		20% {
			opacity: 0;
		}
		24%,
		100% {
			opacity: 1;
		}
	}
	@keyframes pass {
		0%,
		42% {
			background: #fff;
			box-shadow: inset 0 0 0 2px var(--color-muted);
			color: transparent;
		}
		46%,
		100% {
			background: var(--color-success-600);
			box-shadow: none;
			color: #fff;
		}
	}
	@keyframes row {
		0%,
		42% {
			background: var(--color-accent-50);
		}
		46% {
			background: var(--color-success-50);
		}
		60%,
		100% {
			background: var(--color-accent-50);
		}
	}
	@keyframes pop {
		0%,
		48% {
			opacity: 0;
			transform: scale(0.6);
		}
		54% {
			opacity: 1;
			transform: scale(1.1);
		}
		58%,
		100% {
			opacity: 1;
			transform: none;
		}
	}
	@keyframes blink {
		50% {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.player * {
			animation: none !important;
		}
	}
</style>
