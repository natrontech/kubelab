# RoleBinding pod-role-binding grants the Role to pod-reader
rb=$(kubectl get rolebinding pod-role-binding -n team-a -o json 2>/dev/null)
if [ -z "$rb" ]; then
  echo "RoleBinding pod-role-binding does not exist in namespace team-a."
  exit 1
fi
if [ "$(echo "$rb" | jq -r '.roleRef.kind + "/" + .roleRef.name')" != "Role/pod-role" ]; then
  echo "RoleBinding pod-role-binding does not refer to the Role pod-role."
  exit 1
fi
if ! echo "$rb" | jq -e 'any(.subjects[]?; .kind == "ServiceAccount" and .name == "pod-reader" and (.namespace // "team-a") == "team-a")' >/dev/null; then
  echo "RoleBinding pod-role-binding has no subject ServiceAccount team-a/pod-reader."
  exit 1
fi
for verb in get list create update delete; do
  if [ "$(kubectl auth can-i "$verb" pods -n team-a --as=system:serviceaccount:team-a:pod-reader 2>/dev/null)" != "yes" ]; then
    echo "pod-reader cannot '$verb' pods in team-a."
    exit 1
  fi
done
echo "pod-reader can get, list, create, update and delete Pods in team-a."
