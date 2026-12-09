// Theory slides per module: a title, up to three points and a diagram that builds up in steps.
// Keyed by module ID (`<course>/<module>`). A module without a deck, like kubernetes-advanced/pro,
// gets its opener and hands-on slides only.
import type { Component } from 'svelte';
import AddonCrash from './diagrams/AddonCrash.svelte';
import ApiRemoved from './diagrams/ApiRemoved.svelte';
import ApiResources from './diagrams/ApiResources.svelte';
import ApiVersion from './diagrams/ApiVersion.svelte';
import Base64 from './diagrams/Base64.svelte';
import BuildLayers from './diagrams/BuildLayers.svelte';
import Capabilities from './diagrams/Capabilities.svelte';
import Claim from './diagrams/Claim.svelte';
import ClassProvision from './diagrams/ClassProvision.svelte';
import Cluster from './diagrams/Cluster.svelte';
import ConfigOutside from './diagrams/ConfigOutside.svelte';
import CrdKind from './diagrams/CrdKind.svelte';
import CronSchedule from './diagrams/CronSchedule.svelte';
import CrossNamespace from './diagrams/CrossNamespace.svelte';
import DefaultClass from './diagrams/DefaultClass.svelte';
import Dns from './diagrams/Dns.svelte';
import EnvOrFile from './diagrams/EnvOrFile.svelte';
import FileModes from './diagrams/FileModes.svelte';
import GatewayRoles from './diagrams/GatewayRoles.svelte';
import HelmHistory from './diagrams/HelmHistory.svelte';
import HelmRelease from './diagrams/HelmRelease.svelte';
import HelmValues from './diagrams/HelmValues.svelte';
import Hierarchy from './diagrams/Hierarchy.svelte';
import HpaScale from './diagrams/HpaScale.svelte';
import HpaUnknown from './diagrams/HpaUnknown.svelte';
import ImageToContainer from './diagrams/ImageToContainer.svelte';
import Ingress from './diagrams/Ingress.svelte';
import InitFail from './diagrams/InitFail.svelte';
import InitSidecar from './diagrams/InitSidecar.svelte';
import JobHistory from './diagrams/JobHistory.svelte';
import JobRun from './diagrams/JobRun.svelte';
import Kubectl from './diagrams/Kubectl.svelte';
import KustomizeGenerator from './diagrams/KustomizeGenerator.svelte';
import KustomizeOverlay from './diagrams/KustomizeOverlay.svelte';
import KustomizePatch from './diagrams/KustomizePatch.svelte';
import Labels from './diagrams/Labels.svelte';
import Limits from './diagrams/Limits.svelte';
import LogsExec from './diagrams/LogsExec.svelte';
import Namespaces from './diagrams/Namespaces.svelte';
import NetPolicy from './diagrams/NetPolicy.svelte';
import NodeRefuses from './diagrams/NodeRefuses.svelte';
import NodeSelector from './diagrams/NodeSelector.svelte';
import NoEndpoints from './diagrams/NoEndpoints.svelte';
import Parallel from './diagrams/Parallel.svelte';
import PathTree from './diagrams/PathTree.svelte';
import PodAnatomy from './diagrams/PodAnatomy.svelte';
import PodIdentity from './diagrams/PodIdentity.svelte';
import Ports from './diagrams/Ports.svelte';
import ProcSignals from './diagrams/ProcSignals.svelte';
import Readiness from './diagrams/Readiness.svelte';
import ReclaimBinding from './diagrams/ReclaimBinding.svelte';
import Reconcile from './diagrams/Reconcile.svelte';
import RegistryPush from './diagrams/RegistryPush.svelte';
import RoleGrant from './diagrams/RoleGrant.svelte';
import Rollback from './diagrams/Rollback.svelte';
import Rolling from './diagrams/Rolling.svelte';
import Scale from './diagrams/Scale.svelte';
import SecurityContext from './diagrams/SecurityContext.svelte';
import Service from './diagrams/Service.svelte';
import ShellPipe from './diagrams/ShellPipe.svelte';
import SmallImage from './diagrams/SmallImage.svelte';
import StatefulClaims from './diagrams/StatefulClaims.svelte';
import Strategy from './diagrams/Strategy.svelte';
import Stuck from './diagrams/Stuck.svelte';
import TopUsage from './diagrams/TopUsage.svelte';
import TwoWays from './diagrams/TwoWays.svelte';
import VolumeNet from './diagrams/VolumeNet.svelte';
import Volumes from './diagrams/Volumes.svelte';

export type Concept = {
	title: string;
	points: string[];
	diagram: Component<{ step: number }>;
	/** How many times Next builds the diagram further before the deck moves on. */
	steps: number;
	/** What the diagram shows, for screen readers. */
	alt: string;
};

/**
 * Chapters whose cards are written for self-study: learners see them before the exercises.
 * The other decks only feed the teacher slides until they pass the same review.
 */
export const selfStudy = new Set([
	'kubernetes-basics/introduction',
	'kubernetes-basics/first-steps',
	'kubernetes-basics/deploy-and-scale',
	'kubernetes-basics/networking'
]);

export const decks: Record<string, Concept[]> = {
	'kubernetes-basics/introduction': [
		{
			title: 'A cluster is a team of machines',
			points: [
				'Think of a kitchen. Nodes are the cooks: the machines that do the work.',
				'Your apps are the dishes. Each runs in a pod, the box Kubernetes puts around an app.',
				'The control plane is the head chef. It decides which cook makes which dish.'
			],
			diagram: Cluster,
			steps: 2,
			alt: 'A control plane with API server, scheduler, controllers and etcd sends work to two nodes. Each node runs a kubelet and pods.'
		},
		{
			title: 'kubectl talks to the API server',
			points: [
				'kubectl is the client: a program on your machine. The API server in the cluster answers it.',
				'Type `kubectl get pods`. kubectl asks the API server and prints the answer as a table.',
				'Client and server each have a version. `kubectl version` shows both.'
			],
			diagram: Kubectl,
			steps: 2,
			alt: 'kubectl sends an HTTPS request to the API server, which reads etcd and answers with JSON.'
		},
		{
			title: 'Kubernetes keeps what you ask for',
			points: [
				'Like a thermostat: you set 21 degrees, and it keeps the room there.',
				'You ask for three pods. A controller, a program in the control plane, counts them again and again.',
				'A pod crashes? The controller starts a new one. Nobody has to wake up.'
			],
			diagram: Reconcile,
			steps: 2,
			alt: 'Desired state says three replicas. A controller sees two running pods and creates a third.'
		},
		{
			title: 'Namespaces are folders',
			points: [
				'A namespace is a folder in the cluster. Two pods may both be called web in different folders.',
				'kubectl looks in the folder default. Add `-n shop` to look in shop.',
				'Delete a namespace, and everything in it is gone for good.'
			],
			diagram: Namespaces,
			steps: 1,
			alt: 'A cluster with the namespaces default, kube-system and shop. Both default and shop hold a pod named web.'
		}
	],
	'kubernetes-basics/first-steps': [
		{
			title: 'A pod is a box around your container',
			points: [
				'The smallest thing Kubernetes runs is a pod: a box around one container, sometimes more.',
				'Containers in one pod share an IP address and can share files.',
				'Labels can change while a pod runs. Most other fields cannot: to rename a container, replace the pod.'
			],
			diagram: PodAnatomy,
			steps: 2,
			alt: 'A pod with one IP address holds an app container and a sidecar. They talk over localhost and share a volume.'
		},
		{
			title: 'Two ways to create a pod',
			points: [
				'`kubectl run` orders a pod out loud: one command, quick for a test.',
				'A manifest is the written order: a YAML file you can review, keep in Git and use again.',
				'`kubectl apply -f pod.yaml` creates the object in the file, or updates it.'
			],
			diagram: TwoWays,
			steps: 2,
			alt: 'kubectl run creates a pod directly. A YAML file applied with kubectl apply creates the same pod.'
		},
		{
			title: 'Labels are sticky notes',
			points: [
				'A label is a sticky note on an object: a key and a value, like app=web.',
				'A selector finds every object with a matching note. `kubectl get pods -l app=web` lists only those.',
				'Deployments and Services, the next chapters, find their pods the same way.'
			],
			diagram: Labels,
			steps: 2,
			alt: 'Five pods labelled app=web or app=db. The selector app=web picks the three web pods.'
		},
		{
			title: 'Limits stop a hungry container',
			points: [
				"One node runs many pods. A limit keeps one hungry container from eating everyone's memory and CPU.",
				'Too much CPU, and it slows down. Too much memory, and it is killed: OOMKilled.',
				'Limits sit under `resources.limits` in the container. `500m` is half a CPU core.'
			],
			diagram: Limits,
			steps: 2,
			alt: 'A memory bar with a request of 256Mi and a limit of 512Mi. Usage grows past the limit and the container is killed.'
		}
	],
	'kubernetes-basics/deploy-and-scale': [
		{
			title: 'A Deployment keeps copies running',
			points: [
				'You ask a Deployment for three copies of your app. It hands the job to a ReplicaSet.',
				'The ReplicaSet counts the pods with its label and starts new ones until three run.',
				'Pod names start with the ReplicaSet name, like web-7d9c-x2k8p.'
			],
			diagram: Hierarchy,
			steps: 2,
			alt: 'A Deployment owns a ReplicaSet, which owns three pods.'
		},
		{
			title: 'Scaling changes one number',
			points: [
				'More visitors? Run more copies. The number is called replicas.',
				'`kubectl scale` sets it. The ReplicaSet starts or stops pods until the count matches.',
				'All copies share one pod template, the pod part of the Deployment. Scaling keeps it, so no new ReplicaSet appears.'
			],
			diagram: Scale,
			steps: 1,
			alt: 'A Deployment goes from three to five replicas. Two new pods appear.'
		},
		{
			title: 'A rolling update swaps pods one by one',
			points: [
				'Like swapping players one at a time: the game never stops.',
				'A new image means a new ReplicaSet. Its pods start while the old ones stop, step by step.',
				'`kubectl set image` starts the update. `kubectl rollout status` waits until it is done.'
			],
			diagram: Rolling,
			steps: 3,
			alt: 'Pods of ReplicaSet v1 are replaced one at a time by pods of ReplicaSet v2.'
		},
		{
			title: 'Every rollout can be undone',
			points: [
				'Like version history in a document: restoring an old version saves it as the newest.',
				'Every rollout is a revision. Old ReplicaSets stay, scaled to zero. `kubectl rollout undo` scales one back up.',
				'revisionHistoryLimit in the Deployment sets how many old revisions stay. Default: 10.'
			],
			diagram: Rollback,
			steps: 2,
			alt: 'Revision 3 has a broken image. kubectl rollout undo creates revision 4 with the image of revision 2.'
		}
	],
	'kubernetes-basics/networking': [
		{
			title: 'Pods come and go, Services stay',
			points: [
				'A Service is like a hotline: the staff changes, the number stays.',
				'Pods get a new IP address when replaced. The Service keeps one address and spreads calls over its pods.',
				'The default type, ClusterIP, is reachable only inside the cluster.'
			],
			diagram: Service,
			steps: 1,
			alt: 'A client sends traffic to a Service, which spreads it over three pods. One pod is replaced and gets a new IP; the Service IP stays.'
		},
		{
			title: 'port and targetPort',
			points: [
				'Back to the hotline: callers dial port, and the Service puts them through to targetPort.',
				'port is where the Service listens, targetPort where the app in the pod listens. They may differ: 80 and 8080.',
				'`kubectl expose` creates a Service with the right selector.'
			],
			diagram: Ports,
			steps: 1,
			alt: 'A client calls the Service on port 80. The Service forwards to the container on port 8080.'
		},
		{
			title: 'Services have DNS names',
			points: [
				'Like the contacts in your phone: you call a name, DNS finds the number.',
				'In the same namespace, the name is enough. Add the port unless it is 80: `http://web:8080`.',
				'From another namespace, add it: `web.shop`. The full name is web.shop.svc.cluster.local.'
			],
			diagram: Dns,
			steps: 1,
			alt: 'The name web.shop.svc.cluster.local split into Service, namespace, the word svc and the cluster domain.'
		},
		{
			title: 'Ingress: traffic from outside',
			points: [
				'Like a switchboard: it connects each web request from outside to the right Service.',
				'A rule matches a host name and a path. Traefik, the ingress controller in the lab, applies the rules.',
				'A rule points at the Service port, not the container port.'
			],
			diagram: Ingress,
			steps: 2,
			alt: 'A browser reaches an ingress controller. Its rules send shop.example/ to the web Service and shop.example/api to the api Service.'
		}
	],
	'kubernetes-basics/troubleshoot': [
		{
			title: 'Where a pod gets stuck',
			points: [
				'The API server rejects pods that break a policy, like a LimitRange.',
				'Pending means the scheduler finds no node with room for the pod.',
				'kubectl describe pod lists the events behind each state.'
			],
			diagram: Stuck,
			steps: 3,
			alt: 'The API server, the scheduler and the kubelet in a row. Each can fail: Forbidden at the API server, Pending with FailedScheduling at the scheduler, ImagePullBackOff at the kubelet.'
		},
		{
			title: 'When an init container fails',
			points: [
				'Init containers run first. The app starts only when all succeed.',
				'A failing init container shows as Init:Error or Init:CrashLoopBackOff.',
				'kubectl logs with -c <name> reads one container, init containers too.'
			],
			diagram: InitFail,
			steps: 2,
			alt: 'The init container setup fails with exit code 1, the app container waits in PodInitializing and the pod shows Init:CrashLoopBackOff. kubectl logs web -c setup prints the error.'
		},
		{
			title: 'A Service without endpoints',
			points: [
				'A Service sends traffic only to ready pods that match its selector.',
				'No endpoints? Compare the selector with kubectl get pods --show-labels.',
				'Then check that targetPort is the port the app listens on.'
			],
			diagram: NoEndpoints,
			steps: 2,
			alt: 'The Service web selects app=frontend and sends traffic to three pods with that label. Its targetPort 8080 matches the port the pods listen on.'
		}
	],
	'kubernetes-basics/storage': [
		{
			title: 'Volumes in a pod',
			points: [
				'The pod lists volumes. A container mounts them with volumeMounts.',
				'emptyDir starts empty and is deleted with the pod.',
				'hostPath mounts a file or directory of the node.'
			],
			diagram: Volumes,
			steps: 2,
			alt: 'A container mounts an emptyDir volume at /cache and the node directory /var/log through hostPath at /logs. The emptyDir is deleted with the pod; /var/log outlives it.'
		},
		{
			title: 'Claim storage with a PVC',
			points: [
				'A PersistentVolumeClaim (PVC) asks for a size and an access mode.',
				'It binds to a PersistentVolume (PV) from an admin or a StorageClass.',
				'Retain keeps the PV and its data after the claim is deleted.'
			],
			diagram: Claim,
			steps: 2,
			alt: 'In the namespace shop, a pod uses the claim data for 1Gi ReadWriteOnce. The StorageClass local-path creates a cluster-wide PV, and the claim is Bound to it.'
		},
		{
			title: 'One claim per StatefulSet pod',
			points: [
				'volumeClaimTemplates give each pod of a StatefulSet its own PVC.',
				'The claim name joins template and pod name: data-db-0.',
				'A replaced pod keeps its name and gets its claim back.'
			],
			diagram: StatefulClaims,
			steps: 2,
			alt: 'The StatefulSet db with the template data runs the pods db-0 and db-1, each with its own claim: data-db-0 and data-db-1. A new db-0 gets data-db-0 again.'
		}
	],
	'kubernetes-basics/advanced-scaling': [
		{
			title: 'RollingUpdate or Recreate',
			points: [
				'RollingUpdate is the default. New pods replace old ones step by step.',
				'For a while, old and new versions run side by side.',
				'Recreate stops all old pods first. Expect a short downtime.'
			],
			diagram: Strategy,
			steps: 1,
			alt: 'Two timelines. With RollingUpdate, v1 and v2 overlap for a while. With Recreate, v1 stops before v2 starts, and nothing runs in between.'
		},
		{
			title: 'Init containers and sidecars',
			points: [
				'Init containers run to completion before the app containers start.',
				'Use one to wait for a dependency, like a database.',
				'A sidecar runs next to the app and can share its volumes.'
			],
			diagram: InitSidecar,
			steps: 2,
			alt: 'A timeline of one pod. The init container waits for the database and exits. Then the app container and a sidecar run side by side and share a volume.'
		},
		{
			title: 'Readiness probes',
			points: [
				'A readiness probe tells when a container can take traffic.',
				'Until the probe passes, the pod gets no Service traffic.',
				'A failing readiness probe does not restart the container.'
			],
			diagram: Readiness,
			steps: 1,
			alt: 'The Service web sends traffic to web-1, whose probe passes. web-2 is not ready because its probe fails, so it gets no traffic.'
		}
	],
	'kubernetes-basics/jobs': [
		{
			title: 'A Job runs to completion',
			points: [
				'A Job runs a pod until its command ends.',
				'Exit code 0 means success. The Job is then Complete.',
				'restartPolicy must be Never or OnFailure, not Always.'
			],
			diagram: JobRun,
			steps: 2,
			alt: 'The Job report creates a pod that runs and exits with code 0, so the Job is Complete. The pod stays, and kubectl logs job/report shows its output.'
		},
		{
			title: 'Completions and parallelism',
			points: [
				'completions sets how many pods must succeed.',
				'parallelism sets how many pods run at the same time.',
				'When both are unset, both default to 1.'
			],
			diagram: Parallel,
			steps: 3,
			alt: 'A Job with completions 6 and parallelism 2 runs two pods at a time, in three rounds. After six pods succeed, the Job is Complete.'
		},
		{
			title: 'CronJobs run Jobs on a schedule',
			points: [
				'A CronJob creates a new Job each time its schedule matches.',
				'Use * for every value, 9-17 for a range, */10 for steps.',
				'Schedules use cluster time, UTC in the lab, unless timeZone is set.'
			],
			diagram: CronSchedule,
			steps: 2,
			alt: 'The schedule 30 6 * * 0 split into minute, hour, day of month, month and day of week means every Sunday at 06:30. Below it, */10 * * * * runs every 10 minutes and 0 9-17 * * * every hour from 09:00 to 17:00.'
		},
		{
			title: 'A CronJob keeps a short history',
			points: [
				'Each run leaves a finished Job and its pod behind.',
				'successfulJobsHistoryLimit sets how many successful Jobs stay. Default: 3.',
				'failedJobsHistoryLimit does the same for failed Jobs. Default: 1.'
			],
			diagram: JobHistory,
			steps: 2,
			alt: 'A CronJob keeps 2 successful Jobs and 1 failed Job. When Wed succeeds, Mon is deleted, and the failed Thu Job stays under its own limit.'
		}
	],
	'kubernetes-basics/maps-and-secrets': [
		{
			title: 'Keep configuration out of the image',
			points: [
				'A ConfigMap holds settings as key-value pairs.',
				'A Secret holds sensitive values like passwords and tokens.',
				'Change settings without building a new image.'
			],
			diagram: ConfigOutside,
			steps: 2,
			alt: 'The image shop:2.1, a ConfigMap with LOG_LEVEL and a Secret with DB_PASSWORD all feed one pod. The settings can change while the image stays the same.'
		},
		{
			title: 'Into the pod: env variables or files',
			points: [
				'valueFrom or envFrom turns keys into env variables.',
				'Mounted as a volume, each key becomes a file.',
				'Mounted files update after a short delay. Env variables need a restart.'
			],
			diagram: EnvOrFile,
			steps: 2,
			alt: 'The ConfigMap shop holds theme and lang. The container gets THEME=dark as an env variable, and a volume gives it the files /etc/shop/theme and /etc/shop/lang.'
		},
		{
			title: 'Secrets are encoded, not encrypted',
			points: [
				'Secret values are base64-encoded. Anyone can decode them.',
				'RBAC decides who may read a Secret.',
				'In the pod, env variables and files hold the decoded value.'
			],
			diagram: Base64,
			steps: 2,
			alt: 'The Secret db stores the password as czNjcmV0, and base64 -d turns it back into s3cret. A pod that mounts the Secret reads s3cret from /etc/db/password.'
		}
	],
	'kubernetes-basics/security-and-rbac': [
		{
			title: 'ServiceAccounts: an identity for pods',
			points: [
				'Every namespace has a ServiceAccount named default.',
				'spec.serviceAccountName picks another one for the pod.',
				'The pod gets a short-lived token. RBAC decides what it may do.'
			],
			diagram: PodIdentity,
			steps: 2,
			alt: 'A pod uses the ServiceAccount builder and gets its short-lived token at /var/run/secrets/kubernetes.io/serviceaccount/token. The pod sends the token to the API server, which checks RBAC.'
		},
		{
			title: 'Run containers with fewer rights',
			points: [
				'Many images run as root unless you change it.',
				'runAsUser sets the UID. runAsNonRoot refuses to start a root container.',
				'readOnlyRootFilesystem blocks writes outside mounted volumes.'
			],
			diagram: SecurityContext,
			steps: 3,
			alt: 'Without a securityContext, id -u prints 0. With runAsUser: 1000 it prints 1000, runAsNonRoot: true stops a container that would run as root, and readOnlyRootFilesystem: true makes a write to / fail.'
		},
		{
			title: 'Capabilities: root in small pieces',
			points: [
				'Linux splits root power into capabilities, like NET_ADMIN.',
				'A container gets a default set. drop removes, add grants more.',
				'Drop ALL, then add back only what the app needs.'
			],
			diagram: Capabilities,
			steps: 2,
			alt: 'A container starts with default capabilities such as CHOWN and NET_BIND_SERVICE, but not NET_ADMIN or SYS_ADMIN. drop ALL removes them all, and add NET_BIND_SERVICE grants back only that one.'
		},
		{
			title: 'NetworkPolicy: who may connect to a pod',
			points: [
				'Without a policy, every pod accepts traffic from every pod.',
				'Pods a policy selects accept only the traffic its rules allow.',
				'The network plugin enforces policies. k3s ships one that does.'
			],
			diagram: NetPolicy,
			steps: 2,
			alt: 'The pods api and batch both connect to db. A NetworkPolicy selects app=db and denies all incoming traffic, then its rule lets app=api in on port 5432 while batch stays denied.'
		}
	],
	'kubernetes-basics/helm': [
		{
			title: 'Chart, release, revision',
			points: [
				'A chart packages templates and default values.',
				'Installing a chart creates a release, and helm list shows it.',
				'Every install, upgrade and rollback adds a revision.'
			],
			diagram: HelmRelease,
			steps: 2,
			alt: 'The chart podinfo is installed as the release web in the namespace shop. Revisions 1 to 3 follow each other, each stored as a Secret, and helm list shows web at revision 3, deployed.'
		},
		{
			title: 'Values and upgrades',
			points: [
				"The chart's values.yaml holds the defaults for its templates.",
				'--set or -f overrides them for your release.',
				'An upgrade with new --set values drops the ones set before.'
			],
			diagram: HelmValues,
			steps: 2,
			alt: 'The chart defaults set replicaCount 1. helm install with --set replicaCount=3 gives revision 1 with 3 replicas. helm upgrade with only --set image.tag=6.17.0 gives revision 2 with 1 replica again.'
		},
		{
			title: 'History and rollback',
			points: [
				'helm history lists every revision with its status and description.',
				'A failed upgrade stays in the history with its error.',
				'helm rollback applies an old revision as a new one.'
			],
			diagram: HelmHistory,
			steps: 2,
			alt: 'helm history shows revision 1 from the install and a failed revision 2. helm rollback web 1 creates revision 3, which is deployed and runs the manifests and values of revision 1.'
		}
	],
	'kubernetes-basics/kustomize': [
		{
			title: 'Base and overlays',
			points: [
				'A base holds the manifests all environments share.',
				'An overlay lists the base and declares only what differs.',
				'kubectl apply -k builds the overlay and applies the result.'
			],
			diagram: KustomizeOverlay,
			steps: 2,
			alt: 'A base folder holds a Deployment, a Service and a kustomization.yaml. The overlays dev and prod point at it and set a name prefix and a namespace. kubectl apply -k creates dev-web and prod-web.'
		},
		{
			title: 'Patches from an overlay',
			points: [
				'A patch finds its target by kind and name.',
				'It holds only the fields that change.',
				'The base stays the same for every environment.'
			],
			diagram: KustomizePatch,
			steps: 2,
			alt: 'The base Deployment web has 2 replicas. A patch in the prod overlay sets 4 replicas. The merged prod result has 4 replicas and keeps the image from the base.'
		},
		{
			title: 'Generated ConfigMaps roll out pods',
			points: [
				'configMapGenerator builds a ConfigMap from files or literals.',
				'Kustomize adds a content hash to the name and updates references.',
				'New content means a new name, so the pods roll out.'
			],
			diagram: KustomizeGenerator,
			steps: 2,
			alt: 'index.html becomes the ConfigMap web-page with a hash suffix, and the Deployment web refers to that name. After an edit the hash changes, the Deployment refers to the new name and new pods start.'
		}
	],
	'kubernetes-basics/api-versions': [
		{
			title: 'apiVersion is group and version',
			points: [
				'apiVersion is group/version, for example apps/v1.',
				'Core kinds like Pod and Service have only a version: v1.',
				'Versions mature from alpha to beta to stable.'
			],
			diagram: ApiVersion,
			steps: 2,
			alt: 'apiVersion apps/v1 splits into the group apps and the version v1. Core kinds use v1 alone. Versions move from v1alpha1 to v1beta1 to v1.'
		},
		{
			title: 'Ask the cluster',
			points: [
				'kubectl api-resources lists every kind the cluster serves.',
				'Its APIVERSION column is what your manifest needs.',
				'kubectl explain shows the group, version and fields of a kind.'
			],
			diagram: ApiResources,
			steps: 2,
			alt: 'kubectl api-resources lists pods, deployments and roles with their API versions, and the APIVERSION column is highlighted. kubectl explain deployment shows the group apps, the kind Deployment, the version v1 and the top fields.'
		},
		{
			title: 'Removed versions break old manifests',
			points: [
				'Kubernetes removes beta versions a few releases after stable ships.',
				'kubectl apply then fails with no matches for kind.',
				'Change the apiVersion, then check the fields with kubectl explain.'
			],
			diagram: ApiRemoved,
			steps: 2,
			alt: 'A Deployment manifest with extensions/v1beta1 fails with no matches for kind. The same manifest with apps/v1 is created.'
		}
	],
	'kubernetes-basics/optional': [
		{
			title: 'Role and RoleBinding',
			points: [
				'A Role lists verbs on resources, such as get and list on pods.',
				'A RoleBinding grants the Role to a user, group or ServiceAccount.',
				'Both are namespaced, so the rights end at the namespace.'
			],
			diagram: RoleGrant,
			steps: 2,
			alt: 'In the namespace shop, a RoleBinding links the ServiceAccount monitor to the Role read-pods, which allows get and list on pods. monitor may list pods in shop, but not in dev.'
		},
		{
			title: 'CRDs extend the API',
			points: [
				'A CustomResourceDefinition adds a new kind to the API.',
				'kubectl get, describe and explain work on it like on Pods.',
				'A controller watches the new objects and acts on them.'
			],
			diagram: CrdKind,
			steps: 2,
			alt: 'The API server serves Pod, Service and Deployment. The CRD ingressroutes.traefik.io adds the kind IngressRoute, and the Traefik controller watches it.'
		},
		{
			title: 'nodeSelector picks nodes by label',
			points: [
				'Nodes carry labels, and kubectl label node adds your own.',
				'A nodeSelector lists the labels a node must have.',
				'If no node has them, the pod stays Pending.'
			],
			diagram: NodeSelector,
			steps: 2,
			alt: 'Three nodes are labelled disktype=hdd or disktype=ssd. The pod web asks for ssd and lands on node-2. The pod db asks for nvme and stays Pending.'
		}
	],
	'linux-basics/linux-basics': [
		{
			title: 'The file system is one tree',
			points: [
				'Every file sits in one tree that starts at /.',
				'Absolute paths start at /, relative paths start where you are.',
				'pwd prints where you are, and ~ is your home directory.'
			],
			diagram: PathTree,
			steps: 3,
			alt: 'A tree from / holds etc, home, root and tmp, and pwd prints /root. From there, notes.txt is /root/app/notes.txt as an absolute path, app/notes.txt as a relative path and ~/app/notes.txt through the home directory.'
		},
		{
			title: 'Pipes join small tools',
			points: [
				'A pipe | sends the output of one command into the next.',
				'grep filters lines, awk picks fields, sort and uniq -c count.',
				'sed changes text and jq changes JSON, and both print the result.'
			],
			diagram: ShellPipe,
			steps: 3,
			alt: 'grep ERROR app.log keeps three error lines, and awk prints their third field. sort puts equal names next to each other, and uniq -c counts them: 1 auth, 2 db.'
		},
		{
			title: 'Permissions and ownership',
			points: [
				'Each file has an owner, a group and a mode.',
				'r, w and x apply to the owner, the group and others.',
				'chmod changes the mode, chown changes owner and group.'
			],
			diagram: FileModes,
			steps: 3,
			alt: 'ls -l shows run.sh with the owner anna, the group dev and the mode -rwxr-x---: rwx for the owner, r-x for the group and nothing for others, 750 in octal. chmod 750, chmod o-r and chown anna:dev change mode and ownership, and on a directory r lists the content and x lets you enter.'
		},
		{
			title: 'Processes, signals and ports',
			points: [
				'pgrep and ps find a process and its PID.',
				'kill sends TERM, and kill -KILL ends a process that ignores it.',
				'ss -tlnp shows which process listens on which TCP port.'
			],
			diagram: ProcSignals,
			steps: 2,
			alt: 'pgrep finds web-app with the PID 4211. kill 4211 sends TERM, which the process may catch or ignore, and kill -KILL 4211 ends it. ss -tlnp shows web-app listening on TCP port 3000, where curl localhost:3000 connects.'
		}
	],
	'containers/run-containers': [
		{
			title: 'Images and containers',
			points: [
				'A container runs from an image, a read-only template.',
				'-d runs it in the background, -p host:container publishes a port.',
				'-e NAME=value sets an environment variable when the container is created.'
			],
			diagram: ImageToContainer,
			steps: 2,
			alt: 'podman run turns the read-only image nginx:1.29-alpine into the container demo with its own writable layer. -d runs it in the background, and -p 8080:80 forwards host port 8080 to port 80 in the container, so curl localhost:8080 reaches nginx.'
		},
		{
			title: 'Look inside a running container',
			points: [
				'podman logs shows what the main process prints to stdout and stderr.',
				'podman exec runs another command in the running container.',
				'-it and sh give you a shell in the container.'
			],
			diagram: LogsExec,
			steps: 2,
			alt: 'The container demo runs nginx as its main process, and podman logs demo shows what nginx prints. podman exec -it demo sh starts a shell as a second process in the same container; exit leaves it and the container keeps running.'
		},
		{
			title: 'Keep data, connect containers',
			points: [
				"A container's own files are gone when you remove it.",
				'-v name:/path mounts a named volume, which outlives containers.',
				'On a network you create, containers reach each other by name.'
			],
			diagram: VolumeNet,
			steps: 2,
			alt: 'The container job writes report.txt to the volume reports. After podman rm job the volume keeps the file and the container viewer mounts it again. On the network demo-net, frontend reaches the container cache by its name.'
		}
	],
	'containers/build-images': [
		{
			title: 'From Containerfile to image',
			points: [
				'FROM picks a base, and RUN and COPY add layers on top.',
				'podman build -t name:tag . builds from the current directory.',
				'Podman names images you build localhost/name:tag.'
			],
			diagram: BuildLayers,
			steps: 2,
			alt: 'A Containerfile with FROM alpine:3.22, RUN, COPY and CMD. podman build -t check:1.0 . turns it into the image localhost/check:1.0 with the alpine layer at the bottom, a RUN layer and a COPY layer on top, while CMD adds no layer.'
		},
		{
			title: 'Small images without root',
			points: [
				'A smaller base means fewer files, faster pulls and less to attack.',
				'USER 10001 runs the app as that user instead of root.',
				'podman run --health-cmd sets a command that checks the app.'
			],
			diagram: SmallImage,
			steps: 2,
			alt: 'debian:13-slim holds libraries and a shell with apt under the app, alpine:3.22 holds busybox and apk, and scratch holds only a static app. USER 10001 runs the app without root, and podman run --health-cmd adds a check that podman ps shows as healthy.'
		},
		{
			title: 'Share images through a registry',
			points: [
				'The image name says where it lives: registry/name:tag.',
				'podman tag adds a name, podman push uploads the image.',
				'podman pull downloads it on any host that can reach the registry.'
			],
			diagram: RegistryPush,
			steps: 2,
			alt: 'The name registry.example.com/web:2.1 splits into registry, name and tag. podman tag gives localhost/web:2.1 this second name, podman push uploads it to the registry, and podman pull downloads it again.'
		}
	],
	'kubernetes-advanced/autoscaling': [
		{
			title: 'An HPA scales on CPU usage',
			points: [
				'metrics-server measures the CPU use of every pod, about every 15 seconds.',
				'The HPA compares the usage with the CPU request, in percent.',
				'It sets replicas on the Deployment, between minReplicas and maxReplicas.'
			],
			diagram: HpaScale,
			steps: 2,
			alt: 'metrics-server reads the CPU use of the two pods of the Deployment web: 90m each, with a request of 100m. The HPA web with averageUtilization 50 computes 90% and scales the Deployment to 4 replicas, within 1 to 5, so each pod uses about 45m.'
		},
		{
			title: 'Why an HPA shows <unknown>',
			points: [
				'A Utilization target needs a CPU request in every container.',
				'It also needs metrics. New pods have none at first.',
				'kubectl describe hpa shows the reason under Conditions.'
			],
			diagram: HpaUnknown,
			steps: 2,
			alt: 'kubectl get hpa shows cpu: <unknown>/50% for the HPA web, and kubectl describe hpa shows ScalingActive False with FailedGetResourceMetric. The two causes: a container that requests memory but no CPU, or no metrics from metrics-server yet.'
		},
		{
			title: 'kubectl top shows live usage',
			points: [
				'kubectl top node shows CPU and memory use per node.',
				'kubectl top pod shows it per pod. --sort-by ranks them.',
				'Both read metrics-server, the same source the HPA uses.'
			],
			diagram: TopUsage,
			steps: 2,
			alt: 'kubectl top node shows the node kubelab at 412m CPU and 1830Mi memory. kubectl top pod -n shop lists api, worker and cache, and with --sort-by=cpu the busiest pod, worker at 198m, comes first.'
		}
	],
	'kubernetes-advanced/storage-classes': [
		{
			title: 'A StorageClass makes volumes on demand',
			points: [
				'A StorageClass names a provisioner, the program that creates volumes.',
				'A PVC asks for a class by name in storageClassName.',
				'k3s ships the class local-path. It makes a directory on the node.'
			],
			diagram: ClassProvision,
			steps: 2,
			alt: 'The pod app uses the PVC data, which names the class local-path. The StorageClass local-path names the provisioner rancher.io/local-path, which creates a 1Gi PersistentVolume as a directory on the node kubelab, and the claim is Bound to it.'
		},
		{
			title: 'Binding mode and reclaim policy',
			points: [
				'Immediate creates the volume at once. WaitForFirstConsumer waits for a pod.',
				'Waiting puts a node-local volume where the pod runs.',
				'reclaimPolicy Delete removes the volume with its claim. Retain keeps it.'
			],
			diagram: ReclaimBinding,
			steps: 2,
			alt: 'A StorageClass with reclaimPolicy Retain and volumeBindingMode WaitForFirstConsumer. The claim stays Pending until a pod is scheduled, then binds to a new PV on that node. After the claim is deleted, the PV is Released and keeps its data.'
		},
		{
			title: 'The default StorageClass',
			points: [
				'A PVC without storageClassName gets the default class.',
				'An annotation set to "true" makes a class the default.',
				'Keep one default. A claim keeps its class once created.'
			],
			diagram: DefaultClass,
			steps: 2,
			alt: 'kubectl get storageclass lists local-path (default) and archive. The mark comes from the annotation storageclass.kubernetes.io/is-default-class: "true" on local-path, and a PVC applied without storageClassName is stored with storageClassName local-path.'
		}
	],
	'kubernetes-advanced/cluster-troubleshooting': [
		{
			title: 'Test connections between namespaces',
			points: [
				'Every pod reaches every pod by IP, across namespaces, without NAT.',
				'Test the IP first. If it fails, look for a NetworkPolicy.',
				'If the IP works but the name fails, look at DNS.'
			],
			diagram: CrossNamespace,
			steps: 2,
			alt: 'The pod client in the namespace frontend connects to the pod api in backend at 10.42.0.17:8080, found with kubectl get pod -o wide and tested with nc from client. A NetworkPolicy around api then denies the connection.'
		},
		{
			title: 'The Gateway API in three objects',
			points: [
				'The GatewayClass says which controller serves Gateways.',
				'A Gateway opens a listener: a protocol on a port.',
				'An HTTPRoute joins a Gateway in parentRefs and sends hosts to Services.'
			],
			diagram: GatewayRoles,
			steps: 2,
			alt: 'The GatewayClass traefik is cluster-wide. The Gateway edge refers to it with gatewayClassName and opens an HTTP listener, and the HTTPRoute shop attaches to edge and sends requests for shop.example to the Service web.'
		},
		{
			title: 'A broken add-on hits every namespace',
			points: [
				'CoreDNS, Traefik and metrics-server run as pods in kube-system.',
				'If CoreDNS fails, pods in every namespace lose name lookups.',
				'kubectl logs --previous shows why the last container crashed.'
			],
			diagram: AddonCrash,
			steps: 2,
			alt: 'Pods in the namespaces shop, blog and ci send DNS queries to the Service kube-dns at 10.43.0.10 in kube-system, whose pod coredns reads the ConfigMap coredns and is in CrashLoopBackOff. kubectl get pods and kubectl logs --previous in kube-system find the cause.'
		},
		{
			title: 'Why a node refuses new pods',
			points: [
				'A cordoned node takes no new pods. Running pods stay.',
				'A NoSchedule taint admits only pods that tolerate it.',
				'Conditions like DiskPressure taint the node automatically.'
			],
			diagram: NodeRefuses,
			steps: 2,
			alt: 'The pod web stays Pending because the node kubelab refuses it, for one of three reasons: a cordon (Unschedulable: true), the taint dedicated=gpu:NoSchedule, or the condition DiskPressure True. kubectl describe pod and kubectl describe node show which one applies.'
		}
	]
};
