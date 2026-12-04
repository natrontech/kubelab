# Deployment and Service are fixed
ns=advanced-lab
d=$(kubectl -n $ns get deployment advanced-deployment -o json 2>/dev/null) || { echo "Deployment advanced-deployment is missing."; exit 1; }
img=$(jq -r '.spec.template.spec.containers[0].image' <<<"$d"); img=${img#docker.io/}; img=${img#library/}
[ "$img" = nginx:1.29-alpine ] || { echo "advanced-deployment uses the image '$img', not nginx:1.29-alpine."; exit 1; }
[ "$(jq -r '.spec.replicas' <<<"$d")" = 3 ] || { echo "advanced-deployment should have 3 replicas."; exit 1; }
[ "$(jq -r '.status.readyReplicas // 0' <<<"$d")" = 3 ] || { echo "advanced-deployment does not have 3 ready replicas yet."; exit 1; }
s=$(kubectl -n $ns get service advanced-svc -o json 2>/dev/null) || { echo "Service advanced-svc is missing."; exit 1; }
jq -e '.spec.ports[] | select(.port == 8080)' <<<"$s" >/dev/null || { echo "advanced-svc does not listen on port 8080."; exit 1; }
jq -e '.spec.ports[] | select(.port == 8080) | .targetPort == 80' <<<"$s" >/dev/null || { echo "Port 8080 of advanced-svc must forward to port 80 of the pods."; exit 1; }
echo "The Deployment runs 3 replicas of nginx:1.29-alpine and the Service listens on 8080."
