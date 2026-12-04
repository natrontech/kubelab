# Deployment knights runs 3 ready replicas
out=$(kubectl get deployment knights -n castle -o jsonpath='{.spec.replicas}|{.spec.template.spec.containers[0].image}|{.status.readyReplicas}' 2>/dev/null)
if [ -z "$out" ]; then
  echo "The Deployment knights is missing from the namespace castle."
  exit 1
fi
IFS="|" read -r want image ready <<<"$out"
if [ "$image" != "nginx:1.29-alpine" ]; then
  echo "The image changed to $image. Only change the replica count."
  exit 1
fi
if [ "$want" != 3 ]; then
  echo "Deployment knights asks for $want replicas, expected 3."
  exit 1
fi
if [ "${ready:-0}" != 3 ]; then
  echo "${ready:-0} of 3 replicas are ready."
  exit 1
fi
echo "Deployment knights runs 3 ready replicas."
