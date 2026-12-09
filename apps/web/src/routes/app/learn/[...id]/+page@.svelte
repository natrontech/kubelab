<script lang="ts">
	import { goal } from '#lib/goals.ts';
	import Flask from '#lib/components/Flask.svelte';
	import { onMount, tick } from 'svelte';
	import {
		ArrowLeft,
		ArrowRight,
		BookOpen,
		Check,
		ChevronDown,
		ChevronLeft,
		ChevronRight,
		Circle,
		CircleCheck,
		Clock,
		CircleDashed,
		CircleDot,
		CircleX,
		Eye,
		Flame,
		Hand,
		Lightbulb,
		Medal,
		Megaphone,
		Loader,
		RotateCcw,
		Search,
		Square,
		Play,
		FileCode,
		GripVertical,
		LayoutPanelTop,
		Lock,
		TriangleAlert
	} from '@lucide/svelte';
	import Terminal from '#lib/components/Terminal.svelte';
	import SearchPalette from '#lib/components/SearchPalette.svelte';
	import Support from '#lib/components/Support.svelte';
	import CourseMark from '#lib/components/CourseMark.svelte';
	import FilePane from '#lib/components/FilePane.svelte';
	import Splitter from '#lib/components/Splitter.svelte';
	import { Popover } from 'bits-ui';
	import { Env } from '#lib/env.svelte.ts';
	import { labNotice, stopNotice, stopTitle, type LabSnap } from '#lib/lab-notices.ts';
	import { notify } from '#lib/notify.ts';
	import NotifyToggle from '#lib/components/NotifyToggle.svelte';
	import { statsLine, type ExerciseStats } from '#lib/exercise-stats.ts';
	import { net, request } from '#lib/net.svelte.ts';
	import { ask } from '#lib/confirm.svelte.ts';
	import type { RequestKind } from '#lib/workshop.ts';
	import { badgeLabel, hourPack, plans, xpForLevel, level } from '#lib/plans.ts';
	import { earnedXp } from '#lib/streak-xp.ts';

	let { data } = $props();
	const ex = $derived(data.exercise);

	type Result = { id: string; title: string; passed: boolean; output: string };
	type Award = {
		xp: number;
		badges: string[];
		certificate?: string;
		totalXp: number;
		streak: number;
		stats: ExerciseStats | null;
	};

	const env = new Env();
	let prepared = $state<string | null>(null); // "<env>:<exercise>" set up last
	let moved = $state(false); // the lab holds a different exercise
	// The one it holds, when the learner has not solved it: setting up here deletes its work.
	let held = $state<{ id: string; title: string } | null>(null);
	let preparing = $state(false);
	let prepError = $state('');
	let checking = $state(false);
	let results = $state<Result[] | null>(null);
	let checkError = $state('');
	let hints = $state<string[]>([]);
	let solution = $state('');
	let why = $state('');
	let award = $state<Award | null>(null);
	let hintBusy = $state(false);
	let hintError = $state('');
	let newHint = $state(-1); // the hint revealed in this visit animates in
	let askSolution = $state(false);
	let solutionBusy = $state(false);
	let solutionError = $state('');
	let solutionFresh = $state(false);
	let checksEl = $state<HTMLElement>();
	let hintsEl = $state<HTMLElement>();
	let solutionBtn = $state<HTMLButtonElement>();
	let solutionToggle = $state<HTMLButtonElement>();
	let solutionEl = $state<HTMLDivElement>();
	let checkBtn = $state<HTMLButtonElement | null>(null);
	let completed = $state(false);
	// Free ends at the taster of a course above beginner: no link leads into the redirect.
	const nextOpen = $derived(Boolean(data.nav.next) && !data.nextLocked);
	let termState = $state<'connecting' | 'open' | 'closed' | 'failing'>('connecting');
	let tab = $state<'task' | 'terminal' | 'files'>('task');
	let filesOpen = $state(false); // wide screens: the editor above the terminal
	let files = $state<FilePane>();
	// Wide screens: drag handles size the task pane and the editor (px, kept per browser).
	let taskW = $state(416);
	let editorH = $state(360);
	let editorW = $state(520);
	let rowW = $state(0);
	let labH = $state(0);
	let labW = $state(0);
	// Wide screens: where the editor sits next to the terminal, and the task's side.
	// Dragged by the grips (drop zones appear) or picked in the Layout menu.
	type Dock = 'top' | 'bottom' | 'left' | 'right';
	let dock = $state<Dock>('top');
	let taskSide = $state<'left' | 'right'>('left');
	let dragging = $state<'editor' | 'task' | null>(null);
	let layoutOpen = $state(false);
	const editorRow = $derived(dock === 'left' || dock === 'right');
	const labDir: Record<Dock, string> = {
		top: 'lg:flex-col',
		bottom: 'lg:flex-col-reverse',
		left: 'lg:flex-row',
		right: 'lg:flex-row-reverse'
	};
	onMount(() => {
		try {
			const l = JSON.parse(localStorage.getItem('kubelab:layout') ?? '{}');
			if (l.dock in labDir) dock = l.dock;
			if (l.taskSide === 'right') taskSide = 'right';
		} catch {
			// no storage: defaults
		}
	});
	function setLayout(d: Dock, side: 'left' | 'right') {
		[dock, taskSide] = [d, side];
		try {
			localStorage.setItem('kubelab:layout', JSON.stringify({ dock, taskSide }));
		} catch {
			// no storage
		}
	}
	function grip(what: 'editor' | 'task') {
		return (e: DragEvent) => {
			e.dataTransfer?.setData('text/plain', what);
			if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
			// After the drag image is taken, or the overlay would be in it.
			setTimeout(() => (dragging = what));
		};
	}
	const dropOn = (fn: () => void) => ({
		ondragover: (e: DragEvent) => e.preventDefault(),
		ondrop: (e: DragEvent) => {
			e.preventDefault();
			fn();
			dragging = null;
		}
	});
	const filesReady = $derived(env.state === 'ready');

	/** File paths in the task text, like `~/exercise/pod.yaml`, open in the editor. */
	const filePath = /^(~|\/)[\w.@+-]*(\/[\w.@+-]+)*\/?$/;
	function linkPaths(node: HTMLElement) {
		const run = () => {
			for (const c of node.querySelectorAll<HTMLElement>(':not(pre) > code')) {
				const p = c.textContent?.trim() ?? '';
				if (c.parentElement?.matches('button')) continue;
				const b = document.createElement('button');
				b.type = 'button';
				if (p.length >= 3 && filePath.test(p)) {
					b.className = 'file-link';
					b.dataset.path = p;
					b.title = `Open ${p} in the editor`;
				} else {
					// Names, namespaces and API versions copy on click.
					b.className = 'copy-code';
					b.title = `Copy ${p}`;
				}
				c.replaceWith(b);
				b.append(c);
			}
			for (const pre of node.querySelectorAll<HTMLElement>('pre:not(:has(> button.copy-block))')) {
				const b = document.createElement('button');
				b.type = 'button';
				b.className = 'copy-block';
				b.textContent = 'Copy';
				pre.append(b);
			}
		};
		run();
		const mo = new MutationObserver(run);
		mo.observe(node, { childList: true, subtree: true });
		const copied = (b: HTMLElement) => {
			b.dataset.copied = '';
			if (b.matches('.copy-block')) b.textContent = 'Copied';
			announce = 'Copied';
			setTimeout(() => {
				delete b.dataset.copied;
				if (b.matches('.copy-block')) b.textContent = 'Copy';
			}, 1500);
		};
		const click = (e: MouseEvent) => {
			const copy = (e.target as HTMLElement).closest<HTMLElement>(
				'button.copy-code, button.copy-block'
			);
			if (copy) {
				const text = (copy.closest('pre')?.querySelector('code') ?? copy).textContent?.trim() ?? '';
				void navigator.clipboard.writeText(text).then(() => copied(copy));
				return;
			}
			const b = (e.target as HTMLElement).closest<HTMLElement>('button.file-link');
			const p = b?.dataset.path;
			if (!b || !p || !files) return;
			// A path the editor cannot open, like a folder in a container, copies instead.
			// Safari copies only inside the click, so the clipboard waits for the answer.
			const text = files
				.open(p, () => ((filesOpen = true), (tab = 'files')))
				.then((opened) => (opened ? Promise.reject() : new Blob([p], { type: 'text/plain' })));
			text.catch(() => {});
			navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })]).then(
				() => copied(b),
				() => {}
			);
		};
		node.addEventListener('click', click);
		return { destroy: () => (mo.disconnect(), node.removeEventListener('click', click)) };
	}
	let tabMoves = $state(false);
	let palette = $state<SearchPalette>();
	let announce = $state('');
	let now = $state(Date.now());
	let nextBtn = $state<HTMLAnchorElement>();
	let taskPane = $state<HTMLElement>();
	let outlineOpen = $state(false);
	let outlineBtn = $state<HTMLButtonElement | null>(null);

	// The component stays mounted between exercises: reset per exercise.
	$effect(() => {
		completed = data.progress?.completed ?? false;
		hints = data.hints;
		solution = data.solution;
		why = data.why;
		results = null;
		checkError = '';
		prepError = '';
		award = null;
		hintError = solutionError = '';
		newHint = -1;
		askSolution = solutionFresh = false;
		// A request still running belongs to the last exercise: its answer is dropped.
		checking = hintBusy = solutionBusy = false;
		taskPane?.scrollTo({ top: 0 });
	});

	const want = $derived(env.status?.env?.id ? `${env.status.env.id}:${ex.id}` : null);
	const ready = $derived(env.state === 'ready' && prepared === want);
	const starting = $derived(
		env.state === 'requested' || env.state === 'provisioning' || (env.state === 'ready' && !ready)
	);
	const elapsed = $derived(
		env.status?.env && starting
			? Math.max(0, Math.round((now - new Date(env.status.env.requestedAt).getTime()) / 1000))
			: 0
	);
	const sessionLeft = $derived(
		env.status?.env
			? Math.max(0, Math.round((new Date(env.status.env.expiresAt).getTime() - now) / 60000))
			: 0
	);
	// Seconds to the idle stop, from the last activity the server saw (terminal input, Keep running).
	const idleLeft = $derived(
		env.state === 'ready' && env.status?.env
			? Math.round(
					(new Date(env.status.env.lastActivityAt).getTime() +
						env.status.env.idleMinutes * 60_000 -
						now) /
						1000
				)
			: Infinity
	);
	const idleMin = $derived(Math.max(1, Math.ceil(idleLeft / 60)));
	const warning = $derived(
		env.state !== 'ready' ? '' : idleLeft <= 180 ? 'idle' : sessionLeft <= 10 ? 'session' : ''
	);
	const unsaved = $derived(!!env.status?.env?.unsaved);
	// Lab news: screen readers hear it once, not every tick of a countdown, and a hidden
	// tab also shows it as a notification if the learner opted in.
	let snap: LabSnap | null = null;
	$effect(() => {
		const next: LabSnap = {
			phase: ready
				? 'ready'
				: starting
					? 'starting'
					: env.state === 'stopping'
						? 'stopping'
						: 'none',
			sessionLeft,
			idleMin: warning === 'idle' ? idleMin : 0,
			saved: !unsaved,
			hoursOut: env.minutesLeft - sessionLeft < 5,
			exercise: ex.title,
			stopped: stopNotice(env.status, env.minutesLeft)
		};
		const n = labNotice(snap, next);
		snap = next;
		if (!n) return;
		announce = `${n.title}. ${n.body}`;
		notify(n.title, n.body, 'lab');
	});
	const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`);
	const hoursLeft = $derived(`${fmtMin(env.minutesLeft)} left`);
	// The session control: this lab's time and the plan's hours, each as a share of its whole.
	let sessionOpen = $state(false);
	const sessionTotal = $derived(
		env.status?.env?.readyAt
			? Math.max(
					1,
					Math.round(
						(new Date(env.status.env.expiresAt).getTime() -
							new Date(env.status.env.readyAt).getTime()) /
							60000
					)
				)
			: 0
	);
	const stopsAt = $derived(
		env.status?.env
			? new Date(env.status.env.expiresAt).toLocaleTimeString([], {
					hour: '2-digit',
					minute: '2-digit'
				})
			: ''
	);
	// Under an hour of plan time the bar shows it too, in warning colours.
	const hoursLow = $derived(!!env.status && env.minutesLeft < 60);
	// Seconds since Stop: the stopping screen counts up so the wait has a size.
	let stopAt = $state(0);
	$effect(() => {
		if (env.state === 'stopping' && !stopAt) stopAt = now;
		if (env.state !== 'stopping') stopAt = 0;
	});
	const stopElapsed = $derived(stopAt ? Math.max(0, Math.round((now - stopAt) / 1000)) : 0);
	const passing = $derived(
		results ? results.filter((r) => r.passed).length : completed ? ex.checks.length : 0
	);
	// A check run's verdict. Rows tick one by one, STAGGER ms apart; the verdict lands after.
	const verdict = $derived(
		results ? (results.length && results.every((r) => r.passed) ? 'pass' : 'fail') : null
	);
	const STAGGER = 140;
	const settle = $derived((results?.length ?? 0) * STAGGER + 160);
	const lvl = $derived(award ? level(award.totalXp) : 0);
	const lvlBar = $derived.by(() => {
		if (!award) return { from: 0, to: 0, up: false };
		const base = xpForLevel(lvl);
		const pct = (x: number) =>
			Math.max(0, Math.min(100, ((x - base) / (xpForLevel(lvl + 1) - base)) * 100));
		const before = award.totalXp - award.xp;
		return { from: pct(before), to: pct(award.totalXp), up: before < base };
	});
	const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
	// A check passed in this visit marks the current row done before the next load.
	const outline = $derived(
		data.outline.map((m) => ({
			...m,
			exercises: m.exercises.map((e) =>
				e.id === ex.id && completed ? { ...e, status: 'done' as const } : e
			)
		}))
	);
	const outlineDone = $derived(
		outline.reduce((n, m) => n + m.exercises.filter((e) => e.status === 'done').length, 0)
	);
	const STATUS = { done: 'Done', started: 'Started', new: 'Not started' } as const;
	// Hints stop costing once the XP is down to 30 %.
	const xpNow = $derived(earnedXp(ex.xp, hints.length, false));
	const hintCost = $derived(xpNow - earnedXp(ex.xp, hints.length + 1, false));

	// The lab holds one exercise at a time: each setup deletes the other exercises'
	// namespaces. The server skips the setup when the lab holds this exercise already; it
	// knows best, since an exam or another device may have changed the lab. It also skips
	// it when the lab holds another exercise the learner has not solved: opening a page
	// must not delete that work, so the learner decides. The key tells other tabs which
	// exercise this lab holds.
	const setupKey = (envId: string) => `kubelab:setup:${envId}`;

	async function prepare(force = false, reset = false) {
		const k = want;
		const envId = env.status?.env?.id;
		const id = ex.id;
		if (!k || !envId || preparing) return;
		if (
			force &&
			prepared === k &&
			!(await ask({
				title: 'Reset this exercise?',
				body: 'The setup runs again. Your other work in the cluster stays.',
				ok: 'Reset'
			}))
		)
			return;
		preparing = true;
		prepError = '';
		moved = false;
		held = null;
		// Reset and Try again set up anew; otherwise a restored lab keeps its work.
		const r = await post('start', force ? { fresh: true, reset } : {});
		preparing = false;
		if (!r.ok) {
			prepFor = k;
			return (prepError = r.message);
		}
		if (r.held) {
			// The server read the lab: back on that exercise, the page is ready at once.
			prepared = `${envId}:${r.held.id}`;
			prepFor = k;
			moved = true;
			held = r.held;
			prepError =
				`Your lab still has your work on “${r.held.title}”, which is not solved. ` +
				'Setting up this exercise deletes it.';
			return;
		}
		localStorage.setItem(setupKey(envId), id);
		prepared = k;
		results = null;
	}

	// Another tab set up a different exercise in this lab: its setup deleted this one's
	// namespaces. Say so instead of setting up again, or two tabs would undo each other.
	function displaced(e: StorageEvent) {
		const envId = env.status?.env?.id;
		if (!envId || prepared !== want || e.key !== setupKey(envId)) return;
		if (!e.newValue || e.newValue === ex.id) return;
		prepared = held = null;
		prepFor = want ?? '';
		moved = true;
		prepError =
			'Another tab set up a different exercise in this lab. Set this one up again to work on it here.';
	}

	// An error belongs to the lab and exercise it came from: a new lab sets up again.
	let prepFor = '';
	$effect(() => {
		if (env.state === 'ready' && want && prepared !== want && !(prepError && prepFor === want))
			prepare();
	});

	async function post(action: string, extra: object = {}) {
		const r = await request(`/api/exercise/${action}`, {
			method: 'POST',
			json: { id: ex.id, ...extra },
			// Setup and checks run in the VM: the server waits up to 210 s for them.
			timeout: action === 'check' || action === 'start' ? 220_000 : 15_000
		});
		return { ...r.data, ok: r.ok, message: r.message };
	}

	async function check(fromKeyboard = false) {
		if (checking || !ready) return;
		const id = ex.id;
		// Check and Check again are different buttons: keep focus on whichever shows.
		const refocus = !fromKeyboard && document.activeElement === checkBtn;
		checking = true;
		checkError = '';
		results = null;
		announce = 'Running checks.';
		if (refocus) tick().then(() => checkBtn?.focus());
		const r = await post('check');
		if (id !== ex.id) return;
		checking = false;
		if (!r.ok) {
			checkError = r.message;
			announce = r.message;
			return;
		}
		results = r.results;
		const failing = (r.results as Result[]).filter((x) => !x.passed).map((x) => x.title);
		const passed = r.total > 0 && r.passed === r.total;
		announce =
			`${r.passed} of ${r.total} checks pass.` +
			(failing.length ? ` Failing: ${failing.join(', ')}.` : passed ? ' Exercise complete.' : '');
		if (passed) {
			completed = true;
			askSolution = false; // its XP warning no longer holds
			if (r.award) award = r.award;
			why = r.why;
			// The badge comes with an account's first solved exercise only.
			if (r.award?.badges.includes('first-steps')) goal('First check passed');
			if (!fromKeyboard) tab = 'task';
		}
		await tick();
		// Show the rows as they tick; the footer carries the verdict and the next step.
		checksEl?.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
		if (passed && !fromKeyboard) nextBtn?.focus({ preventScroll: true });
		else if (refocus) checkBtn?.focus({ preventScroll: true });
	}

	async function hint() {
		if (hintBusy) return;
		hintBusy = true;
		hintError = '';
		askSolution = false;
		const id = ex.id;
		const r = await post('hint', { index: hints.length });
		if (id !== ex.id) return;
		hintBusy = false;
		if (!r.ok) return (hintError = r.message);
		newHint = hints.length;
		hints = [...hints, r.html];
		tab = 'task';
		await tick();
		// The hint button may be gone now (last hint): focus moves to the hint, which reads it out.
		const shown = hintsEl?.lastElementChild as HTMLElement | null;
		shown?.scrollIntoView({ block: 'nearest', behavior: reduceMotion() ? 'auto' : 'smooth' });
		shown?.focus({ preventScroll: true });
	}

	// Before the exercise is done, the solution costs all XP: ask in place, not in a dialog.
	async function showSolution() {
		if (!completed && !askSolution) {
			askSolution = true;
			await tick();
			return solutionBtn?.focus();
		}
		solutionBusy = true;
		solutionError = '';
		const id = ex.id;
		const r = await post('solution');
		if (id !== ex.id) return;
		solutionBusy = false;
		if (!r.ok) return (solutionError = r.message);
		askSolution = false;
		solutionFresh = true;
		solution = r.html;
		await tick();
		solutionEl?.focus();
	}

	// Every plan gets its biggest machine: lab time counts the same for every size.
	const startLab = (fresh = false) => env.start(env.status?.plan.sizes.at(-1) ?? 'small', fresh);
	const startFresh = async () => {
		if (
			await ask({
				title: 'Start with a fresh cluster?',
				body: 'Everything you built in your saved lab is deleted. Your progress and XP stay.',
				ok: 'Start fresh',
				danger: true
			})
		)
			startLab(true);
	};

	// A lab that ran is saved when it stops, in an earlier visit or in this one.
	let ran = $state(false);
	$effect(() => {
		if (env.state === 'ready') ran = true;
	});

	// Stop and Cancel vanish with the click: focus goes to Start once the stopped screen shows.
	let startBtn = $state<HTMLButtonElement>();
	let refocus = $state(false);
	async function stopLab() {
		refocus = true;
		await env.stop();
	}
	$effect(() => {
		if (refocus && startBtn) {
			startBtn.focus();
			refocus = false;
		}
	});

	onMount(() => {
		env.poll().then(() => {
			if (env.state === 'none' && !env.status?.lastError && env.minutesLeft > 0 && data.verified)
				startLab();
		});
		// Capture phase: xterm swallows keys once the terminal has focus.
		const onKey = (e: KeyboardEvent) => {
			// A dialog (Help, Ask trainer) has its own keys: ⌘ Enter sends there.
			if ((e.target as Element).closest?.('dialog')) return;
			if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
				e.preventDefault();
				e.stopPropagation();
				check(document.activeElement?.closest('[role=application]') != null);
			} else if (
				// Search: ⌘K, or "/" outside a field. Not Ctrl K: bash uses it to cut a line.
				(e.metaKey && e.key.toLowerCase() === 'k') ||
				(e.key === '/' &&
					!(e.target as HTMLElement).isContentEditable &&
					!/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName))
			) {
				e.preventDefault();
				e.stopPropagation();
				palette?.open();
			} else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'm') {
				e.preventDefault();
				e.stopPropagation();
				tabMoves = !tabMoves;
				announce = tabMoves ? 'Tab moves focus.' : 'Tab goes to the terminal.';
			}
		};
		addEventListener('keydown', onKey, true);
		// Back online or back in the tab: ask for the lab state now instead of after the backoff.
		const wake = () => document.visibilityState === 'visible' && env.poll();
		addEventListener('online', wake);
		addEventListener('storage', displaced);
		document.addEventListener('visibilitychange', wake);
		const clock = setInterval(() => (now = Date.now() + env.skew), 1000);
		return () => {
			removeEventListener('keydown', onKey, true);
			removeEventListener('online', wake);
			removeEventListener('storage', displaced);
			document.removeEventListener('visibilitychange', wake);
			clearInterval(clock);
			env.dispose();
		};
	});

	const pill = $derived.by(() => {
		if (env.lost || !net.online)
			return { dot: 'bg-warning-500 animate-pulse', text: 'Connection lost', detail: 'retrying' };
		if (env.status?.lastError && env.state === 'none')
			return { dot: 'bg-danger-600', text: 'Lab failed' };
		// detail hides on phones, where the bar has no room for it
		// quiet: nothing to look at, so the Terminal tab shows the dot without the text
		if (ready)
			return {
				dot: 'bg-success-600',
				text: 'Running',
				detail: `${fmtMin(sessionLeft)} left`,
				quiet: true
			};
		// The lab runs, this exercise is not in it: the bar on the terminal says why.
		if (env.state === 'ready' && prepError) return { dot: 'bg-warning-500', text: 'Not set up' };
		if (env.state === 'ready' && !ready)
			return { dot: 'bg-warning-500 animate-pulse', text: 'Setting up' };
		if (starting)
			return { dot: 'bg-warning-500 animate-pulse', text: 'Booting', detail: `${elapsed} s` };
		if (env.state === 'stopping')
			return { dot: 'bg-warning-500 animate-pulse', text: unsaved ? 'Stopping' : 'Saving' };
		return { dot: 'bg-faint', text: 'Stopped' };
	});
	const steps = $derived([
		{
			label: env.status?.env?.queue
				? `Waiting for a free VM (number ${env.status.env.queue} in line)`
				: 'Claiming a VM',
			done: env.state !== 'requested'
		},
		{ label: 'Starting Kubernetes', done: env.state === 'ready' },
		{ label: 'Running exercise setup', done: ready }
	]);
	const diff: Record<string, string> = {
		beginner: 'text-success-600',
		intermediate: 'text-warning-700',
		advanced: 'text-danger-600'
	};
	const nextLevelXp = $derived(award ? xpForLevel(level(award.totalXp) + 1) : 0);

	// Workshop participants: trainer broadcast and "Ask your trainer", polled for new broadcasts.
	let ws = $derived(data.workshop);
	let asking = $state(false);
	let askDlg = $state<HTMLDialogElement>();
	let askKind = $state<RequestKind>('help');
	let askMsg = $state('');
	let askError = $state('');
	const askKinds: [RequestKind, string][] = [
		['help', 'I am stuck on this exercise'],
		['question', 'I have a question'],
		['problem', 'Something does not work']
	];
	async function askTrainer(e: SubmitEvent) {
		e.preventDefault();
		asking = true;
		const r = await request('/api/workshop/help', {
			method: 'POST',
			json: { exerciseId: ex.id, kind: askKind, message: askMsg }
		});
		asking = false;
		askError = r.ok ? '' : r.message;
		if (!r.ok) return;
		ws = r.data.workshop;
		askMsg = '';
		askDlg?.close();
		announce = 'Your trainer sees your request.';
	}
	$effect(() => {
		if (!data.workshop) return;
		const url = `/api/workshop/help?exercise=${encodeURIComponent(ex.id)}`;
		const t = setInterval(async () => {
			const r = await fetch(url).catch(() => null);
			if (r?.ok) ws = (await r.json()).workshop;
		}, 20_000);
		return () => clearInterval(t);
	});
</script>

<svelte:head><title>{ex.title} · KubeLab</title></svelte:head>

<a
	href="#task"
	class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:btn-primary"
>
	Skip to task
</a>
<a
	href="#terminal"
	class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:btn-primary"
>
	Skip to terminal
</a>
<p class="sr-only" aria-live="polite">{announce}</p>

<SearchPalette bind:this={palette} />

<div class="flex h-dvh flex-col bg-canvas">
	<header
		class="flex h-playerbar shrink-0 items-center gap-2 border-b border-line bg-surface px-3 sm:gap-3"
	>
		<a
			href="/app/courses/{data.course.id}"
			class="flex items-center gap-1 rounded-md p-1 text-fg-2 hover:bg-subtle"
			aria-label="Back to {data.course.title}"
		>
			<ArrowLeft class="size-4" />
		</a>
		<nav class="flex min-w-0 items-center gap-1.5 text-sm" aria-label="Breadcrumb">
			<a
				href="/app/courses/{data.course.id}"
				class="hidden min-w-0 items-center gap-2 text-muted hover:text-fg md:inline-flex"
			>
				<CourseMark icon={data.course.icon} color={data.course.color} size="sm" />
				<!-- Below lg the bar has room for the mark only. -->
				<span class="truncate max-lg:sr-only">{data.course.title}</span>
			</a>
			<span class="hidden text-faint md:inline" aria-hidden="true">/</span>
			<span class="hidden truncate text-muted xl:inline">{data.module}</span>
			<span class="hidden text-faint xl:inline" aria-hidden="true">/</span>
			<Popover.Root bind:open={outlineOpen}>
				<Popover.Trigger
					bind:ref={outlineBtn}
					class="flex shrink-0 items-center gap-1 rounded-md px-1 py-1 font-medium whitespace-nowrap tabular-nums hover:bg-subtle data-[state=open]:bg-subtle sm:px-1.5"
				>
					<span class="sr-only">Exercise</span>
					<span>{data.nav.index} of {data.nav.total}</span>
					<span class="sr-only">, show the course outline</span>
					<ChevronDown class="size-3.5 shrink-0 text-muted max-sm:hidden" aria-hidden="true" />
				</Popover.Trigger>
				<Popover.Portal>
					<Popover.Content
						sideOffset={6}
						align="start"
						collisionPadding={8}
						aria-labelledby="outline-title"
						onOpenAutoFocus={(e) => {
							e.preventDefault();
							// Centred: a plain focus() would scroll it under the sticky module heading.
							const cur = document.querySelector<HTMLElement>('#outline [aria-current]');
							cur?.focus({ preventScroll: true });
							cur?.scrollIntoView({ block: 'center' });
						}}
						class="z-50 flex max-h-[min(36rem,calc(100dvh-5rem))] w-96 max-w-[calc(100vw-1rem)] animate-fade-up flex-col rounded-xl border border-line bg-surface shadow-md"
					>
						<div class="flex items-baseline gap-3 border-b border-line px-3.5 py-2.5">
							<h2 id="outline-title" class="min-w-0 flex-1 truncate text-sm font-semibold">
								{data.course.title}
							</h2>
							<span class="shrink-0 font-mono text-xs text-muted tabular-nums">
								{outlineDone} of {data.nav.total} done
							</span>
						</div>
						<div id="outline" class="min-h-0 overflow-y-auto pb-1">
							{#each outline as m, mi (m.id)}
								{@const here = m.exercises.some((e) => e.id === ex.id)}
								<section aria-labelledby="outline-m{mi}">
									<h3
										id="outline-m{mi}"
										class="sticky top-0 z-10 flex items-baseline gap-2 bg-surface/95 px-3.5 pt-2.5 pb-1 text-xs font-medium backdrop-blur {here
											? 'text-fg'
											: 'text-muted'}"
									>
										<span class="min-w-0 flex-1 truncate">{mi + 1}. {m.title}</span>
										<span class="shrink-0 font-mono tabular-nums">
											{m.exercises.filter((e) => e.status === 'done').length}/{m.exercises.length}
										</span>
									</h3>
									<ol class="px-1">
										{#each m.exercises as e (e.id)}
											{@const current = e.id === ex.id}
											<li>
												{#if e.locked}
													<span
														class="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm text-muted"
													>
														<Lock class="size-4 shrink-0" aria-hidden="true" />
														<span class="sr-only">Needs Pro:</span>
														<span class="min-w-0 flex-1 truncate">{e.title}</span>
													</span>
												{:else}
													<a
														href="/app/learn/{e.id}"
														aria-current={current ? 'page' : undefined}
														onclick={() => {
															// Focus the trigger before the link unmounts; reset="false" keeps it there after the jump.
															outlineOpen = false;
															outlineBtn?.focus();
														}}
														data-sveltekit-reset="false"
														class="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm hover:bg-subtle {current
															? 'bg-accent-50 font-medium text-accent-700 hover:bg-accent-50'
															: ''}"
													>
														{#if e.status === 'done'}<Check
																class="size-4 shrink-0 text-success-600"
																aria-hidden="true"
															/>{:else if e.status === 'started'}<CircleDot
																class="size-4 shrink-0 text-accent-600"
																aria-hidden="true"
															/>{:else}<CircleDashed
																class="size-4 shrink-0 text-muted"
																aria-hidden="true"
															/>{/if}
														<span class="sr-only">{STATUS[e.status]}:</span>
														<span
															class="min-w-0 flex-1 truncate {e.status === 'done' && !current
																? 'text-muted'
																: ''}"
														>
															{e.title}
														</span>
														<span class="shrink-0 text-xs text-muted tabular-nums">
															{e.minutes} min
														</span>
													</a>
												{/if}
											</li>
										{/each}
									</ol>
								</section>
							{/each}
						</div>
					</Popover.Content>
				</Popover.Portal>
			</Popover.Root>
		</nav>
		<div class="flex">
			<a
				href={data.nav.prev ? `/app/learn/${data.nav.prev}` : undefined}
				class="rounded-md p-1.5 text-fg-2 hover:bg-subtle aria-disabled:pointer-events-none aria-disabled:opacity-40"
				aria-disabled={!data.nav.prev}
				aria-label="Previous exercise"
			>
				<ChevronLeft class="size-4" />
			</a>
			<a
				href={nextOpen ? `/app/learn/${data.nav.next}` : undefined}
				class="rounded-md p-1.5 text-fg-2 hover:bg-subtle aria-disabled:pointer-events-none aria-disabled:opacity-40"
				aria-disabled={!nextOpen}
				aria-label="Next exercise"
			>
				<ChevronRight class="size-4" />
			</a>
		</div>
		<div class="ml-auto flex items-center gap-2 text-sm">
			<!-- Hidden on phones: the bar needs the room for "10 of 63". -->
			<button
				class="btn-ghost btn-sm max-sm:hidden"
				onclick={() => palette?.open()}
				aria-label="Search courses and exercises"
				aria-keyshortcuts="Meta+K /"
				title="Search (/)"
			>
				<Search class="size-4" aria-hidden="true" />
			</button>
			<!-- Only the workshop's own course: the console lists those exercises alone. -->
			{#if ws && ws.courseId === data.course.id}
				<button class="btn-ghost btn-sm" onclick={() => askDlg?.showModal()}>
					<Hand class="size-4" aria-hidden="true" />
					<span class="max-sm:sr-only">{ws.open.length ? 'Trainer notified' : 'Ask trainer'}</span>
				</button>
			{/if}
			<Support />
			<!-- One control for the lab: its state and time here, the session and the plan's hours inside. -->
			<span class="sr-only" role="status">{pill.text}</span>
			<div class="flex items-center">
				<Popover.Root bind:open={sessionOpen}>
					<Popover.Trigger
						class="inline-flex h-7 items-center gap-2 border border-line bg-canvas px-2.5 font-mono text-xs whitespace-nowrap text-fg-2 tabular-nums hover:bg-subtle data-[state=open]:bg-subtle {env.state ===
						'ready'
							? 'rounded-l-full'
							: 'rounded-full'}"
						aria-label="Lab: {pill.text}{pill.detail
							? `, ${pill.detail}`
							: ''}. Show session and lab hours"
					>
						<!-- Under 380 px the dot says it: the text would push Stop off the screen. -->
						<span class="size-2 rounded-full {pill.dot}" aria-hidden="true"></span>
						<span class="max-[380px]:hidden" aria-hidden="true">{pill.text}</span>
						{#if pill.detail}<span class="max-sm:hidden" aria-hidden="true">
								·&nbsp;{pill.detail}
							</span>{/if}
						{#if hoursLow}<span
								class="inline-flex items-center gap-1 text-warning-700 max-sm:hidden"
								aria-hidden="true"
							>
								·&nbsp;<Clock class="size-3" />{fmtMin(env.minutesLeft)}
							</span>{/if}
						<ChevronDown class="size-3 text-muted max-sm:hidden" aria-hidden="true" />
					</Popover.Trigger>
					<Popover.Portal>
						<Popover.Content
							sideOffset={6}
							align="end"
							collisionPadding={8}
							aria-labelledby="session-title"
							class="z-50 w-80 max-w-[calc(100vw-1rem)] animate-fade-up rounded-xl border border-line bg-surface p-4 text-sm shadow-md"
						>
							<h2 id="session-title" class="flex items-center gap-2 font-semibold">
								<span class="size-2 rounded-full {pill.dot}" aria-hidden="true"></span>
								{ready ? 'Lab running' : pill.text}
							</h2>
							{#if ready}
								<div class="mt-4">
									<div class="flex items-baseline justify-between gap-3">
										<span class="text-muted">This session</span>
										<span class="font-mono text-xs tabular-nums">{fmtMin(sessionLeft)} left</span>
									</div>
									<div class="mt-1.5 h-1.5 rounded-full bg-subtle" aria-hidden="true">
										<div
											class="h-full rounded-full bg-success-600"
											style="width: {Math.min(100, (sessionLeft / sessionTotal) * 100)}%"
										></div>
									</div>
									<p class="mt-1.5 text-xs text-muted">
										Stops at {stopsAt}{env.status?.env?.idleMinutes
											? `, or after ${env.status.env.idleMinutes} min without activity`
											: ''}.
									</p>
								</div>
							{/if}
							{#if env.status}
								<div class="mt-4">
									<div class="flex items-baseline justify-between gap-3">
										<span class="text-muted">
											Lab hours{env.status.plan.once ? '' : ' this month'}
										</span>
										<span
											class="font-mono text-xs tabular-nums {hoursLow ? 'text-warning-700' : ''}"
										>
											{hoursLeft}
										</span>
									</div>
									<div class="mt-1.5 h-1.5 rounded-full bg-subtle" aria-hidden="true">
										<div
											class="h-full rounded-full {hoursLow ? 'bg-warning-500' : 'bg-accent-600'}"
											style="width: {env.status.plan.minutesTotal
												? Math.min(100, (env.minutesLeft / env.status.plan.minutesTotal) * 100)
												: 0}%"
										></div>
									</div>
									<p class="mt-1.5 text-xs text-muted">
										Lab hours count only while a lab runs, not while it is stopped.
									</p>
								</div>
							{/if}
							{#if env.state === 'ready' || hourPack.plans.includes(env.status?.plan.id ?? '')}
								<div class="mt-4 flex items-center gap-3">
									{#if env.state === 'ready'}
										<button
											class="btn-secondary btn-sm"
											onclick={() => {
												sessionOpen = false;
												stopLab();
											}}
											disabled={env.busy}
										>
											<Square class="size-3.5" />
											{unsaved ? 'Stop lab' : 'Stop and save'}
										</button>
									{/if}
									{#if hourPack.plans.includes(env.status?.plan.id ?? '')}
										<a
											class="ml-auto text-sm underline underline-offset-4 hover:text-fg"
											href="/app/settings/billing#hours-h"
										>
											Add hours
										</a>
									{/if}
								</div>
							{/if}
						</Popover.Content>
					</Popover.Portal>
				</Popover.Root>
				{#if env.state === 'ready'}
					<button
						class="inline-flex h-7 items-center gap-1.5 rounded-r-full border border-l-0 border-line bg-canvas px-2.5 text-xs font-medium text-fg-2 hover:bg-subtle hover:text-fg disabled:opacity-50"
						onclick={stopLab}
						disabled={env.busy}
						title={unsaved ? 'Stop the lab' : 'Stop the lab and save your work'}
					>
						<Square class="size-3" aria-hidden="true" /> <span class="max-sm:sr-only">Stop</span>
					</button>
				{/if}
			</div>
		</div>
	</header>
	<div
		class="h-0.5 shrink-0 bg-line"
		role="progressbar"
		aria-label="Course progress"
		aria-valuenow={data.nav.index}
		aria-valuemin={1}
		aria-valuemax={data.nav.total}
	>
		<div
			class="h-full bg-accent-500 shadow-[0_0_8px_rgb(59_111_240/0.6)]"
			style="width: {(data.nav.index / data.nav.total) * 100}%"
		></div>
	</div>
	{#if ws?.broadcast}
		<p
			class="flex shrink-0 items-start gap-2 border-b border-accent-200 bg-accent-50 px-4 py-2 text-sm text-accent-700"
			role="status"
		>
			<Megaphone class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span class="min-w-0 break-words">
				<span class="font-medium">Trainer:</span>
				{ws.broadcast}
			</span>
		</p>
	{/if}

	{#if warning}
		<div
			class="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-warning-200 bg-warning-50 px-4 py-2 text-sm text-warning-700"
		>
			<Clock class="size-4 shrink-0" aria-hidden="true" />
			{#if warning === 'idle'}
				<span class="min-w-0 flex-1">
					No activity for a while. Your lab stops in {idleMin} min to save your hours.
				</span>
				<button class="btn-secondary btn-sm" onclick={() => env.keep()} disabled={env.busy}>
					Keep running
				</button>
			{:else}
				<span class="min-w-0 flex-1">
					This session ends in {sessionLeft} min.{unsaved
						? ''
						: ' Your work is saved when it stops.'}
					{env.minutesLeft - sessionLeft < 5
						? 'Your lab hours run out with it.'
						: 'Start the lab again to keep going.'}
				</span>
			{/if}
		</div>
	{/if}
	{#if unsaved && env.state === 'ready'}
		<p
			class="flex shrink-0 items-start gap-2 border-b border-warning-200 bg-warning-50 px-4 py-2 text-sm text-warning-700"
			role="status"
		>
			<TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span class="min-w-0">
				We could not restore your saved lab, so this one started empty. Work in this lab is not
				saved.
			</span>
		</p>
	{/if}
	{#if env.state === 'ready' && env.status?.env?.responding === false}
		<p
			class="flex shrink-0 items-start gap-2 border-b border-warning-200 bg-warning-50 px-4 py-2 text-sm text-warning-700"
			role="status"
		>
			<TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span class="min-w-0">
				Your lab VM does not answer. After a reboot it comes back on its own. If it was shut down,
				the lab ends within 3 minutes and you can start a new one.
			</span>
		</p>
	{/if}
	{#if env.error && env.state === 'ready'}
		<p
			class="flex shrink-0 items-start gap-2 border-b border-danger-200 bg-danger-50 px-4 py-2 text-sm text-danger-700"
			role="alert"
		>
			<TriangleAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
			<span class="min-w-0">{env.error}</span>
		</p>
	{/if}

	<div
		class="flex shrink-0 border-b border-line bg-surface p-1 lg:hidden"
		role="group"
		aria-label="View"
	>
		{#each [['task', 'Task'], ['terminal', 'Terminal'], ['files', 'Files']] as [id, label] (id)}
			<button
				aria-pressed={tab === id}
				class="flex min-w-0 items-center justify-center gap-1.5 rounded-md py-1.5 text-sm font-medium {id ===
				'terminal'
					? 'flex-2'
					: 'flex-1'} {tab === id ? 'bg-subtle text-fg' : 'text-muted'}"
				onclick={() => (tab = id as typeof tab)}
			>
				{label}
				<!-- The lab's screens sit behind this tab: its label carries the pill's dot, and
				     the text whenever the lab is not simply running. -->
				{#if id === 'terminal'}
					<span class="ml-1 size-2 shrink-0 rounded-full {pill.dot}" aria-hidden="true"></span>
					{#if !pill.quiet}<span class="truncate font-mono text-xs font-normal">
							{pill.text}
						</span>{/if}
				{/if}
			</button>
		{/each}
	</div>

	<div
		class="relative flex min-h-0 flex-1 {taskSide === 'right' ? 'lg:flex-row-reverse' : ''}"
		bind:clientWidth={rowW}
		style="--task-w: {taskW}px"
	>
		{#if dragging === 'task'}
			<div class="absolute inset-0 z-30 hidden grid-cols-2 gap-2 bg-fg/10 p-2 lg:grid">
				{#each ['left', 'right'] as const as side (side)}
					<div
						role="region"
						aria-label="Put the task on the {side}"
						class="drop-zone"
						{...dropOn(() => setLayout(dock, side))}
					>
						Task on the {side}
					</div>
				{/each}
			</div>
		{/if}
		<section
			id="task"
			class="relative min-h-0 flex-col border-line bg-surface lg:flex lg:w-(--task-w) lg:shrink-0 {tab ===
			'task'
				? 'flex w-full'
				: 'hidden'}"
			aria-label="Task"
		>
			<span
				draggable="true"
				role="presentation"
				title="Drag to move the task"
				class="absolute top-2 right-2 z-10 hidden cursor-grab rounded-sm p-1 text-faint hover:bg-subtle hover:text-fg lg:block"
				ondragstart={grip('task')}
				ondragend={() => (dragging = null)}
			>
				<GripVertical class="size-4" aria-hidden="true" />
			</span>
			<div bind:this={taskPane} class="min-h-0 flex-1 overflow-y-auto px-6 py-6">
				<p class="eyebrow">Exercise {data.nav.index} of {data.nav.total}</p>
				<h1 class="mt-2 text-2xl font-semibold text-balance">{ex.title}</h1>
				<p class="mt-1 flex flex-wrap gap-x-2 text-sm text-muted">
					<span class="capitalize {diff[ex.difficulty] ?? ''}">{ex.difficulty}</span><span
						aria-hidden="true"
					>
						·
					</span>
					<span>{ex.minutes} min</span><span aria-hidden="true">·</span><span>{ex.xp} XP</span>
					{#if data.concepts}
						<span aria-hidden="true">·</span>
						<!-- A new tab, so the terminal, unsaved files and check results stay. With an opener,
						     the cards can close that tab again. -->
						<a
							href="/app/concepts/{data.concepts}?from={ex.id}"
							target="_blank"
							rel="opener"
							class="inline-flex items-center gap-1 underline underline-offset-4 hover:text-fg"
						>
							<BookOpen class="size-3.5" aria-hidden="true" />
							Concepts<span class="sr-only"> of {data.module} (opens in a new tab)</span>
						</a>
					{/if}
					{#if completed && !award}<span
							class="ml-auto inline-flex items-center gap-1 text-success-600"
						>
							<Check class="size-3.5" /> Done
						</span>{/if}
				</p>
				{#if completed && !award && data.stats}<p class="mt-1 text-xs text-muted">
						Your run: {statsLine(data.stats)}
					</p>{/if}
				{#if data.firstLab && !completed}
					<p class="mt-4 rounded-lg bg-accent-50 px-4 py-3 text-sm text-accent-700">
						This is your own cluster. Type commands in the terminal, then press Check. Press Stop
						when you leave: the lab keeps using your hours after you close the tab.
					</p>
				{/if}
				<!-- Trusted repo content, rendered on the server. -->
				<article class="prose prose-sm mt-5 max-w-none prose-kubelab" use:linkPaths>
					<!-- eslint-disable-next-line svelte/no-at-html-tags -->
					{@html ex.html}
				</article>

				<div class="mt-8 flex items-baseline justify-between">
					<h2 class="eyebrow">Checks</h2>
					<span class="font-mono text-xs text-muted tabular-nums">
						{passing} of {ex.checks.length}
					</span>
				</div>
				<ul bind:this={checksEl} class="mt-2 scroll-mb-4 space-y-2">
					{#each ex.checks as c, i (c.id)}
						{@const r = results?.find((x) => x.id === c.id)}
						<!-- After a run the rows tick one by one: each starts gray and turns at --delay. -->
						<li
							class="flex gap-3 rounded-md border px-3.5 py-3 text-sm {r && !r.passed
								? 'animate-shake border-danger-200 bg-danger-50 [animation-delay:var(--delay)]'
								: r?.passed
									? 'animate-pass border-success-200 [animation-delay:var(--delay)]'
									: 'border-line'} {checking ? 'text-muted' : ''}"
							style="--delay: {i * STAGGER}ms"
						>
							{#if checking}<Loader class="mt-0.5 size-4 shrink-0 animate-spin text-faint" /><span
									class="sr-only"
								>
									Running:
								</span>
							{:else if r}<span
									class="relative mt-0.5 flex size-4 shrink-0 {r.passed ? 'burst' : ''}"
								>
									<Circle class="absolute size-4 text-faint" aria-hidden="true" />
									{#if r.passed}<CircleCheck
											class="relative size-4 animate-pop text-success-600 [animation-delay:var(--delay)]"
										/>{:else}<CircleX
											class="relative size-4 animate-pop text-danger-600 [animation-delay:var(--delay)]"
										/>{/if}
								</span><span class="sr-only">{r.passed ? 'Passed:' : 'Failed:'}</span>
							{:else if completed}<CircleCheck
									class="mt-0.5 size-4 shrink-0 text-success-600"
								/><span class="sr-only">Passed:</span>
							{:else}<Circle class="mt-0.5 size-4 shrink-0 text-faint" /><span class="sr-only">
									Not run:
								</span>{/if}
							<div class="min-w-0">
								<p>{c.title}</p>
								{#if r && !r.passed && r.output}<pre
										class="mt-1.5 animate-fade-up overflow-x-auto font-mono text-xs whitespace-pre-wrap text-danger-700 [animation-delay:calc(var(--delay)+200ms)]">{r.output}</pre>{/if}
							</div>
						</li>
					{/each}
				</ul>
				{#if checkError}<p class="mt-3 text-sm text-danger-600" role="alert">{checkError}</p>{/if}

				{#if award}
					<!-- The reward: XP fills the level bar from where it was. -->
					<div
						class="mt-4 animate-fade-up rounded-lg border border-line p-4 text-sm [animation-delay:var(--settle)]"
						style="--settle: {settle}ms"
					>
						{#if award.stats}<p class="mb-3 border-b border-line pb-3 text-fg-2">
								{statsLine(award.stats)}
							</p>{/if}
						<div class="flex items-baseline gap-2">
							<p class="font-semibold">Level {lvl}</p>
							{#if lvlBar.up}<span
									class="badge animate-pop [animation-delay:calc(var(--settle)+700ms)]"
								>
									Level up
								</span>{/if}
							<p class="ml-auto font-mono text-xs text-muted tabular-nums">
								{award.totalXp} / {nextLevelXp} XP
							</p>
						</div>
						<div class="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle">
							<div
								class="h-full animate-grow rounded-full bg-accent-500 [animation-delay:var(--settle)]"
								style="--from: {lvlBar.from}%; width: {lvlBar.to}%"
							></div>
						</div>
						<p class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-fg-2">
							<span class="inline-flex items-center gap-1">
								<Flame class="size-4 text-warning-500" aria-hidden="true" />
								{award.streak}
								{award.streak === 1 ? 'day' : 'days'} streak
							</span>
							{#each award.badges as b (b)}<span class="badge">
									<Medal class="size-3 text-warning-500" aria-hidden="true" />{badgeLabel(b)}
								</span>{/each}
						</p>
						{#if award.certificate}<p class="mt-3">
								You finished the course. <a
									class="font-medium text-accent-600 underline"
									href="/c/{award.certificate}"
								>
									View your certificate
								</a>
							</p>{/if}
						{#if !data.nav.next && data.nextCourse}<p class="mt-3 flex items-center gap-2">
								<CourseMark icon={data.nextCourse.icon} color={data.nextCourse.color} size="sm" />
								<span>
									Next in your path:
									<a
										class="font-medium text-accent-600 underline"
										href="/app/courses/{data.nextCourse.id}"
									>
										{data.nextCourse.title}
									</a>
								</span>
							</p>{/if}
					</div>
				{/if}

				{#if completed && why}
					<!-- The explanation from the solution, free once the checks pass. -->
					<section
						aria-labelledby="why-h"
						class="mt-4 rounded-lg border border-line p-4 {award
							? 'animate-fade-up [animation-delay:var(--settle)]'
							: ''}"
						style="--settle: {settle}ms"
					>
						<h2 id="why-h" class="eyebrow">Why it worked</h2>
						<!-- eslint-disable-next-line svelte/no-at-html-tags -->
						<div class="prose prose-sm mt-2 max-w-none prose-kubelab">{@html why}</div>
					</section>
				{/if}

				{#if ex.hintCount}
					<div class="mt-8 flex items-baseline justify-between">
						<h2 class="eyebrow">Hints</h2>
						<span class="font-mono text-xs text-muted tabular-nums">
							{hints.length} of {ex.hintCount}
						</span>
					</div>
					<div bind:this={hintsEl}>
						{#each hints as h, i (i)}
							<div
								tabindex="-1"
								class="mt-2 flex scroll-mb-4 gap-3 rounded-lg border border-warning-200 bg-warning-50 px-4 py-3 text-sm focus:outline-none {i ===
								newHint
									? 'animate-reveal'
									: ''}"
							>
								<Lightbulb class="mt-0.5 size-4 shrink-0 text-warning-700" aria-hidden="true" />
								<div class="min-w-0">
									<p class="mb-1 font-medium text-warning-700">Hint {i + 1}</p>
									<!-- eslint-disable-next-line svelte/no-at-html-tags -->
									<div class="prose prose-sm max-w-none prose-kubelab">{@html h}</div>
								</div>
							</div>
						{/each}
					</div>
					{#if hints.length < ex.hintCount && !solution}
						<button
							class="mt-2 btn-secondary w-full justify-start"
							onclick={hint}
							disabled={hintBusy}
							title="Each hint costs 20% of this exercise's XP, down to 30% of it"
						>
							{#if hintBusy}<Loader class="size-4 animate-spin" />{:else}<Lightbulb
									class="size-4"
								/>{/if}
							{hints.length ? `Show hint ${hints.length + 1}` : 'Stuck? Show a hint'}
							{#if !completed && hintCost}<span class="ml-auto text-xs font-normal text-muted">
									−{hintCost} XP
								</span>{/if}
						</button>
					{/if}
					{#if hintError}<p class="mt-2 text-sm text-danger-600" role="alert">{hintError}</p>{/if}
				{/if}

				<div class="mt-8 flex items-baseline justify-between">
					<h2 class="eyebrow">Solution</h2>
					{#if !solution && !askSolution}<button
							bind:this={solutionToggle}
							class="btn-ghost btn-sm"
							onclick={showSolution}
						>
							<Eye class="size-4" /> Show solution
						</button>{/if}
				</div>
				{#if askSolution && !solution}
					<div class="mt-2 animate-fade-up rounded-lg border border-line p-4 text-sm">
						<p>
							The solution sets this exercise to <strong>0 XP</strong> instead of {xpNow} XP.
						</p>
						<div class="mt-3 flex flex-wrap gap-2">
							<button
								bind:this={solutionBtn}
								class="btn-secondary btn-sm"
								onclick={showSolution}
								disabled={solutionBusy}
							>
								{#if solutionBusy}<Loader class="size-4 animate-spin" />{:else}<Eye
										class="size-4"
									/>{/if}
								Show solution
							</button>
							{#if hints.length < ex.hintCount}<button class="btn-ghost btn-sm" onclick={hint}>
									<Lightbulb class="size-4" /> Try hint {hints.length + 1} first
								</button>{:else}<button
									class="btn-ghost btn-sm"
									onclick={async () => {
										askSolution = false;
										await tick();
										solutionToggle?.focus();
									}}
								>
									Keep trying
								</button>{/if}
						</div>
					</div>
				{/if}
				{#if solutionError}<p class="mt-2 text-sm text-danger-600" role="alert">
						{solutionError}
					</p>{/if}
				{#if solution}
					<div
						bind:this={solutionEl}
						tabindex="-1"
						class="prose prose-sm mt-2 max-w-none prose-kubelab focus:outline-none {solutionFresh
							? 'animate-reveal'
							: ''}"
					>
						<!-- eslint-disable-next-line svelte/no-at-html-tags -->
						{@html solution}
					</div>
				{/if}
			</div>

			<!-- The action bar carries the verdict, as in Duolingo or Brilliant: green with the next
			     step, red with a hint and Check again. It turns once the rows have ticked. -->
			<footer
				class="relative flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-2 border-t px-6 py-3 transition-colors [transition-delay:var(--settle)] duration-(--duration-slow) {verdict ===
				'pass'
					? 'border-success-200 bg-success-50'
					: verdict === 'fail'
						? 'border-danger-200 bg-danger-50'
						: 'border-line bg-surface'}"
				style="--settle: {settle}ms"
			>
				{#if checking}<div
						class="absolute inset-x-0 -top-px h-0.5 overflow-hidden"
						aria-hidden="true"
					>
						<div class="h-full w-1/3 animate-indeterminate rounded-full bg-accent-500"></div>
					</div>{/if}
				{#if verdict === 'pass'}
					<span class="burst relative flex [--delay:var(--settle)]">
						<CircleCheck
							class="size-6 animate-pop text-success-600 [animation-delay:var(--settle)]"
							aria-hidden="true"
						/>
					</span>
					<p
						class="text-success-700 animate-fade-up text-sm leading-tight [animation-delay:var(--settle)]"
					>
						<span class="block font-semibold">All checks pass</span>
						{#if award?.xp}<span class="tabular-nums">
								+<span
									class="xp-count [animation-delay:var(--settle)]"
									style="--xp: {award.xp}"
									aria-hidden="true"
								></span><span class="sr-only">{award.xp}</span> XP
							</span>{/if}
					</p>
					{#if data.nextLocked}
						<!-- Plausible tagged events, as on the plan cards: the classes carry plan and place. -->
						<a
							bind:this={nextBtn}
							class="plausible-event-name=Choose+plan plausible-event-plan=pro plausible-event-position=exercise-wall ml-auto btn-primary"
							href="/app/checkout?plan=pro"
						>
							Get {plans.pro.name}
						</a>
						<p class="basis-full animate-fade-up text-sm text-fg-2 [animation-delay:var(--settle)]">
							This was the free exercise of this course. The rest needs {plans.pro.name} or an
							<a
								class="plausible-event-name=Choose+plan plausible-event-plan=pass plausible-event-position=exercise-wall font-medium text-fg underline"
								href="/app/checkout?plan=pass"
							>
								{plans.pass.name}
							</a>.
						</p>
					{:else if data.nav.next}<a
							bind:this={nextBtn}
							class="ml-auto btn-primary"
							href="/app/learn/{data.nav.next}"
						>
							Next exercise <ArrowRight class="size-4" />
						</a>{:else if data.nextCourse}<a
							bind:this={nextBtn}
							class="ml-auto btn-primary"
							href="/app/courses/{data.nextCourse.id}"
						>
							Next course <ArrowRight class="size-4" />
						</a>{:else}<a
							bind:this={nextBtn}
							class="ml-auto btn-primary"
							href="/app/courses/{data.course.id}"
						>
							Back to course <ArrowRight class="size-4" />
						</a>{/if}
				{:else if verdict === 'fail'}
					<CircleX
						class="size-6 shrink-0 animate-pop text-danger-600 [animation-delay:var(--settle)]"
						aria-hidden="true"
					/>
					<p
						class="animate-fade-up text-sm leading-tight text-danger-700 [animation-delay:var(--settle)]"
					>
						<span class="block font-semibold">Not yet</span>
						{ex.checks.length - passing}
						{ex.checks.length - passing === 1 ? 'check' : 'checks'} left
					</p>
					<div class="ml-auto flex gap-2">
						{#if hints.length < ex.hintCount && !solution}<button
								class="btn-secondary"
								onclick={hint}
								disabled={hintBusy}
							>
								{#if hintBusy}<Loader class="size-4 animate-spin" />{:else}<Lightbulb
										class="size-4"
									/>{/if}
								Hint
							</button>{/if}
						<button
							bind:this={checkBtn}
							class="btn-primary"
							onclick={() => check(false)}
							disabled={!ready}
							aria-disabled={checking}
							title={isMac ? '⌘ Enter' : 'Ctrl Enter'}
						>
							Check again
						</button>
					</div>
				{:else}
					<button
						bind:this={checkBtn}
						class="btn-primary"
						onclick={() => check(false)}
						disabled={!ready}
						aria-disabled={checking}
						title={ready ? '' : 'Available when your lab is running'}
					>
						{#if checking}<Loader class="size-4 animate-spin" /> Checking{:else}Check{/if}
						<kbd class="hidden kbd sm:inline">{isMac ? '⌘ Enter' : 'Ctrl Enter'}</kbd>
					</button>
					<div class="ml-auto flex gap-1">
						{#if data.nav.prev}<a class="btn-ghost btn-sm" href="/app/learn/{data.nav.prev}">
								<ArrowLeft class="size-4" /> Prev
							</a>{/if}
						{#if nextOpen}<a class="btn-ghost btn-sm" href="/app/learn/{data.nav.next}">
								Next <ArrowRight class="size-4" />
							</a>{/if}
					</div>
				{/if}
			</footer>
		</section>

		<Splitter
			invert={taskSide === 'right'}
			bind:size={taskW}
			min={280}
			max={() => Math.max(280, rowW - 480)}
			key="kubelab:task-w"
			label="Resize task and lab"
			class="hidden lg:block"
		/>
		<div
			class="relative min-h-0 min-w-0 flex-1 flex-col lg:flex {labDir[dock]} {tab === 'terminal' ||
			tab === 'files'
				? 'flex'
				: 'hidden'}"
			bind:clientHeight={labH}
			bind:clientWidth={labW}
			style="--editor-h: {editorH}px; --editor-w: {editorW}px"
		>
			{#if dragging === 'editor'}
				<div class="absolute inset-0 z-30 hidden bg-fg/10 lg:block">
					{#each [['top', 'inset-x-2 top-2 h-1/3'], ['bottom', 'inset-x-2 bottom-2 h-1/3'], ['left', 'inset-y-2 left-2 w-1/3'], ['right', 'inset-y-2 right-2 w-1/3']] as const as [d, pos] (d)}
						<div
							role="region"
							aria-label="Put the editor {d === 'top'
								? 'above'
								: d === 'bottom'
									? 'below'
									: `on the ${d} of`} the terminal"
							class="absolute drop-zone {pos}"
							{...dropOn(() => setLayout(d, taskSide))}
						>
							Editor {d === 'top' ? 'above' : d === 'bottom' ? 'below' : `on the ${d}`}
						</div>
					{/each}
				</div>
			{/if}
			<section
				id="files"
				class="min-h-0 min-w-0 flex-col lg:flex-none {editorRow
					? 'lg:w-(--editor-w)'
					: 'lg:h-(--editor-h)'} {tab === 'files' ? 'flex flex-1' : 'hidden'} {filesOpen
					? 'lg:flex'
					: 'lg:hidden'}"
				aria-label="Files"
			>
				<FilePane bind:this={files} ready={filesReady}>
					{#snippet lead()}
						<span
							draggable="true"
							role="presentation"
							title="Drag to move the editor"
							class="hidden shrink-0 cursor-grab items-center px-1 text-faint hover:text-fg lg:flex"
							ondragstart={grip('editor')}
							ondragend={() => (dragging = null)}
						>
							<GripVertical class="size-4" aria-hidden="true" />
						</span>
					{/snippet}
				</FilePane>
			</section>
			{#if filesOpen}
				{#if editorRow}
					<Splitter
						invert={dock === 'right'}
						bind:size={editorW}
						min={240}
						max={() => Math.max(240, labW - 240)}
						key="kubelab:editor-w"
						label="Resize editor and terminal"
						class="hidden lg:block"
					/>
				{:else}
					<Splitter
						vertical
						invert={dock === 'bottom'}
						bind:size={editorH}
						min={120}
						max={() => Math.max(120, labH - 120)}
						key="kubelab:editor-h"
						label="Resize editor and terminal"
						class="hidden lg:block"
					/>
				{/if}
			{/if}
			<section
				id="terminal"
				class="on-dark relative min-h-0 min-w-0 flex-1 flex-col bg-term-bg ring-1 ring-transparent transition-shadow duration-(--duration-base) ring-inset focus-within:shadow-[inset_0_0_48px_-12px_rgb(122_162_255/0.25)] focus-within:ring-term-accent/40 lg:flex {tab ===
				'terminal'
					? 'flex'
					: 'hidden'}"
				aria-label="Your lab"
			>
				<div
					class="flex h-10 shrink-0 items-center gap-1 overflow-x-auto border-b border-term-line bg-term-chrome px-2 text-sm whitespace-nowrap [&>*]:shrink-0"
				>
					<span class="rounded-md bg-term-bg px-3 py-1 font-mono text-xs text-term-fg">
						<span class="text-term-accent">~</span> bash
					</span>
					<button
						class="ml-auto hidden items-center gap-1.5 rounded-md px-2.5 py-1 text-term-muted hover:bg-white/5 hover:text-term-fg lg:inline-flex"
						aria-pressed={filesOpen}
						aria-controls="files"
						onclick={() => (filesOpen = !filesOpen)}
					>
						<FileCode class="size-3.5" />
						{filesOpen ? 'Hide editor' : 'Editor'}
					</button>
					<Popover.Root bind:open={layoutOpen}>
						<Popover.Trigger
							class="hidden items-center gap-1.5 rounded-md px-2.5 py-1 text-term-muted hover:bg-white/5 hover:text-term-fg lg:inline-flex"
						>
							<LayoutPanelTop class="size-3.5" aria-hidden="true" /> Layout
						</Popover.Trigger>
						<Popover.Portal>
							<Popover.Content
								sideOffset={6}
								align="end"
								class="z-50 w-64 animate-fade-up rounded-xl border border-line bg-surface p-3 text-sm shadow-md"
							>
								<fieldset>
									<legend class="eyebrow">Editor</legend>
									{#each [['top', 'Above the terminal'], ['bottom', 'Below the terminal'], ['left', 'Left of the terminal'], ['right', 'Right of the terminal']] as const as [d, l] (d)}
										<label class="flex items-center gap-2 py-1">
											<input
												type="radio"
												name="dock"
												checked={dock === d}
												onchange={() => {
													setLayout(d, taskSide);
													filesOpen = true;
												}}
											/>
											{l}
										</label>
									{/each}
								</fieldset>
								<fieldset class="mt-3">
									<legend class="eyebrow">Task</legend>
									{#each ['left', 'right'] as const as side (side)}
										<label class="flex items-center gap-2 py-1">
											<input
												type="radio"
												name="task-side"
												checked={taskSide === side}
												onchange={() => setLayout(dock, side)}
											/>
											On the {side}
										</label>
									{/each}
								</fieldset>
								<p class="mt-3 text-xs text-muted">Or drag the grips on the editor and the task.</p>
							</Popover.Content>
						</Popover.Portal>
					</Popover.Root>
					{#if ready}
						<button
							class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-term-muted hover:bg-white/5 hover:text-term-fg"
							onclick={() => prepare(true, true)}
						>
							<RotateCcw class="size-3.5" /> Reset exercise
						</button>
					{/if}
				</div>

				<div class="relative min-h-0 flex-1">
					{#if env.state === 'ready' && (prepared || preparing || prepError)}
						<Terminal connect={env.terminal} onstate={(s) => (termState = s)} {tabMoves} />
						{#if preparing || prepError}
							<div
								class="absolute inset-x-0 top-0 flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-term-line bg-term-chrome/95 px-4 py-2.5 text-sm text-term-muted"
								role="status"
							>
								{#if preparing}<Loader class="size-4 animate-spin text-term-accent" />
									<span class="font-mono">Running exercise setup</span>
								{:else}
									<span class="flex min-w-0 flex-1 basis-80 items-start gap-2">
										{#if moved}<TriangleAlert
												class="mt-0.5 size-4 shrink-0 text-term-fg"
												aria-hidden="true"
											/>{:else}<CircleX class="mt-0.5 size-4 shrink-0 text-term-danger" />{/if}
										{prepError}
									</span>
									{#if held}<a class="ml-2 text-term-fg underline" href="/app/learn/{held.id}">
											Back to that exercise
										</a>{/if}
									<button class="ml-2 text-term-fg underline" onclick={() => prepare(true)}>
										{held ? 'Set up this exercise' : moved ? 'Set up again' : 'Try again'}
									</button>{/if}
							</div>
						{:else if termState === 'failing'}
							<div
								class="absolute inset-x-0 top-0 flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-term-line bg-term-chrome/95 px-4 py-2.5 text-sm text-term-muted"
								role="status"
							>
								Your lab does not answer. We keep trying; if it stays like this, stop it and start
								again.
								<button class="text-term-fg underline" onclick={stopLab} disabled={env.busy}>
									Stop lab
								</button>
							</div>
						{:else if termState === 'closed'}
							<div
								class="absolute inset-x-0 top-0 border-b border-term-line bg-term-chrome/95 px-4 py-2.5 text-sm text-term-muted"
								role="status"
							>
								Terminal disconnected. Reconnecting. Your lab keeps running.
							</div>
						{/if}
					{:else}
						<div class="flex h-full items-center justify-center p-8 text-term-muted">
							<div class="w-full max-w-md">
								{#if !data.verified}
									<p class="text-lg font-semibold text-term-fg">Confirm your email first</p>
									<p class="mt-2 text-sm">We sent you a link. Your lab starts right after.</p>
								{:else if starting}
									<Flask
										loading
										liquid
										level={0.25 + steps.filter((s) => s.done).length * 0.22}
										class="mb-4 size-14 text-term-fg"
									/>
									<p class="text-lg font-semibold text-term-fg">
										Booting your lab <span class="font-normal text-term-muted tabular-nums">
											{elapsed} s
										</span>
									</p>
									<ol class="mt-5 space-y-2.5 font-mono text-sm">
										{#each steps as s, i (i)}
											{@const current = !s.done && (i === 0 || steps[i - 1].done)}
											<li class="flex items-center gap-3 {s.done || current ? 'text-term-fg' : ''}">
												{#if s.done}<Check
														class="size-4 text-term-success"
													/>{:else if current}<Loader
														class="size-4 animate-spin text-term-accent"
													/>{:else}<Circle class="size-4" />{/if}
												{s.label}
											</li>
										{/each}
									</ol>
									{#if env.status?.env?.queue}<p class="mt-5 text-sm">
											Every lab VM is busy. Keep this tab open: the lab starts as soon as one is
											free. We wait up to 10 minutes.
										</p>{:else if env.state === 'provisioning' && elapsed > 120}<p
											class="mt-5 text-sm"
										>
											This takes longer than usual. Wait a little more, or cancel and start again.
										</p>{/if}
									<div class="mt-5">
										<NotifyToggle
											label="Notify me when my lab is ready"
											on="Notifications are on. You can switch tabs: we notify you when your lab is ready."
											class="text-sm underline underline-offset-4 hover:text-term-fg"
										/>
									</div>
									{#if env.state !== 'ready'}
										<button
											class="mt-5 text-sm underline underline-offset-4 hover:text-term-fg"
											onclick={stopLab}
											disabled={env.busy}
										>
											Cancel
										</button>
									{/if}
								{:else if env.state === 'stopping'}
									<p class="text-lg font-semibold text-term-fg">
										{unsaved ? 'Stopping your lab' : 'Saving your lab'}
										<span class="font-normal text-term-muted tabular-nums">{stopElapsed} s</span>
									</p>
									<ol class="mt-5 space-y-2.5 font-mono text-sm">
										<li class="flex items-center gap-3 text-term-fg">
											<Check class="size-4 text-term-success" /> Lab time stopped counting
										</li>
										<li class="flex items-center gap-3 text-term-fg">
											<Loader class="size-4 animate-spin text-term-accent" />
											{unsaved
												? 'Shutting down the VM (this lab is not saved)'
												: 'Saving your cluster and files'}
										</li>
										<li class="flex items-center gap-3">
											<Circle class="size-4" /> Ready to start again
										</li>
									</ol>
									<p class="mt-5 text-sm">
										{unsaved ? '' : 'Your next start restores everything you built. '}Start comes
										back on this screen as soon as this is done.
									</p>
								{:else}
									{#if env.status?.lastError === 'no capacity'}
										<p class="text-lg font-semibold text-term-fg">No lab VM was free</p>
										<p class="mt-2 text-sm">
											Every lab VM stayed busy for 10 minutes. Try again in a few minutes.
										</p>
									{:else if env.status?.lastError}
										<p class="text-lg font-semibold text-term-fg">Your lab did not start</p>
										<p class="mt-2 text-sm">
											This is on our side. Try again. If it fails twice, write to us under Help.
										</p>
										<p class="mt-2 font-mono text-xs">{env.status.lastError}</p>
									{:else if env.minutesLeft <= 0}
										<p class="text-lg font-semibold text-term-fg">You used all your lab hours</p>
										<p class="mt-2 text-sm">
											{env.status?.plan.once
												? `Your progress stays. ${plans.pro.name} includes ${plans.pro.hours} hours a month and every course. ${plans.pass.name} is the same for ${plans.pass.passDays} days, paid once. Or add ${hourPack.hours} hours and keep going on the basics.`
												: hourPack.plans.includes(env.status?.plan.id ?? 'free')
													? `Your progress stays. Add ${hourPack.hours} hours, or wait for the 1st.`
													: 'Your progress stays. Hours reset on the 1st.'}
										</p>
									{:else}
										<p class="text-lg font-semibold text-term-fg">
											{stopTitle(env.status?.stopReason)}
										</p>
										<p class="mt-2 text-sm">
											{env.status?.saved === false
												? 'This lab was not saved.'
												: 'Your work is saved.'}
											{hoursLeft}{env.status?.plan.once ? '' : ' this month'}.
										</p>
										<p class="mt-2 text-sm">Lab hours count only while a lab runs.</p>
									{/if}
									{#if env.minutesLeft > 0}
										<button
											bind:this={startBtn}
											class="mt-6 btn-primary"
											onclick={() => startLab()}
											disabled={env.busy}
										>
											<Play class="size-4" />
											{env.status?.lastError ? 'Try again' : 'Start lab'}
										</button>
										{#if data.savedLab || ran}
											<button
												class="mt-3 flex items-center gap-1.5 text-sm underline underline-offset-4 hover:text-term-fg"
												onclick={startFresh}
												disabled={env.busy}
											>
												<RotateCcw class="size-3.5" /> Start fresh
											</button>
										{/if}
									{:else if env.status?.plan.once}
										<!-- Pro first, the pack as the small step. Plausible tagged events, as on the
										     plan cards: the classes carry plan and place. -->
										<div class="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
											<a
												class="plausible-event-name=Choose+plan plausible-event-plan=pro plausible-event-position=hours-wall btn-primary"
												href="/app/checkout?plan=pro"
											>
												Get {plans.pro.name}
											</a>
											<a
												class="plausible-event-name=Choose+plan plausible-event-plan=pass plausible-event-position=hours-wall underline underline-offset-4 hover:text-term-fg"
												href="/app/checkout?plan=pass"
											>
												Buy {plans.pass.name}
											</a>
											<a
												class="underline underline-offset-4 hover:text-term-fg"
												href="/app/settings/billing#hours-h"
											>
												Add {hourPack.hours} hours
											</a>
										</div>
									{:else if hourPack.plans.includes(env.status?.plan.id ?? 'free')}
										<a class="mt-6 btn-primary" href="/app/settings/billing#hours-h">Add hours</a>
									{:else}
										<a class="mt-6 btn-primary" href="/pricing">See plans</a>
									{/if}
								{/if}
								{#if env.lost}<p class="mt-4 text-sm text-term-fg" role="status">
										No connection. This page reconnects on its own.
									</p>{:else if env.error}<p class="mt-4 text-sm text-term-danger" role="alert">
										{env.error}
									</p>{/if}
							</div>
						</div>
					{/if}
				</div>
				<p
					class="hidden h-7 shrink-0 items-center justify-end px-3 text-xs lg:flex {tabMoves
						? 'text-term-accent'
						: 'text-term-muted'}"
				>
					{tabMoves
						? 'Tab moves focus · Ctrl Shift M to turn off'
						: 'Ctrl Shift M lets Tab leave the terminal'}
				</p>
			</section>
		</div>
	</div>
</div>

{#if ws}
	<dialog
		bind:this={askDlg}
		class="m-auto w-full max-w-md rounded-lg bg-surface p-6 shadow-lg backdrop:bg-fg/40"
		aria-labelledby="ask-title"
	>
		<form onsubmit={askTrainer}>
			<h2 id="ask-title" class="text-lg font-semibold">Ask your trainer</h2>
			<p class="mt-1 text-sm text-muted">Your trainer sees it in the workshop console.</p>
			<fieldset class="mt-4">
				<legend class="label">What do you need?</legend>
				{#each askKinds as [k, l] (k)}
					<label class="flex items-center gap-2 py-1 text-sm">
						<input type="radio" name="kind" value={k} bind:group={askKind} />
						{l}{#if ws.open.includes(k)}<span class="text-muted">(sent)</span>{/if}
					</label>
				{/each}
			</fieldset>
			<label class="mt-4 label" for="ask-msg">
				Message{askKind === 'help' ? ' (optional)' : ''}
			</label>
			<textarea
				id="ask-msg"
				class="field"
				rows="3"
				maxlength="280"
				required={askKind !== 'help'}
				bind:value={askMsg}></textarea>
			{#if askError}<p class="mt-2 text-sm text-danger-700" role="alert">{askError}</p>{/if}
			<div class="mt-6 flex justify-end gap-2">
				<button type="button" class="btn-secondary" onclick={() => askDlg?.close()}>Cancel</button>
				<button class="btn-primary" disabled={asking} aria-busy={asking}>
					{#if asking}<Loader class="size-4 animate-spin" aria-hidden="true" />{/if}
					Send
				</button>
			</div>
		</form>
	</dialog>
{/if}
