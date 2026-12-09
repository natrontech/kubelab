/**
 * Chapters whose cards are written for self-study: learners see them before the exercises.
 * The other decks only feed the teacher slides until they pass the same review.
 * A file of its own, so playwright.config.ts can read it without the Svelte diagrams.
 */
export const selfStudy = new Set([
	'kubernetes-basics/introduction',
	'kubernetes-basics/first-steps',
	'kubernetes-basics/deploy-and-scale',
	'kubernetes-basics/networking',
	'kubernetes-basics/troubleshoot',
	'kubernetes-basics/storage',
	'kubernetes-basics/advanced-scaling',
	'kubernetes-basics/jobs',
	'kubernetes-basics/maps-and-secrets',
	'kubernetes-basics/security-and-rbac',
	'kubernetes-basics/helm',
	'kubernetes-basics/kustomize',
	'kubernetes-basics/api-versions',
	'kubernetes-basics/optional',
	'linux-basics/linux-basics',
	'containers/run-containers',
	'containers/build-images',
	'kubernetes-advanced/autoscaling',
	'kubernetes-advanced/storage-classes',
	'kubernetes-advanced/cluster-troubleshooting'
]);
