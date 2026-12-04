# Deployment hot rolled out nginx:1.29-alpine
d=$(kubectl get deployment hot -n summer -o json 2>/dev/null) || { echo "The Deployment hot is missing from the namespace summer."; exit 1; }
image=$(jq -r '.spec.template.spec.containers[0].image' <<<"$d")
if [ "$image" != "nginx:1.29-alpine" ] && [ "$image" != "docker.io/library/nginx:1.29-alpine" ]; then
  echo "Deployment hot uses $image, expected nginx:1.29-alpine."
  exit 1
fi
revision=$(jq -r '.metadata.annotations["deployment.kubernetes.io/revision"] // "0"' <<<"$d")
if [ "$revision" -lt 2 ]; then
  echo "Deployment hot is still on its first revision. Update the existing Deployment instead of recreating it."
  exit 1
fi
finished=$(jq -r '(.status.observedGeneration >= .metadata.generation)
  and ((.status.updatedReplicas // 0) == .spec.replicas)
  and ((.status.replicas // 0) == .spec.replicas)
  and ((.status.availableReplicas // 0) == .spec.replicas)' <<<"$d")
if [ "$finished" != true ]; then
  echo "The rollout has not finished yet. Follow it with kubectl rollout status."
  exit 1
fi
echo "Every replica of Deployment hot runs nginx:1.29-alpine."
