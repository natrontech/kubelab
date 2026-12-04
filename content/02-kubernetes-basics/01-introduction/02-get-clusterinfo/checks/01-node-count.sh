# The file holds the number of nodes
f=~/exercise/clusterinfo.txt
[ -f "$f" ] || { echo "$f does not exist yet."; exit 1; }
want=$(kubectl get nodes --no-headers | wc -l | tr -d '[:space:]')
got=$(tr -d '[:space:]' < "$f")
[ "$got" = "$want" ] || { echo "The file contains '$got'. That is not the number of nodes."; exit 1; }
echo "The file holds the right node count: $want."
