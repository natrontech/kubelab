# The file holds the number of important pods
f=~/exercise/important_pods.txt
[ -f "$f" ] || { echo "$f does not exist yet."; exit 1; }
want=$(kubectl -n chaos get pods -l important=true -o json | jq '[.items[] | select(.metadata.deletionTimestamp == null)] | length')
[ "$want" -gt 0 ] 2>/dev/null || { echo "No pods with important=true exist in chaos. Reset the exercise."; exit 1; }
got=$(tr -d '[:space:]' < "$f")
[ "$got" = "$want" ] || { echo "The file contains '$got'. That is not the number of pods with important=true."; exit 1; }
echo "The file holds the right count: $want."
