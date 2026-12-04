# The new pod keeps its image and labels and is running
pod=$(kubectl -n social get pod frontend -o json 2>/dev/null) || { echo "There is no pod frontend in the namespace social."; exit 1; }
[ "$(jq -r '[.spec.containers[].name] | join(",")' <<<"$pod")" = frontend-p1 ] || { echo "Rename the container first."; exit 1; }
img=$(jq -r '.spec.containers[0].image' <<<"$pod"); img=${img#docker.io/}; img=${img#library/}
[ "$img" = nginx:1.29-alpine ] || { echo "The image changed to '$img'. Keep nginx:1.29-alpine."; exit 1; }
missing=$(jq -r '(.metadata.labels // {}) as $l | {"app":"frontend","tier":"web","release":"2024-11-f7c2a91e","team":"growth-squad-3"} | to_entries[] | select($l[.key] != .value) | "\(.key)=\(.value)"' <<<"$pod" | paste -sd ' ' -)
[ -z "$missing" ] || { echo "These labels are missing or changed: $missing"; exit 1; }
[ "$(jq -r .status.phase <<<"$pod")" = Running ] || { echo "The pod frontend is not running yet."; exit 1; }
echo "The pod keeps its image and labels and is running."
