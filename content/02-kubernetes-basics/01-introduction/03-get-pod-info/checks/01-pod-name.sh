# The file holds the pod name
f=~/exercise/pod_name.txt
[ -f "$f" ] || { echo "$f does not exist yet."; exit 1; }
got=$(tr -d '[:space:]' < "$f")
[ "$got" = prod-web-1 ] || { echo "The file contains '$got'. That is not the name of the pod in myspace."; exit 1; }
echo "The pod is called $got."
