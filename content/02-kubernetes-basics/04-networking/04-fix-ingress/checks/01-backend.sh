# The Ingress points to an existing Service and port
ing=$(kubectl get ingress hello -n dev4 -o json 2>/dev/null) || { echo "The Ingress hello is missing from the namespace dev4."; exit 1; }
name=$(jq -r '.spec.rules[0].http.paths[0].backend.service.name // ""' <<<"$ing")
number=$(jq -r '.spec.rules[0].http.paths[0].backend.service.port.number // ""' <<<"$ing")
pname=$(jq -r '.spec.rules[0].http.paths[0].backend.service.port.name // ""' <<<"$ing")
svc=$(kubectl get service "$name" -n dev4 -o json 2>/dev/null) || { echo "The Ingress sends traffic to the Service '$name', which does not exist."; exit 1; }
if ! jq -e --arg n "$number" --arg p "$pname" '[.spec.ports[] | select((.port | tostring) == $n or (.name // "") == $p and $p != "")] | length > 0' <<<"$svc" >/dev/null; then
  echo "The Service $name has no port ${number:-$pname}."
  exit 1
fi
echo "The Ingress points to Service $name, port ${number:-$pname}."
