// Theory slides per module: a title, up to three points and a diagram that builds up in steps.
// Keyed by module ID (`<course>/<module>`). A module without a deck gets its opener and hands-on slides only.
import type { Component } from 'svelte';
import ApiRemoved from './diagrams/ApiRemoved.svelte';
import ApiResources from './diagrams/ApiResources.svelte';
import ApiVersion from './diagrams/ApiVersion.svelte';
import Base64 from './diagrams/Base64.svelte';
import Capabilities from './diagrams/Capabilities.svelte';
import Claim from './diagrams/Claim.svelte';
import Cluster from './diagrams/Cluster.svelte';
import ConfigOutside from './diagrams/ConfigOutside.svelte';
import CrdKind from './diagrams/CrdKind.svelte';
import CronSchedule from './diagrams/CronSchedule.svelte';
import Dns from './diagrams/Dns.svelte';
import EnvOrFile from './diagrams/EnvOrFile.svelte';
import HelmHistory from './diagrams/HelmHistory.svelte';
import HelmRelease from './diagrams/HelmRelease.svelte';
import HelmValues from './diagrams/HelmValues.svelte';
import Hierarchy from './diagrams/Hierarchy.svelte';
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
import Namespaces from './diagrams/Namespaces.svelte';
import NetPolicy from './diagrams/NetPolicy.svelte';
import NodeSelector from './diagrams/NodeSelector.svelte';
import NoEndpoints from './diagrams/NoEndpoints.svelte';
import Parallel from './diagrams/Parallel.svelte';
import PodAnatomy from './diagrams/PodAnatomy.svelte';
import PodIdentity from './diagrams/PodIdentity.svelte';
import Ports from './diagrams/Ports.svelte';
import Readiness from './diagrams/Readiness.svelte';
import Reconcile from './diagrams/Reconcile.svelte';
import RoleGrant from './diagrams/RoleGrant.svelte';
import Rollback from './diagrams/Rollback.svelte';
import Rolling from './diagrams/Rolling.svelte';
import Scale from './diagrams/Scale.svelte';
import SecurityContext from './diagrams/SecurityContext.svelte';
import Service from './diagrams/Service.svelte';
import StatefulClaims from './diagrams/StatefulClaims.svelte';
import Strategy from './diagrams/Strategy.svelte';
import Stuck from './diagrams/Stuck.svelte';
import TwoWays from './diagrams/TwoWays.svelte';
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

export const decks: Record<string, Concept[]> = {
	'kubernetes-basics/introduction': [
		{
			title: 'A cluster is a team of machines',
			points: [
				'The control plane decides what runs where.',
				'Nodes run your containers. The kubelet on each node starts them.',
				'Everything goes through the API server. etcd stores the state.'
			],
			diagram: Cluster,
			steps: 2,
			alt: 'A control plane with API server, scheduler, controllers and etcd sends work to two nodes. Each node runs a kubelet and pods.'
		},
		{
			title: 'kubectl talks to the API server',
			points: [
				'Most kubectl commands become an HTTPS request.',
				'The API server checks who you are and what you may do.',
				'Your kubeconfig names the cluster and the user.'
			],
			diagram: Kubectl,
			steps: 2,
			alt: 'kubectl sends an HTTPS request to the API server, which reads etcd and answers with JSON.'
		},
		{
			title: 'You declare, controllers deliver',
			points: [
				'You describe the state you want, not the steps.',
				'Controllers compare it with what runs, in a loop.',
				'Delete a pod a controller owns, and a new pod replaces it.'
			],
			diagram: Reconcile,
			steps: 2,
			alt: 'Desired state says three replicas. A controller sees two running pods and creates a third.'
		},
		{
			title: 'Namespaces group objects',
			points: [
				'A namespace is a folder for objects.',
				'Names of pods, Services and Deployments are unique per namespace, not per cluster.',
				'Deleting a namespace deletes everything in it.'
			],
			diagram: Namespaces,
			steps: 1,
			alt: 'A cluster with the namespaces default, kube-system and shop. Both default and shop hold a pod named web.'
		}
	],
	'kubernetes-basics/first-steps': [
		{
			title: 'A pod wraps containers',
			points: [
				'Most pods run one container.',
				'Containers in a pod share one IP address and their volumes.',
				'A controller replaces lost pods. The kubelet restarts crashed containers.'
			],
			diagram: PodAnatomy,
			steps: 2,
			alt: 'A pod with one IP address holds an app container and a sidecar. They talk over localhost and share a volume.'
		},
		{
			title: 'Two ways to create a pod',
			points: [
				'kubectl run is quick for a test.',
				'A YAML manifest can be reviewed, versioned and applied again.',
				'kubectl apply compares the file with the cluster and changes only the difference.'
			],
			diagram: TwoWays,
			steps: 2,
			alt: 'kubectl run creates a pod directly. A YAML file applied with kubectl apply creates the same pod.'
		},
		{
			title: 'Labels and selectors',
			points: [
				'Labels are key=value tags you choose.',
				'A selector finds every object with matching labels.',
				'Services and Deployments find their pods this way.'
			],
			diagram: Labels,
			steps: 2,
			alt: 'Five pods labelled app=web or app=db. The selector app=web picks the three web pods.'
		},
		{
			title: 'Requests and limits',
			points: [
				'A request reserves CPU and memory on a node. The scheduler uses it.',
				'A limit caps what the container may use.',
				'Above the memory limit, the container is killed: OOMKilled.'
			],
			diagram: Limits,
			steps: 2,
			alt: 'A memory bar with a request of 256Mi and a limit of 512Mi. Usage grows past the limit and the container is killed.'
		}
	],
	'kubernetes-basics/deploy-and-scale': [
		{
			title: 'Deployment, ReplicaSet, pods',
			points: [
				'You manage the Deployment.',
				'It creates a ReplicaSet, which keeps the number of pods.',
				'Pod names start with the ReplicaSet name.'
			],
			diagram: Hierarchy,
			steps: 2,
			alt: 'A Deployment owns a ReplicaSet, which owns three pods.'
		},
		{
			title: 'Scaling',
			points: [
				'Set replicas in the manifest or run kubectl scale.',
				'The ReplicaSet adds or removes pods until the count matches.',
				'Every new pod is a copy of the same template.'
			],
			diagram: Scale,
			steps: 1,
			alt: 'A Deployment goes from three to five replicas. Two new pods appear.'
		},
		{
			title: 'Rolling updates',
			points: [
				'A new image means a new ReplicaSet.',
				'New pods start and old ones stop, step by step.',
				'maxSurge and maxUnavailable set the pace.'
			],
			diagram: Rolling,
			steps: 3,
			alt: 'Pods of ReplicaSet v1 are replaced one at a time by pods of ReplicaSet v2.'
		},
		{
			title: 'Rollbacks',
			points: [
				'Every rollout is a revision.',
				'kubectl rollout history lists them.',
				'kubectl rollout undo goes back to the previous one.'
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
				'A pod gets a new IP address when it is replaced.',
				'A Service has a fixed IP address and a DNS name.',
				'It spreads traffic over the pods its selector matches.'
			],
			diagram: Service,
			steps: 1,
			alt: 'A client sends traffic to a Service, which spreads it over three pods. One pod is replaced and gets a new IP; the Service IP stays.'
		},
		{
			title: 'port and targetPort',
			points: [
				'port is where the Service listens.',
				'targetPort is where the container listens.',
				'They may differ: 80 outside, 8080 inside.'
			],
			diagram: Ports,
			steps: 1,
			alt: 'A client calls the Service on port 80. The Service forwards to the container on port 8080.'
		},
		{
			title: 'Services have DNS names',
			points: [
				'In the same namespace, the short name works.',
				'From another namespace, add the namespace.',
				'CoreDNS in the cluster answers these names.'
			],
			diagram: Dns,
			steps: 1,
			alt: 'The name web.shop.svc.cluster.local split into Service, namespace, the word svc and the cluster domain.'
		},
		{
			title: 'Ingress: traffic from outside',
			points: [
				'An Ingress routes HTTP by host name and path.',
				'An ingress controller does the routing. The Ingress object is its configuration.',
				'One entry point serves many Services.'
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
	]
};
