import {
	AtSign,
	Box,
	Braces,
	ChartLine,
	Clock,
	Container,
	Database,
	DoorOpen,
	FileCode,
	FileCog,
	FileText,
	Folder,
	FolderTree,
	Gauge,
	Globe,
	HardDrive,
	HeartPulse,
	IdCard,
	KeyRound,
	Layers,
	Layers2,
	Lock,
	Network,
	Play,
	Puzzle,
	Ruler,
	Search,
	Server,
	ShieldCheck,
	Ship,
	SquareTerminal,
	Stethoscope,
	Tag,
	UserCheck
} from '@lucide/svelte';

export type Topic = { label: string; icon: typeof Box };

// Concept ids from task.yaml, by their first two parts (k8s.service.clusterip → k8s.service).
const topics: Record<string, [string, typeof Box]> = {
	'k8s.pod': ['Pod', Box],
	'k8s.deployment': ['Deployment', Layers],
	'k8s.statefulset': ['StatefulSet', Database],
	'k8s.job': ['Job', Play],
	'k8s.cronjob': ['CronJob', Clock],
	'k8s.service': ['Service', Network],
	'k8s.ingress': ['Ingress', Globe],
	'k8s.gateway-api': ['Gateway API', DoorOpen],
	'k8s.dns': ['DNS', AtSign],
	'k8s.network': ['Network', Network],
	'k8s.networkpolicy': ['NetworkPolicy', ShieldCheck],
	'k8s.configmap': ['ConfigMap', FileCog],
	'k8s.secret': ['Secret', KeyRound],
	'k8s.volume': ['Volume', HardDrive],
	'k8s.pvc': ['PVC', HardDrive],
	'k8s.pv': ['PV', HardDrive],
	'k8s.storageclass': ['StorageClass', HardDrive],
	'k8s.namespace': ['Namespace', FolderTree],
	'k8s.rbac': ['RBAC', UserCheck],
	'k8s.serviceaccount': ['ServiceAccount', IdCard],
	'k8s.hpa': ['Autoscaling', ChartLine],
	'k8s.troubleshoot': ['Troubleshooting', Stethoscope],
	'k8s.kubectl': ['kubectl', SquareTerminal],
	'k8s.labels': ['Labels', Tag],
	'k8s.api': ['API', Puzzle],
	'k8s.crd': ['CRD', Puzzle],
	'k8s.probe': ['Probes', HeartPulse],
	'k8s.node': ['Node', Server],
	'k8s.scheduling': ['Scheduling', Server],
	'k8s.metrics': ['Metrics', Gauge],
	'k8s.limitrange': ['LimitRange', Ruler],
	'k8s.manifest': ['Manifest', FileCode],
	'linux.shell': ['Shell', SquareTerminal],
	'linux.files': ['Files', Folder],
	'linux.grep': ['grep', Search],
	'linux.editor': ['Editor', FileText],
	'linux.openssl': ['OpenSSL', Lock],
	'linux.jq': ['jq', Braces],
	container: ['Container', Container],
	helm: ['Helm', Ship],
	kustomize: ['Kustomize', Layers2],
	yaml: ['YAML', FileCode],
	linux: ['Linux', SquareTerminal]
};

/** The distinct topics behind a list of concept ids, in order, at most `max`. */
export function topicsOf(concepts: string[], max: number): Topic[] {
	const seen = new Map<string, Topic>();
	for (const c of concepts) {
		const parts = c.split('.');
		const t = topics[parts.slice(0, 2).join('.')] ?? topics[parts[0]];
		if (t) seen.set(t[0], { label: t[0], icon: t[1] });
	}
	return [...seen.values()].slice(0, max);
}
