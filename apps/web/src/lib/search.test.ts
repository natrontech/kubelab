import { expect, it } from 'vitest';
import { norm, search, type Hit } from './search.ts';

const hit = (kind: Hit['kind'], title: string, text = ''): Hit => ({
	kind,
	id: title,
	title,
	meta: '',
	text: norm(text),
	href: '',
	icon: 'helm',
	color: 'indigo',
	minutes: 5,
	done: false,
	locked: false
});
const items = [
	hit('course', 'Kubernetes basics', 'Pods, Deployments, Services'),
	hit('exercise', 'Create a ConfigMap', 'k8s.configmap'),
	hit('exercise', 'Mount a ConfigMap as a volume', 'k8s.configmap k8s.volume'),
	hit('exercise', 'Create a Deployment', 'k8s.deployment.create'),
	hit('exercise', 'Search text with grep', 'linux.text.grep'),
	hit('exercise', 'Résumé of a pod', '')
];
const titles = (q: string) => search(items, q).map((h) => h.title);

it('needs every word, ranks title matches first, keeps catalog order on ties', () => {
	expect(titles('configmap')).toEqual(['Create a ConfigMap', 'Mount a ConfigMap as a volume']);
	expect(titles('configmap volume')).toEqual(['Mount a ConfigMap as a volume']);
	expect(titles('deploy')).toEqual(['Create a Deployment', 'Kubernetes basics']);
});

it('matches tags, parts of words, case and accents', () => {
	expect(titles('GREP')).toEqual(['Search text with grep']);
	expect(titles('map')).toEqual(['Create a ConfigMap', 'Mount a ConfigMap as a volume']);
	expect(titles('resume')).toEqual(['Résumé of a pod']);
	expect(titles('k8s deployment')).toEqual(['Create a Deployment']);
});

it('returns nothing for an empty query or no match', () => {
	expect(titles('  ')).toEqual([]);
	expect(titles('terraform')).toEqual([]);
});
