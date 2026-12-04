# A myapp Pod started after the database was ready
ok=$(kubectl get pods -n myapp -l app=myapp -o json 2>/dev/null | jq -r '
  [.items[]
   | select(.metadata.deletionTimestamp == null)
   | select(any(.status.initContainerStatuses[]?; .name == "wait-for-db" and .state.terminated.exitCode == 0))
   | select(any(.status.conditions[]?; .type == "Ready" and .status == "True"))
  ] | length')
if [ "${ok:-0}" -lt 1 ]; then
  echo "No running myapp Pod has completed the init container wait-for-db yet."
  exit 1
fi
echo "A myapp Pod waited for the database and is ready."
