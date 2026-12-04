# The file holds the image of myapp53
f=~/exercise/pod_image.txt
[ -f "$f" ] || { echo "$f does not exist yet."; exit 1; }
want=$(kubectl -n prod-data get pod myapp53 -o jsonpath='{.spec.containers[0].image}' 2>/dev/null)
[ -n "$want" ] || { echo "The pod myapp53 is missing. Reset the exercise."; exit 1; }
got=$(tr -d '[:space:]' < "$f")
if [ "$got" = "$want" ] || [ "$got" = "docker.io/library/$want" ]; then
  echo "myapp53 runs $want."
  exit 0
fi
echo "The file contains '$got'. That is not the image of myapp53, including the tag."
exit 1
