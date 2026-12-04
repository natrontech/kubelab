# Deployment sun runs 2 ready replicas of httpd:2.4-alpine
out=$(kubectl get deployment sun -n summer -o jsonpath='{.spec.replicas}|{.spec.template.spec.containers[0].image}|{.status.readyReplicas}' 2>/dev/null)
if [ -z "$out" ]; then
  echo "There is no Deployment sun in the namespace summer."
  exit 1
fi
IFS="|" read -r want image ready <<<"$out"
if [ "$image" != "httpd:2.4-alpine" ] && [ "$image" != "docker.io/library/httpd:2.4-alpine" ]; then
  echo "Deployment sun uses $image, expected httpd:2.4-alpine."
  exit 1
fi
if [ "$want" != 2 ]; then
  echo "Deployment sun asks for $want replicas, expected 2."
  exit 1
fi
if [ "${ready:-0}" != 2 ]; then
  echo "${ready:-0} of 2 replicas are ready."
  exit 1
fi
echo "Deployment sun runs 2 ready replicas."
