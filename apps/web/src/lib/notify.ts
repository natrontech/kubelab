// Browser notifications from the open page, opt-in per browser.
// ponytail: no service worker and no Web Push (push services are third parties), so
// nothing arrives once the tab is closed.
const KEY = 'kubelab:notify';

export type NotifyState = 'unsupported' | 'denied' | 'on' | 'off';

export function notifyState(): NotifyState {
	// Android Chrome has the API but throws on new Notification(): it wants a service worker.
	// iOS Safari has it only for apps added to the home screen.
	if (typeof Notification === 'undefined' || /Android/i.test(navigator.userAgent))
		return 'unsupported';
	if (Notification.permission === 'denied') return 'denied';
	let on = false;
	try {
		on = localStorage.getItem(KEY) === 'on';
	} catch {
		// no storage: off
	}
	return Notification.permission === 'granted' && on ? 'on' : 'off';
}

function store(on: boolean) {
	try {
		if (on) localStorage.setItem(KEY, 'on');
		else localStorage.removeItem(KEY);
	} catch {
		// no storage: the choice lasts until the page closes
	}
}

/** Call from a click: browsers drop a permission prompt without a user gesture. */
export async function enableNotify(): Promise<NotifyState> {
	if ((await Notification.requestPermission()) === 'granted') store(true);
	return notifyState();
}

export function disableNotify() {
	store(false);
}

/**
 * Shows a notification while this tab is hidden and the browser opted in. A visible tab
 * shows the same news on the page, so callers always put it there too. Clicking the
 * notification brings the tab to the front. One tag shows one notification at a time.
 */
export function notify(title: string, body: string, tag = 'kubelab') {
	if (document.visibilityState !== 'hidden' || notifyState() !== 'on') return;
	const n = new Notification(title, { body, tag, icon: '/favicon.svg' });
	n.onclick = () => {
		window.focus();
		n.close();
	};
}
