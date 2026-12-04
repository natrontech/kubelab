# Role pod-role allows get, list, create, update and delete on Pods
role=$(kubectl get role pod-role -n team-a -o json 2>/dev/null)
if [ -z "$role" ]; then
  echo "Role pod-role does not exist in namespace team-a."
  exit 1
fi
for verb in get list create update delete; do
  if ! echo "$role" | jq -e --arg v "$verb" 'any(.rules[]?; (.apiGroups // [] | index("") != null) and (.resources // [] | index("pods") != null) and (.verbs // [] | (index($v) != null or index("*") != null)))' >/dev/null; then
    echo "Role pod-role does not allow '$verb' on pods."
    exit 1
  fi
done
echo "Role pod-role allows the required verbs on Pods."
