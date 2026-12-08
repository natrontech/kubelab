// ponytail: one cache per web process; a second pod computes its own copy.
const cache = new Map<string, { at: number; value: Promise<unknown> }>();

/**
 * fn's result, computed at most once per `ttl` for every admin. An expired copy answers at
 * once while a fresh one computes, so only the first load after a start waits. A failed
 * refresh keeps the old copy, and the next load tries again.
 */
export function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < ttl) return hit.value as Promise<T>;
	const value = fn();
	cache.set(key, { at: Date.now(), value });
	value.catch(() => (hit ? cache.set(key, { at: 0, value: hit.value }) : cache.delete(key)));
	return (hit?.value as Promise<T>) ?? value;
}
