// Theory slides per module: a title, up to three points and a diagram that builds up in steps.
// Keyed by module ID (`<course>/<module>`). A module without a deck gets its
// opener and hands-on slides only.
import type { Component } from 'svelte';
import Accounts from './diagrams/Accounts.svelte';
import AddonCrash from './diagrams/AddonCrash.svelte';
import AntiAffinity from './diagrams/AntiAffinity.svelte';
import ApiRemoved from './diagrams/ApiRemoved.svelte';
import ApiResources from './diagrams/ApiResources.svelte';
import ApiVersion from './diagrams/ApiVersion.svelte';
import AppArmorRule from './diagrams/AppArmorRule.svelte';
import AuditLog from './diagrams/AuditLog.svelte';
import Base64 from './diagrams/Base64.svelte';
import BelowKubectl from './diagrams/BelowKubectl.svelte';
import BuildLayers from './diagrams/BuildLayers.svelte';
import BuildOrder from './diagrams/BuildOrder.svelte';
import Capabilities from './diagrams/Capabilities.svelte';
import Checksum from './diagrams/Checksum.svelte';
import Claim from './diagrams/Claim.svelte';
import ClassProvision from './diagrams/ClassProvision.svelte';
import Cluster from './diagrams/Cluster.svelte';
import CniPlug from './diagrams/CniPlug.svelte';
import ConfigOutside from './diagrams/ConfigOutside.svelte';
import CrdKind from './diagrams/CrdKind.svelte';
import CronSchedule from './diagrams/CronSchedule.svelte';
import CrossNamespace from './diagrams/CrossNamespace.svelte';
import CsiAdapter from './diagrams/CsiAdapter.svelte';
import Datastore from './diagrams/Datastore.svelte';
import DefaultClass from './diagrams/DefaultClass.svelte';
import DefaultDeny from './diagrams/DefaultDeny.svelte';
import Dns from './diagrams/Dns.svelte';
import DressCode from './diagrams/DressCode.svelte';
import EncryptAtRest from './diagrams/EncryptAtRest.svelte';
import EnvOrFile from './diagrams/EnvOrFile.svelte';
import EtcdRestore from './diagrams/EtcdRestore.svelte';
import FalcoAlarm from './diagrams/FalcoAlarm.svelte';
import FileModes from './diagrams/FileModes.svelte';
import FixLoop from './diagrams/FixLoop.svelte';
import GatewayRoles from './diagrams/GatewayRoles.svelte';
import HelmHistory from './diagrams/HelmHistory.svelte';
import HelmRelease from './diagrams/HelmRelease.svelte';
import HelmValues from './diagrams/HelmValues.svelte';
import Hierarchy from './diagrams/Hierarchy.svelte';
import HpaScale from './diagrams/HpaScale.svelte';
import HpaUnknown from './diagrams/HpaUnknown.svelte';
import ImageDoorman from './diagrams/ImageDoorman.svelte';
import ImageToContainer from './diagrams/ImageToContainer.svelte';
import Ingress from './diagrams/Ingress.svelte';
import InitFail from './diagrams/InitFail.svelte';
import InitSidecar from './diagrams/InitSidecar.svelte';
import JobHistory from './diagrams/JobHistory.svelte';
import JobRun from './diagrams/JobRun.svelte';
import KubeBench from './diagrams/KubeBench.svelte';
import KubeconfigLists from './diagrams/KubeconfigLists.svelte';
import Kubectl from './diagrams/Kubectl.svelte';
import KustomizeGenerator from './diagrams/KustomizeGenerator.svelte';
import KustomizeOverlay from './diagrams/KustomizeOverlay.svelte';
import KustomizePatch from './diagrams/KustomizePatch.svelte';
import Labels from './diagrams/Labels.svelte';
import LeastPrivilege from './diagrams/LeastPrivilege.svelte';
import Limits from './diagrams/Limits.svelte';
import LogsExec from './diagrams/LogsExec.svelte';
import ManifestScan from './diagrams/ManifestScan.svelte';
import MetadataBlock from './diagrams/MetadataBlock.svelte';
import Namespaces from './diagrams/Namespaces.svelte';
import NetPolicy from './diagrams/NetPolicy.svelte';
import NoEndpoints from './diagrams/NoEndpoints.svelte';
import NodeDoors from './diagrams/NodeDoors.svelte';
import NodeRefuses from './diagrams/NodeRefuses.svelte';
import NodeSelector from './diagrams/NodeSelector.svelte';
import Parallel from './diagrams/Parallel.svelte';
import PathTree from './diagrams/PathTree.svelte';
import PdbDrain from './diagrams/PdbDrain.svelte';
import PodAnatomy from './diagrams/PodAnatomy.svelte';
import PodIdentity from './diagrams/PodIdentity.svelte';
import Ports from './diagrams/Ports.svelte';
import Preempt from './diagrams/Preempt.svelte';
import ProcSignals from './diagrams/ProcSignals.svelte';
import ProcessToPod from './diagrams/ProcessToPod.svelte';
import Readiness from './diagrams/Readiness.svelte';
import ReclaimBinding from './diagrams/ReclaimBinding.svelte';
import Reconcile from './diagrams/Reconcile.svelte';
import RegistryPush from './diagrams/RegistryPush.svelte';
import RoleGrant from './diagrams/RoleGrant.svelte';
import Rollback from './diagrams/Rollback.svelte';
import Rolling from './diagrams/Rolling.svelte';
import Sandbox from './diagrams/Sandbox.svelte';
import Sbom from './diagrams/Sbom.svelte';
import Scale from './diagrams/Scale.svelte';
import SealedBox from './diagrams/SealedBox.svelte';
import SecurityContext from './diagrams/SecurityContext.svelte';
import Service from './diagrams/Service.svelte';
import ShellPipe from './diagrams/ShellPipe.svelte';
import SignedCard from './diagrams/SignedCard.svelte';
import SmallImage from './diagrams/SmallImage.svelte';
import StatefulClaims from './diagrams/StatefulClaims.svelte';
import StaticPod from './diagrams/StaticPod.svelte';
import Strategy from './diagrams/Strategy.svelte';
import Stuck from './diagrams/Stuck.svelte';
import SyscallFilter from './diagrams/SyscallFilter.svelte';
import TlsDoor from './diagrams/TlsDoor.svelte';
import TokenLeak from './diagrams/TokenLeak.svelte';
import TopUsage from './diagrams/TopUsage.svelte';
import TwoGates from './diagrams/TwoGates.svelte';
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

export { selfStudy } from './self-study.ts';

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
				'A pod passes three stations, like a parcel. First the API server: a LimitRange, a namespace rule, can reject it.',
				'Then the scheduler: Pending means no node has room for its memory request.',
				'Last the kubelet on the node: ImagePullBackOff, the image cannot be pulled.'
			],
			diagram: Stuck,
			steps: 3,
			alt: 'The API server, the scheduler and the kubelet in a row. Each can fail: Forbidden at the API server, Pending with FailedScheduling at the scheduler, ImagePullBackOff at the kubelet.'
		},
		{
			title: 'When an init container fails',
			points: [
				'Init containers are the prep cooks: they run first, and the app starts only when all succeed.',
				'A failing one shows as Init:Error or Init:CrashLoopBackOff.',
				'`kubectl logs` with `-c <name>` reads one container, init containers too.'
			],
			diagram: InitFail,
			steps: 2,
			alt: 'The init container setup fails with exit code 1, the app container waits in PodInitializing and the pod shows Init:CrashLoopBackOff. kubectl logs web -c setup prints the error.'
		},
		{
			title: 'A Service without endpoints',
			points: [
				'Endpoints are the pods behind a Service. With none, the hotline rings and nobody answers.',
				'Only ready pods that match the selector count. Compare it with `kubectl get pods --show-labels`.',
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
				'A container restarts with clean files. A volume is a drawer outside it.',
				'The pod lists volumes. Each container mounts them at a path with volumeMounts. emptyDir lives as long as the pod.',
				'hostPath mounts a file or folder of the node into the pod.'
			],
			diagram: Volumes,
			steps: 2,
			alt: 'A container mounts an emptyDir volume at /cache and the node directory /var/log through hostPath at /logs. The emptyDir is deleted with the pod; /var/log outlives it.'
		},
		{
			title: 'Claim storage with a PVC',
			points: [
				'Like booking a hotel room: a PersistentVolumeClaim (PVC) asks for a size and access mode.',
				'It binds to a fitting PersistentVolume (PV), made by hand or by a StorageClass like local-path.',
				'A pod names the claim under volumes. Until then, local-path leaves it Pending.'
			],
			diagram: Claim,
			steps: 2,
			alt: 'In the namespace shop, a pod uses the claim data for 1Gi ReadWriteOnce. The StorageClass local-path creates a cluster-wide PV, and the claim is Bound to it.'
		},
		{
			title: 'One claim per StatefulSet pod',
			points: [
				'A StatefulSet runs pods with fixed names, db-0 and db-1. Each gets its own claim, like a named locker.',
				'volumeClaimTemplates create the claims: data-db-0 for db-0.',
				'A replaced db-0 gets data-db-0 back, data included. The template cannot change later.'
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
				'The default, RollingUpdate, swaps pods one by one, so old and new run side by side.',
				'Recreate closes the shop to refit it: all old pods stop, then the new ones start.',
				'Use it when two versions must never run together. Expect a short downtime.'
			],
			diagram: Strategy,
			steps: 1,
			alt: 'Two timelines. With RollingUpdate, v1 and v2 overlap for a while. With Recreate, v1 stops before v2 starts, and nothing runs in between.'
		},
		{
			title: 'Init containers and sidecars',
			points: [
				'Init containers are the prep cooks: they finish before the app containers start, for example once a database answers.',
				'A sidecar is a second container in the pod, running the whole time.',
				"It can read the app's logs through a shared volume."
			],
			diagram: InitSidecar,
			steps: 2,
			alt: 'A timeline of one pod. The init container waits for the database and exits. Then the app container and a sidecar run side by side and share a volume.'
		},
		{
			title: 'Readiness probes',
			points: [
				'A readiness probe is the open sign on the door. Until it lights up, the Service sends no traffic.',
				'The kubelet, the agent on each node, checks every periodSeconds, for example with tcpSocket on port 80.',
				'A failing readiness probe never restarts the container.'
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
				'A Deployment keeps an app running forever. A Job is a task with an end, like a wash cycle.',
				'Exit code 0 means success: the Job is Complete. Its pod stays for the logs.',
				'restartPolicy must be Never or OnFailure, not Always.'
			],
			diagram: JobRun,
			steps: 2,
			alt: 'The Job report creates a pod that runs and exits with code 0, so the Job is Complete. The pod stays, and kubectl logs job/report shows its output.'
		},
		{
			title: 'Completions and parallelism',
			points: [
				'Think of checkout lanes. completions is how many customers to serve, parallelism how many lanes are open.',
				'completions: 6 and parallelism: 2 run two pods at a time, in three rounds.',
				'Unset, both are 1. `kubectl create job` has no flags for them: write YAML.'
			],
			diagram: Parallel,
			steps: 3,
			alt: 'A Job with completions 6 and parallelism 2 runs two pods at a time, in three rounds. After six pods succeed, the Job is Complete.'
		},
		{
			title: 'CronJobs run Jobs on a schedule',
			points: [
				'A CronJob is an alarm clock: each time its schedule matches, it creates a Job.',
				'Five fields: minute, hour, day of month, month, weekday. * means every.',
				'Weekday 0 is Sunday. `0 9 * * 1-5` is 09:00 Monday to Friday, UTC in the lab.'
			],
			diagram: CronSchedule,
			steps: 2,
			alt: 'The schedule 30 6 * * 0 split into minute, hour, day of month, month and day of week means every Sunday at 06:30. Below it, */10 * * * * runs every 10 minutes and 0 9-17 * * * every hour from 09:00 to 17:00.'
		},
		{
			title: 'A CronJob keeps a short history',
			points: [
				'Each run leaves a finished Job and its pod behind. The CronJob tidies up the old ones.',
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
				'Like the settings of a phone app: you change them without installing a new app.',
				'A ConfigMap holds settings as key-value pairs. A Secret holds passwords and tokens.',
				'`kubectl create configmap` and `kubectl create secret generic` take `--from-literal=key=value`.'
			],
			diagram: ConfigOutside,
			steps: 2,
			alt: 'The image shop:2.1, a ConfigMap with LOG_LEVEL and a Secret with DB_PASSWORD all feed one pod. The settings can change while the image stays the same.'
		},
		{
			title: 'Into the pod: env variables or files',
			points: [
				'A pod reads them two ways: as env variables, or as files from a volume.',
				'As files: a volume of type configMap or secret, mounted in the container. Each key becomes a file.',
				'Files update after a short delay. Env variables need a restart.'
			],
			diagram: EnvOrFile,
			steps: 2,
			alt: 'The ConfigMap shop holds theme and lang. The container gets THEME=dark as an env variable, and a volume gives it the files /etc/shop/theme and /etc/shop/lang.'
		},
		{
			title: 'Secrets are only encoded',
			points: [
				'Base64 is like Morse code on a postcard: anyone who knows the code reads it.',
				'Secret values are stored that way. Anyone who may read the Secret can decode it with `base64 -d`.',
				'Mounted in a pod, the files hold the decoded value.'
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
				'A ServiceAccount is a staff badge for a pod. The pod shows it to the API server.',
				'Every namespace has one named default. spec.serviceAccountName picks another.',
				'RBAC rules say which doors the badge opens. Give each workload only what it needs.'
			],
			diagram: PodIdentity,
			steps: 2,
			alt: 'A pod uses the ServiceAccount builder and gets its short-lived token at /var/run/secrets/kubernetes.io/serviceaccount/token. The pod sends the token to the API server, which checks RBAC.'
		},
		{
			title: 'Run containers with fewer rights',
			points: [
				'Many images run as root, the admin of the container. A securityContext picks a normal user instead.',
				'runAsUser sets the UID, like 101. `id -u` shows it. runAsNonRoot refuses to start a root container.',
				'readOnlyRootFilesystem blocks writes outside mounted volumes.'
			],
			diagram: SecurityContext,
			steps: 3,
			alt: 'Without a securityContext, id -u prints 0. With runAsUser: 1000 it prints 1000, runAsNonRoot: true stops a container that would run as root, and readOnlyRootFilesystem: true makes a write to / fail.'
		},
		{
			title: 'Capabilities: root in small pieces',
			points: [
				'Root holds every key on the ring. Linux splits them into capabilities, like SYS_TIME for the clock.',
				"They sit in the container's securityContext: add grants more, drop removes.",
				'Safest: drop ALL, add back what the app needs. privileged: true hands over every key.'
			],
			diagram: Capabilities,
			steps: 2,
			alt: 'A container starts with default capabilities such as CHOWN and NET_BIND_SERVICE, but not NET_ADMIN or SYS_ADMIN. drop ALL removes them all, and add NET_BIND_SERVICE grants back only that one.'
		},
		{
			title: 'NetworkPolicy: who may connect to a pod',
			points: [
				'Without a policy, every pod accepts traffic from every pod.',
				'A NetworkPolicy gives the pods its podSelector picks a guest list: only traffic its rules allow gets in.',
				'A rule lets in who matches from, by label, on the ports it lists.'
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
				'A chart is a package of templates, like an app in an app store. Installing it creates a release.',
				'`helm ls -n shop` lists the releases of a namespace.',
				'Every install, upgrade and rollback adds a revision. Helm stores each one as a Secret.'
			],
			diagram: HelmRelease,
			steps: 2,
			alt: 'The chart podinfo is installed as the release web in the namespace shop. Revisions 1 to 3 follow each other, each stored as a Secret, and helm list shows web at revision 3, deployed.'
		},
		{
			title: 'Values and upgrades',
			points: [
				'values.yaml holds the chart defaults, like the factory settings of an app.',
				'--set or -f overrides them for your release. `helm get values` shows yours.',
				'An upgrade with new --set values starts again from the defaults. --reuse-values keeps yours.'
			],
			diagram: HelmValues,
			steps: 2,
			alt: 'The chart defaults set replicaCount 1. helm install with --set replicaCount=3 gives revision 1 with 3 replicas. helm upgrade with only --set image.tag=6.17.0 gives revision 2 with 1 replica again.'
		},
		{
			title: 'History and rollback',
			points: [
				'helm history lists every revision with its status and description. A failed upgrade keeps its error there.',
				'helm rollback copies an old revision into a new one, like saving an old document version as the newest.',
				'Helm never rewrites old revisions.'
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
				'Like a base recipe with notes per guest: the base holds what every environment shares.',
				'An overlay is a folder with its own kustomization.yaml. It lists the base under resources and sets only what differs.',
				'`kubectl kustomize` prints the result. `kubectl apply -k` applies it.'
			],
			diagram: KustomizeOverlay,
			steps: 2,
			alt: 'A base folder holds a Deployment, a Service and a kustomization.yaml. The overlays dev and prod point at it and set a name prefix and a namespace. kubectl apply -k creates dev-web and prod-web.'
		},
		{
			title: 'Patches from an overlay',
			points: [
				'A patch is a correction slip in a small file, listed under patches. It finds its target by kind and name.',
				'It holds only the changed fields. For a container, it names the container too.',
				'The base stays the same.'
			],
			diagram: KustomizePatch,
			steps: 2,
			alt: 'The base Deployment web has 2 replicas. A patch in the prod overlay sets 4 replicas. The merged prod result has 4 replicas and keeps the image from the base.'
		},
		{
			title: 'Generated ConfigMaps roll out pods',
			points: [
				'configMapGenerator builds a ConfigMap from files or literals.',
				'Kustomize adds a hash of the content to the name, like a version stamp, and updates every reference.',
				'New content, new name: the pod template changes and the pods roll out.'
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
				'Every manifest starts with apiVersion: a group and a version, like apps/v1.',
				'Core kinds like Pod and Service have no group, only a version: v1.',
				'Versions mature: v1alpha1, then v1beta1, then stable v1.'
			],
			diagram: ApiVersion,
			steps: 2,
			alt: 'apiVersion apps/v1 splits into the group apps and the version v1. Core kinds use v1 alone. Versions move from v1alpha1 to v1beta1 to v1.'
		},
		{
			title: 'Ask the cluster',
			points: [
				'Do not guess an apiVersion. Ask the cluster that will run the manifest.',
				'`kubectl api-resources` lists every kind. Its APIVERSION column is what your manifest needs.',
				'`kubectl explain` shows the group, version and fields of one kind.'
			],
			diagram: ApiResources,
			steps: 2,
			alt: 'kubectl api-resources lists pods, deployments and roles with their API versions, and the APIVERSION column is highlighted. kubectl explain deployment shows the group apps, the kind Deployment, the version v1 and the top fields.'
		},
		{
			title: 'Removed versions break old manifests',
			points: [
				'A new cluster may refuse an old apiVersion, like a plug that no longer fits the socket.',
				'Beta versions disappear a few releases after stable. `kubectl apply` then fails: no matches for kind.',
				'Change the apiVersion, then check renamed fields with `kubectl explain`.'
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
				'A Role lists verbs on resources: get and list on pods. Core kinds use `apiGroups: [""]`.',
				'A RoleBinding hands that list to a badge: a user, group or ServiceAccount.',
				'Both live in a namespace, so the rights end there. `kubectl auth can-i` checks them.'
			],
			diagram: RoleGrant,
			steps: 2,
			alt: 'In the namespace shop, a RoleBinding links the ServiceAccount monitor to the Role read-pods, which allows get and list on pods. monitor may list pods in shop, but not in dev.'
		},
		{
			title: 'CRDs extend the API',
			points: [
				'Like a plugin: a CustomResourceDefinition (CRD) adds a new kind to the API, such as IngressRoute.',
				'`kubectl get crds` lists them, cluster-wide. kubectl works on their kinds like on Pods.',
				'A controller watches the new objects and gives them their behavior.'
			],
			diagram: CrdKind,
			steps: 2,
			alt: 'The API server serves Pod, Service and Deployment. The CRD ingressroutes.traefik.io adds the kind IngressRoute, and the Traefik controller watches it.'
		},
		{
			title: 'nodeSelector picks nodes by label',
			points: [
				'Nodes carry labels too. `kubectl get nodes --show-labels` lists them.',
				'A nodeSelector in the pod spec is a job ad: only a node with all the listed labels gets the pod.',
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
				'Files sit in one tree, like folders in folders. The top is /.',
				'An absolute path starts at /. A relative path starts where you are: pwd prints that.',
				'`cd` moves you. `cd ..` goes up one level, and ~ is your home folder.'
			],
			diagram: PathTree,
			steps: 3,
			alt: 'A tree from / holds etc, home, root and tmp, and pwd prints /root. From there, notes.txt is /root/app/notes.txt as an absolute path, app/notes.txt as a relative path and ~/app/notes.txt through the home directory.'
		},
		{
			title: 'Pipes join small tools',
			points: [
				'A pipe | is an assembly line: the output of one command becomes the input of the next.',
				'grep keeps matching lines and awk picks fields. sort groups equal lines, then uniq -c counts them.',
				'> writes the result to a file.'
			],
			diagram: ShellPipe,
			steps: 3,
			alt: 'grep ERROR app.log keeps three error lines, and awk prints their third field. sort puts equal names next to each other, and uniq -c counts them: 1 auth, 2 db.'
		},
		{
			title: 'Permissions and ownership',
			points: [
				'Each file has an owner, a group of users and a mode: who may read (r), write (w) and run (x) it.',
				'The mode is three sets of rwx: owner, group, others.',
				'chmod 750 or chmod o-rwx sets the mode. chown user:group sets the owner.'
			],
			diagram: FileModes,
			steps: 3,
			alt: 'ls -l shows run.sh with the owner anna, the group dev and the mode -rwxr-x---: rwx for the owner, r-x for the group and nothing for others, 750 in octal. chmod 750, chmod o-r and chown anna:dev change mode and ownership, and on a directory r lists the content and x lets you enter.'
		},
		{
			title: 'Processes, signals and ports',
			points: [
				'A running program is a process with a number, its PID. pgrep finds it.',
				'kill sends a signal: TERM can be ignored, -KILL cannot. A trailing & runs a command in the background.',
				'A port is a numbered door. ss -tlnp shows who listens.'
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
				'An image is a read-only template, like a cookie cutter. A container is one cookie from it.',
				'-d runs it in the background. -p 8080:80 publishes your port 8080 to port 80 inside.',
				'-e NAME=value sets an environment variable: a setting the app reads.'
			],
			diagram: ImageToContainer,
			steps: 2,
			alt: 'podman run turns the read-only image nginx:1.29-alpine into the container demo with its own writable layer. -d runs it in the background, and -p 8080:80 forwards host port 8080 to port 80 in the container, so curl localhost:8080 reaches nginx.'
		},
		{
			title: 'Look inside a running container',
			points: [
				"podman logs reads the container's diary: everything its main process printed.",
				'podman exec runs a second command inside. -it with sh gives you a shell there.',
				'A container stops when its main process ends. `sleep infinity` keeps an idle one running.'
			],
			diagram: LogsExec,
			steps: 2,
			alt: 'The container demo runs nginx as its main process, and podman logs demo shows what nginx prints. podman exec -it demo sh starts a shell as a second process in the same container; exit leaves it and the container keeps running.'
		},
		{
			title: 'Keep data, connect containers',
			points: [
				"A container's own files go when you remove it. A volume is like a USB stick that stays.",
				'-v name:/path plugs it in at /path. Add :ro to plug it in read-only.',
				'On a network you create, containers find each other by name.'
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
				'A Containerfile is a layer cake recipe. FROM picks the bottom layer, RUN and COPY add layers on top.',
				'`podman build -t name:tag .` bakes the folder `.`. The tag labels a version.',
				'COPY only sees files in that folder. Podman calls the image localhost/name:tag.'
			],
			diagram: BuildLayers,
			steps: 2,
			alt: 'A Containerfile with FROM alpine:3.22, RUN, COPY and CMD. podman build -t check:1.0 . turns it into the image localhost/check:1.0 with the alpine layer at the bottom, a RUN layer and a COPY layer on top, while CMD adds no layer.'
		},
		{
			title: 'Small images without root',
			points: [
				'scratch is an empty image: no shell, no libraries. A static binary needs neither, so it runs there alone.',
				'With no shell, write commands as JSON lists: ["/app", "-v"].',
				'USER 10001 runs the app as a normal user instead of root, the all-powerful admin.'
			],
			diagram: SmallImage,
			steps: 2,
			alt: 'debian:13-slim holds libraries and a shell with apt under the app, alpine:3.22 holds busybox and apk, and scratch holds only a static app. USER 10001 runs the app without root, and podman run --health-cmd adds a check that podman ps shows as healthy.'
		},
		{
			title: 'Share images through a registry',
			points: [
				'A registry is a warehouse for images. It runs as a container itself.',
				'The first part of the name says which registry: localhost:5000/web:2.1 lives on port 5000 of your machine.',
				'podman tag adds that name, nothing is copied. podman push uploads, podman pull downloads.'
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
				"A HorizontalPodAutoscaler (HPA) is a thermostat for replicas: it reads CPU use and changes a Deployment's replicas.",
				'Utilization is a percentage of the CPU request. 50% of a 100m request is 50m.',
				'It stays between minReplicas and maxReplicas.'
			],
			diagram: HpaScale,
			steps: 2,
			alt: 'metrics-server reads the CPU use of the two pods of the Deployment web: 90m each, with a request of 100m. The HPA web with averageUtilization 50 computes 90% and scales the Deployment to 4 replicas, within 1 to 5, so each pod uses about 45m.'
		},
		{
			title: 'Why an HPA shows <unknown>',
			points: [
				'A percentage needs something to divide by: every container needs a CPU request.',
				'New pods have no metrics yet. Wait a minute before you worry.',
				'`kubectl describe hpa` shows the reason under Conditions.'
			],
			diagram: HpaUnknown,
			steps: 2,
			alt: 'kubectl get hpa shows cpu: <unknown>/50% for the HPA web, and kubectl describe hpa shows ScalingActive False with FailedGetResourceMetric. The two causes: a container that requests memory but no CPU, or no metrics from metrics-server yet.'
		},
		{
			title: 'kubectl top shows live usage',
			points: [
				'Like the task manager on your laptop: `kubectl top pod` shows CPU and memory use per pod.',
				'`kubectl top node` does the same per node. --sort-by=cpu or memory puts the busiest first.',
				'metrics-server, a pod in kube-system, collects the numbers. The HPA reads them too.'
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
				'A StorageClass is a builder on call: its provisioner creates a PersistentVolume whenever a claim asks.',
				'A PVC asks for a class by name in storageClassName.',
				'k3s ships the class local-path, provisioner rancher.io/local-path. It makes a directory on the node.'
			],
			diagram: ClassProvision,
			steps: 2,
			alt: 'The pod app uses the PVC data, which names the class local-path. The StorageClass local-path names the provisioner rancher.io/local-path, which creates a 1Gi PersistentVolume as a directory on the node kubelab, and the claim is Bound to it.'
		},
		{
			title: 'Binding mode and reclaim policy',
			points: [
				'Immediate creates the volume at once. WaitForFirstConsumer waits for the first pod that uses the claim.',
				'Then the scheduler picks the node and the volume is made there. Until then, the claim is Pending.',
				'reclaimPolicy Delete removes the volume with its claim. Retain keeps it.'
			],
			diagram: ReclaimBinding,
			steps: 2,
			alt: 'A StorageClass with reclaimPolicy Retain and volumeBindingMode WaitForFirstConsumer. The claim stays Pending until a pod is scheduled, then binds to a new PV on that node. After the claim is deleted, the PV is Released and keeps its data.'
		},
		{
			title: 'The default StorageClass',
			points: [
				'A PVC without storageClassName gets the default class, marked (default) in `kubectl get storageclass`.',
				'The annotation storageclass.kubernetes.io/is-default-class: "true" makes a class the default.',
				'Keep exactly one: set the old default to "false".'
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
				'Every pod reaches every pod by IP, across namespaces. Test the IP first, with nc.',
				'IP fails? A NetworkPolicy, the guest list, may not match. Check its labels.',
				'Name fails? DNS, or an egress rule that blocks port 53. Service fails? Check its targetPort.'
			],
			diagram: CrossNamespace,
			steps: 2,
			alt: 'The pod client in the namespace frontend connects to the pod api in backend at 10.42.0.17:8080, found with kubectl get pod -o wide and tested with nc from client. A NetworkPolicy around api then denies the connection.'
		},
		{
			title: 'The Gateway API in three objects',
			points: [
				'The GatewayClass names the controller, here Traefik. It already exists.',
				'You create a Gateway, which opens a listener: a protocol on a port the controller serves.',
				'And an HTTPRoute, which attaches to the Gateway in parentRefs and sends hostnames to Services.'
			],
			diagram: GatewayRoles,
			steps: 2,
			alt: 'The GatewayClass traefik is cluster-wide. The Gateway edge refers to it with gatewayClassName and opens an HTTP listener, and the HTTPRoute shop attaches to edge and sends requests for shop.example to the Service web.'
		},
		{
			title: 'A broken add-on hits every namespace',
			points: [
				'Add-ons like CoreDNS, Traefik and metrics-server are ordinary pods in kube-system.',
				'Like a blown fuse in the basement: if CoreDNS fails, every namespace loses name lookups.',
				'`kubectl logs --previous` shows why the last container crashed.'
			],
			diagram: AddonCrash,
			steps: 2,
			alt: 'Pods in the namespaces shop, blog and ci send DNS queries to the Service kube-dns at 10.43.0.10 in kube-system, whose pod coredns reads the ConfigMap coredns and is in CrashLoopBackOff. kubectl get pods and kubectl logs --previous in kube-system find the cause.'
		},
		{
			title: 'Why a node refuses new pods',
			points: [
				'A cordoned node takes no new pods, like a closed checkout. Running pods stay.',
				'A NoSchedule taint lets in only pods with a matching toleration.',
				'`kubectl describe node` shows Unschedulable and Taints. `kubectl uncordon` reopens it, `kubectl taint` with a trailing dash removes a taint.'
			],
			diagram: NodeRefuses,
			steps: 2,
			alt: 'The pod web stays Pending because the node kubelab refuses it, for one of three reasons: a cordon (Unschedulable: true), the taint dedicated=gpu:NoSchedule, or the condition DiskPressure True. kubectl describe pod and kubectl describe node show which one applies.'
		}
	],
	'kubernetes-advanced/scheduling': [
		{
			title: 'A disruption budget slows a drain down',
			points: [
				'Draining a node empties it for maintenance: its pods start again on other nodes.',
				'A PodDisruptionBudget (PDB) is a crew rule: how many pods must stay, or how many may leave.',
				'`kubectl get pdb` shows how many may leave now. A crash does not ask.'
			],
			diagram: PdbDrain,
			steps: 2,
			alt: 'A PodDisruptionBudget asks for two of three web pods. node-1 is drained: web-1 leaves and web-4 starts on node-2, while web-2 waits. Once web-4 is ready, web-2 leaves too and node-1 is empty.'
		},
		{
			title: 'Priority decides who gets a place',
			points: [
				'Think of an overbooked flight: passengers with the highest status keep their seats.',
				'A PriorityClass gives a status a number. A pod names its class, or has 0.',
				'On a full node, a pod with a higher number pushes lower ones out. That is preemption.'
			],
			diagram: Preempt,
			steps: 2,
			alt: 'A node is full with three batch pods of priority 0. The pod pay with priority 1000 waits. The scheduler evicts batch-3, pay takes its place, and batch-3 waits.'
		},
		{
			title: 'Anti-affinity keeps pods apart',
			points: [
				'Like seating rivals at different tables: a pod avoids nodes that already run pods with a certain label.',
				'required is a must: no free node, no start. preferred is a wish.',
				'`topologyKey` says what counts as a table, such as a node or a zone.'
			],
			diagram: AntiAffinity,
			steps: 2,
			alt: 'With a required rule and one node, web-1 runs and web-2 and web-3 stay Pending. With a preferred rule, all three share the one node, and three nodes would get one pod each.'
		}
	],
	'kubernetes-advanced/pro': [
		{
			title: 'Find faults like a detective',
			points: [
				'`kubectl get` shows what is not ready. `kubectl describe` shows why, in the events at the end.',
				'Compare what is there with what the task asks for, one object at a time.',
				'Fix one thing, then look again. A fix often uncovers the next fault.'
			],
			diagram: FixLoop,
			steps: 2,
			alt: 'A loop of three steps: kubectl get, kubectl describe, fix one thing, then look again. The first round repairs the deployment web and its service, the second the pending claim data.'
		},
		{
			title: 'Build an app from the ground up',
			points: [
				'Like a house, start with the foundation: ConfigMaps, Secrets and claims. Then the database, then the web app.',
				'Parts find each other by Service name, like db on port 5432.',
				'Lock up last: add the NetworkPolicy once everything talks.'
			],
			diagram: BuildOrder,
			steps: 3,
			alt: 'A ConfigMap, a Secret and a claim at the bottom carry the database with a Service named db. The web app above calls db on port 5432. At the end a NetworkPolicy around the database lets only the web app connect.'
		}
	],
	'cluster-administration/access': [
		{
			title: 'A certificate is an ID card',
			points: [
				'A client certificate is an ID card the cluster signs. CN is your name, O your group.',
				'You write the request, an admin approves, the cluster signs. Your private key stays with you.',
				'The card says who you are. RBAC says what you may do.'
			],
			diagram: SignedCard,
			steps: 3,
			alt: "On mia's laptop are a private key that stays there and a request with CN=mia. The request waits in the API until an admin approves it, the cluster CA signs it, and the certificate mia.crt comes back. A RoleBinding then lets mia read the namespace shop."
		},
		{
			title: 'A kubeconfig is an address book',
			points: [
				'It holds three lists: clusters (where to call), users (who calls) and contexts.',
				'A context joins a cluster, a user and a default namespace under one name.',
				'`kubectl config` edits the file. current-context is the one kubectl uses.'
			],
			diagram: KubeconfigLists,
			steps: 2,
			alt: 'A kubeconfig lists the cluster lab with its address and the user mia with a certificate and key. The context mia-at-lab joins both with the namespace shop. As the current context it decides where kubectl get pods goes.'
		}
	],
	'cluster-administration/node-runtime': [
		{
			title: 'What runs below kubectl',
			points: [
				'The API server is the front desk. Behind it, the kubelet on each node tells containerd to run containers.',
				'`crictl` talks to containerd directly, even when the front desk is closed.',
				'There, a pod is a sandbox: a fenced space its containers share.'
			],
			diagram: BelowKubectl,
			steps: 2,
			alt: 'kubectl calls the API server, which tells the kubelet on a node. The kubelet asks containerd to run the container web in a sandbox. crictl talks to containerd directly. When crictl stops web, the kubelet starts a new container in the same sandbox.'
		},
		{
			title: 'CNI plugs a pod into the network',
			points: [
				'A new pod needs a network cable. A CNI plugin plugs it into a bridge, a virtual switch, and gives it an IP.',
				'A config file on the node names the plugin for containerd.',
				'Each node has its own pod address range, the pod CIDR.'
			],
			diagram: CniPlug,
			steps: 2,
			alt: 'On node-2 with the pod CIDR 10.42.1.0/24, the pod db is connected to a bridge and has the address 10.42.1.7. containerd reads the CNI config file, and the plugin it names connects the new pod web to the bridge with the address 10.42.1.8.'
		},
		{
			title: 'A static pod comes from a file',
			points: [
				'Most pods are ordered at the API server. A static pod is a standing order: a file in a folder the kubelet watches.',
				'Add the file and the pod runs. Remove it and the pod stops.',
				'kubectl shows only a mirror of it.'
			],
			diagram: StaticPod,
			steps: 2,
			alt: 'The kubelet reads web.yaml from a folder on the node and runs the pod web. The API server shows a mirror of it. kubectl delete pod web-node-1 removes only the mirror, which returns, and web keeps running.'
		},
		{
			title: 'A CSI driver brings the storage',
			points: [
				'Kubernetes has no disks of its own. A CSI driver is the adapter to a storage system.',
				'A StorageClass names the driver as provisioner, and a claim names the class.',
				'If one link of that chain is missing, the claim stays Pending.'
			],
			diagram: CsiAdapter,
			steps: 2,
			alt: 'The pod app uses the claim data, which names the class fast. The StorageClass fast names the CSI driver disks.example.com as provisioner. The driver creates the volume on the storage system and mounts it into the pod, and the claim is Bound.'
		}
	],
	'cluster-administration/control-plane': [
		{
			title: "The datastore is the cluster's memory",
			points: [
				'Every object kubectl shows sits in one database: etcd on most clusters, SQLite in your k3s lab.',
				'A plain copy of a running database is like a photo of a moving train: blurred. Use its backup command.',
				'Then check that the copy holds your objects.'
			],
			diagram: Datastore,
			steps: 2,
			alt: 'The API server writes objects into a datastore in use, with Pod web-7 added just now. A plain copy of the file misses the newest change. The backup command copies all objects.'
		},
		{
			title: 'A restore goes back in time',
			points: [
				'Like loading a saved game: everything since the snapshot is gone.',
				'`etcdctl` saves a snapshot. `etcdutl` restores it into a new folder.',
				'etcd runs as a static pod. Its file says which folder etcd reads.'
			],
			diagram: EtcdRestore,
			steps: 2,
			alt: 'The static pod file etcd.yaml reads /var/lib/etcd, where the bad release 2.0 is stored. Yesterday’s snapshot.db is restored into the new folder /var/lib/etcd-new with release 1.4, and etcd.yaml then reads that folder.'
		}
	],
	'kubernetes-security/cluster-setup': [
		{
			title: 'Deny everything, then allow',
			points: [
				'A default-deny policy is a locked building: it picks every pod and lets nothing in or out.',
				'Then hand out keys. Policies only add: no rule takes back what another allows.',
				'A connection needs two: egress at the sender, ingress at the receiver. Remember DNS.'
			],
			diagram: DefaultDeny,
			steps: 2,
			alt: 'Without a policy, the pods web, api and db all reach each other. A default-deny policy on the namespace stops all traffic. Then egress and ingress rules allow web to api and api to db, plus egress to DNS.'
		},
		{
			title: 'One address leaks credentials',
			points: [
				"169.254.169.254 is the help desk of a cloud VM. On many clouds, it hands out the node's cloud credentials.",
				'Any pod can ask it.',
				'A NetworkPolicy has no "deny this one". Allow everything except that address.'
			],
			diagram: MetadataBlock,
			steps: 2,
			alt: 'A pod on a cloud VM reaches the metadata address 169.254.169.254 and gets the cloud credentials of the node. A NetworkPolicy that allows everything except that address blocks it, while DNS, Services and the internet still work.'
		},
		{
			title: 'TLS ends at the Ingress',
			points: [
				'HTTPS is a sealed letter. The Ingress controller opens it at the door and passes it on inside as plain HTTP.',
				'Its certificate and key sit in a Secret of type `kubernetes.io/tls`.',
				'The Ingress names that Secret under `tls`, per host.'
			],
			diagram: TlsDoor,
			steps: 2,
			alt: 'A browser calls an Ingress controller, which passes the request to the Service shop and its pod. A Secret of type kubernetes.io/tls with a certificate and a key is added to the Ingress, and the browser now connects with https, while the inside stays http.'
		},
		{
			title: 'A checksum is a fingerprint',
			points: [
				'Change one byte of a file, and its fingerprint looks completely different.',
				'`sha512sum` prints it. Compare it with the one the release published.',
				'Take that from the official site. Whoever swaps the file can swap a fingerprint next to it.'
			],
			diagram: Checksum,
			steps: 2,
			alt: 'Two downloaded files, kubectl and kubelet, each with its fingerprint. The one of kubectl is the same as the published one, so it stays. The one of kubelet is not, so it is deleted.'
		},
		{
			title: 'kube-bench inspects the cluster',
			points: [
				'The CIS Benchmark is a checklist of safe settings. kube-bench walks through it like a building inspector.',
				'Each check has an id like 1.2.5 and ends in PASS, FAIL or WARN.',
				'A FAIL comes with the fix. Change it, restart, inspect again.'
			],
			diagram: KubeBench,
			steps: 2,
			alt: 'kube-bench prints PASS for check 1.2.1, FAIL for 1.2.5 and WARN for 1.2.9. The remediation for 1.2.5 says which flag to set. After setting it and a restart, 1.2.5 is PASS.'
		}
	],
	'kubernetes-security/cluster-hardening': [
		{
			title: 'Every request passes two gates',
			points: [
				'Gate one checks your ID: who are you? A wrong ID means 401 Unauthorized.',
				'Gate two is RBAC: may you do this? No means 403 Forbidden.',
				'A visitor without ID can still pass gate one, as system:anonymous, unless you turn that off.'
			],
			diagram: TwoGates,
			steps: 2,
			alt: 'Three requests meet two gates before the API. mia lists pods and passes both. mia reads Secrets and stops at RBAC with 403 Forbidden. A request with a wrong ID stops at the first gate with 401 Unauthorized.'
		},
		{
			title: 'Least privilege: only the keys you need',
			points: [
				'cluster-admin is the master key. An app that opens two doors needs two keys.',
				'RBAC only adds rights. A small role next to a big one changes nothing: remove the big binding.',
				'`kubectl auth can-i` shows what an account may do.'
			],
			diagram: LeastPrivilege,
			steps: 2,
			alt: 'The ServiceAccount app has cluster-admin and opens every door: Pods, a ConfigMap, Secrets, Deployments and Nodes. A small Role added next to it changes nothing. Once cluster-admin is removed, only Pods and the ConfigMap stay open.'
		},
		{
			title: 'An unused token is a risk',
			points: [
				'Kubernetes puts a ServiceAccount token into every container: a staff badge in its pocket.',
				'A burglar who breaks in can show that badge to the API server.',
				'An app that never calls the API should not carry one.'
			],
			diagram: TokenLeak,
			steps: 2,
			alt: 'A container that never calls the API server holds a token. A burglar inside takes it and gets into the API server. Without a token in the container, the burglar is turned away.'
		}
	],
	'kubernetes-security/system-hardening': [
		{
			title: 'Every open port is a door',
			points: [
				'A program that listens on a port is a door into the node.',
				'If nobody uses it, remove the program and the systemd service that starts it.',
				'If only the node uses it, keep it, and let a firewall drop everyone else.'
			],
			diagram: NodeDoors,
			steps: 2,
			alt: 'A node listens on three ports. 6443 is the API server and stays open. The old remote tool on 4000 is removed. The agent on 9100 is only used by the node, so a firewall drops everyone else.'
		},
		{
			title: 'Accounts get only what they need',
			points: [
				'sudo lets a user act as root. The group sudo and the files in `/etc/sudoers.d` say who may.',
				'A developer who reads logs needs a login, but no sudo.',
				'An account that only runs jobs needs no login shell and no password.'
			],
			diagram: Accounts,
			steps: 2,
			alt: 'The developer anna keeps the login and loses sudo. The job account nightly keeps running its job and loses its login shell and its password.'
		},
		{
			title: 'AppArmor: house rules for a program',
			points: [
				'A profile lists what a program may read, write or run. Even root must obey.',
				'A profile file does nothing until the node loads it into the kernel.',
				'Then a pod can ask for it by name.'
			],
			diagram: AppArmorRule,
			steps: 2,
			alt: 'A profile file on the node is loaded into its kernel as the rule read-only, and the pod asks for it by name. The pod may then read a file, and writing one is denied.'
		},
		{
			title: 'Seccomp: which favors the kernel grants',
			points: [
				'A program asks the kernel for every favor, like opening a file. Each favor is a system call.',
				'A seccomp profile lists which calls are allowed or refused.',
				"RuntimeDefault is the container runtime's own safe list. Without a profile, nothing is blocked."
			],
			diagram: SyscallFilter,
			steps: 2,
			alt: 'A container asks the kernel to open, write and chmod a file. A seccomp profile in between lets open and write through and refuses chmod with Operation not permitted.'
		}
	],
	'kubernetes-security/microservice-vulnerabilities': [
		{
			title: 'Pod Security: a dress code per namespace',
			points: [
				'A label on the namespace sets the dress code: privileged (anything goes), baseline or restricted (strictest).',
				'The door checks each new pod, not the Deployment behind it, and turns wrong ones away.',
				'Pods already inside may stay, until they are replaced.'
			],
			diagram: DressCode,
			steps: 2,
			alt: 'The namespace shop gets the dress code enforce: restricted. The old pod inside stays. A new privileged pod is turned away, and a restricted one comes in.'
		},
		{
			title: 'Encrypt Secrets in the datastore',
			points: [
				'By default, Secrets lie in the datastore like postcards: whoever holds a backup can read them.',
				'Given an EncryptionConfiguration file, the API server seals each one in an envelope as it writes it.',
				'Old postcards stay postcards until they are written again.'
			],
			diagram: EncryptAtRest,
			steps: 2,
			alt: 'The datastore holds old-secret in plain text. Once the API server encrypts what it writes, new-secret is stored encrypted and old-secret is still plain. Written again, old-secret is encrypted too.'
		},
		{
			title: 'gVisor: a kernel of its own',
			points: [
				"Containers share the node's kernel, like flats that share a front door. Break it, and all are open.",
				'gVisor gives a pod its own small kernel in front.',
				'A RuntimeClass gives that sandbox a name, and a pod asks for it by name.'
			],
			diagram: Sandbox,
			steps: 2,
			alt: 'A usual pod talks straight to the kernel of the node, which all pods share. A pod in gVisor talks to a small kernel of its own first. It asks for the RuntimeClass gvisor.'
		}
	],
	'kubernetes-security/supply-chain': [
		{
			title: 'A small image is a small target',
			points: [
				'Pack light: every package in an image is one more thing to patch and one more tool for a burglar.',
				'Pick a small base with a fixed version. `latest` changes under you.',
				'Run the app as a normal user, not root.'
			],
			diagram: SmallImage,
			steps: 1,
			alt: 'debian:13-slim holds libraries and a shell with apt under the app, alpine:3.22 holds busybox and apk, and scratch holds only a static app. USER 10001 runs the app without root.'
		},
		{
			title: 'An SBOM lists the ingredients',
			points: [
				'Like a food label: a software bill of materials (SBOM) lists every package in an image, with its version.',
				'When a package turns out bad, the label tells you which images hold it.',
				'A scanner like Trivy checks each package against known vulnerabilities.'
			],
			diagram: Sbom,
			steps: 2,
			alt: 'The image web:1.4 has an SBOM that lists busybox, libfoo, nginx and zlib with their versions. libfoo 2.4.1 is on the list of known bugs as CRITICAL, so every image with it is at risk.'
		},
		{
			title: 'Scan a manifest before it runs',
			points: [
				'kubesec is a spell checker for risky settings: it reads the file, nothing runs.',
				'Risky settings, like privileged: true, are critical findings and cost points.',
				'Hardening adds points. A high score is a guide, not proof.'
			],
			diagram: ManifestScan,
			steps: 2,
			alt: 'web.yaml sets privileged and hostNetwork to true, and kubesec scores it below 0 with two critical findings. With runAsNonRoot and readOnlyRootFilesystem instead, the score is above 0 and nothing is critical.'
		},
		{
			title: 'A doorman for images',
			points: [
				'An admission policy is a doorman at the API server: it checks every new object before it gets in.',
				'The ValidatingAdmissionPolicy holds the rule, written in CEL, a small language for conditions.',
				'Its binding says where it applies, and what happens to objects that fail.'
			],
			diagram: ImageDoorman,
			steps: 2,
			alt: 'The policy in the API server allows only images from our.registry. A pod with our.registry/web gets into the namespace of team shop, a pod with somewhere.else/tool is refused. The binding says that the rule applies to team shop and refuses what fails.'
		}
	],
	'kubernetes-security/runtime-security': [
		{
			title: 'The audit log is a visitor book',
			points: [
				'The API server can write down every visit: who did what, to which object, and when.',
				'A policy sets how much: None, Metadata (who and what) or RequestResponse (the content too).',
				"The first rule that fits wins. A Secret's content never belongs in the book."
			],
			diagram: AuditLog,
			steps: 2,
			alt: 'Three requests meet an audit policy. mia reading the Secret db is logged with Metadata, leo changing a ConfigMap with RequestResponse and its text, and a node listing pods is not logged.'
		},
		{
			title: 'Falco is the alarm system',
			points: [
				'A scan checks an image before it runs. Falco watches what the container does afterwards.',
				'A rule rings on what burglars do: start a shell, read the password file.',
				'The alert names the container, the pod and the namespace.'
			],
			diagram: FalcoAlarm,
			steps: 2,
			alt: 'Falco watches the system calls of the pods cart, pay and blog on a node. blog reads the password file, and Falco prints an alert with the container, the pod and the namespace.'
		},
		{
			title: 'Every process leads to a pod',
			points: [
				'A container is a normal process on the node, so `ps` and `top` show it.',
				'Its name can lie. Its CPU use is harder to hide.',
				'Follow the trail: the cgroup, a kernel group per container, names the container. That belongs to a pod.'
			],
			diagram: ProcessToPod,
			steps: 2,
			alt: 'Three processes on a node are called helper. Process 4711 uses 97 percent CPU. Its cgroup names the container 9f2c, which belongs to the pod blog-7d4.'
		},
		{
			title: 'A container is a sealed box',
			points: [
				'You replace a container, you never change it. So seal it.',
				'`readOnlyRootFilesystem: true` blocks writes, so a burglar cannot drop tools in. A privileged container can undo it.',
				'Where the app must write, give it a drawer: an emptyDir volume.'
			],
			diagram: SealedBox,
			steps: 2,
			alt: "Inside a container, a burglar writes a new tool into the image's files. Once they are read-only, that is refused. The app may still write into an emptyDir at /var/cache."
		}
	]
};
