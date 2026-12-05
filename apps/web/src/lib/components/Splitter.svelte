<script lang="ts">
	// A drag handle between two panes. Arrow keys move it by 16 px, so it works
	// without a pointer (WCAG 2.5.7). `size` is the first pane's size in px,
	// remembered per browser under `key`.
	let {
		size = $bindable(),
		min,
		max,
		vertical = false,
		invert = false,
		key,
		label,
		class: cls = ''
	}: {
		size: number;
		min: number;
		max: () => number;
		vertical?: boolean;
		/** The first pane is after the handle (a reversed flex row or column). */
		invert?: boolean;
		key: string;
		label: string;
		class?: string;
	} = $props();

	const clamp = (v: number) => Math.round(Math.max(min, Math.min(max(), v)));

	$effect.pre(() => {
		try {
			const v = Number(localStorage.getItem(key));
			if (v) size = clamp(v);
		} catch {
			// no storage: keep the default
		}
	});

	function set(v: number) {
		size = clamp(v);
		try {
			localStorage.setItem(key, String(size));
		} catch {
			// no storage
		}
	}

	function down(e: PointerEvent) {
		const el = e.currentTarget as HTMLElement;
		el.setPointerCapture(e.pointerId);
		const start = vertical ? e.clientY : e.clientX;
		const from = size;
		const sign = invert ? -1 : 1;
		const move = (m: PointerEvent) =>
			set(from + sign * ((vertical ? m.clientY : m.clientX) - start));
		const up = () => {
			el.removeEventListener('pointermove', move);
			el.removeEventListener('pointerup', up);
		};
		el.addEventListener('pointermove', move);
		el.addEventListener('pointerup', up);
	}

	function keys(e: KeyboardEvent) {
		const step = { ArrowLeft: -16, ArrowUp: -16, ArrowRight: 16, ArrowDown: 16 }[e.key];
		if (e.key === 'Home') set(min);
		else if (e.key === 'End') set(max());
		else if (step) set(size + (invert ? -step : step));
		else return;
		e.preventDefault();
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
	role="separator"
	tabindex="0"
	aria-label={label}
	aria-orientation={vertical ? 'horizontal' : 'vertical'}
	aria-valuenow={size}
	aria-valuemin={min}
	aria-valuemax={max()}
	class="group relative z-10 shrink-0 touch-none select-none {vertical
		? 'h-1.5 w-full cursor-row-resize'
		: 'h-full w-1.5 cursor-col-resize'} bg-line/60 hover:bg-accent-200 focus-visible:bg-accent-500 {cls}"
	onpointerdown={down}
	onkeydown={keys}
	ondblclick={() => set((min + max()) / 2)}
></div>
