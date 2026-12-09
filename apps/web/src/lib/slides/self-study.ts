/**
 * Chapters whose cards learners see before the exercises: all of them. The drift test keeps it so.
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
	'kubernetes-advanced/cluster-troubleshooting',
	'kubernetes-advanced/scheduling',
	'kubernetes-advanced/pro',
	'cluster-administration/access',
	'cluster-administration/node-runtime',
	'cluster-administration/control-plane',
	'kubernetes-security/cluster-setup',
	'kubernetes-security/cluster-hardening',
	'kubernetes-security/system-hardening',
	'kubernetes-security/microservice-vulnerabilities',
	'kubernetes-security/supply-chain',
	'kubernetes-security/runtime-security'
]);
