/** One confirm dialog for the whole app, rendered by ConfirmDialog in the root layout. */
type Ask = { title: string; body?: string; ok?: string; danger?: boolean };

export const pending = $state<{ ask: (Ask & { resolve: (yes: boolean) => void }) | null }>({
	ask: null
});

/** Resolves true when the user confirms, false on Cancel or Esc. */
export function ask(a: Ask): Promise<boolean> {
	pending.ask?.resolve(false);
	return new Promise((resolve) => {
		pending.ask = { ...a, resolve };
	});
}
