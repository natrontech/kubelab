# The file holds the kubectl client version
f=~/exercise/kubectl_client_version.txt
[ -f "$f" ] || { echo "$f does not exist yet."; exit 1; }
want=$(kubectl version --client -o json | jq -r .clientVersion.gitVersion)
got=$(tr -d '[:space:]' < "$f")
if [ "$got" = "$want" ] || [ "$got" = "${want%%+*}" ]; then
  echo "The file holds the client version $got."
  exit 0
fi
echo "The file contains '$got'. That is not the kubectl client version."
exit 1
