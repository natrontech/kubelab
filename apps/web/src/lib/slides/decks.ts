// Theory slides per module: a title, up to three points and a diagram that builds up in steps.
// Keyed by module ID (`<course>/<module>`). A module without a deck gets its opener and hands-on slides only.
import type { Component } from 'svelte';
import Cluster from './diagrams/Cluster.svelte';
import Dns from './diagrams/Dns.svelte';
import Hierarchy from './diagrams/Hierarchy.svelte';
import Ingress from './diagrams/Ingress.svelte';
import Kubectl from './diagrams/Kubectl.svelte';
import Labels from './diagrams/Labels.svelte';
import Limits from './diagrams/Limits.svelte';
import Namespaces from './diagrams/Namespaces.svelte';
import PodAnatomy from './diagrams/PodAnatomy.svelte';
import Ports from './diagrams/Ports.svelte';
import Reconcile from './diagrams/Reconcile.svelte';
import Rollback from './diagrams/Rollback.svelte';
import Rolling from './diagrams/Rolling.svelte';
import Scale from './diagrams/Scale.svelte';
import Service from './diagrams/Service.svelte';
import TwoWays from './diagrams/TwoWays.svelte';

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
	]
};
