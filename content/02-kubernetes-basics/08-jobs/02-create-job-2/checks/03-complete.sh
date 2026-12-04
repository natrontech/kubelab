# The Job completed successfully
IFS='|' read -r complete succeeded < <(kubectl get job update-web -n updates-dev -o jsonpath='{.status.conditions[?(@.type=="Complete")].status}|{.status.succeeded}' 2>/dev/null)
if [ "$complete" != "True" ] || [ "${succeeded:-0}" -lt 3 ]; then
  echo "${succeeded:-0} of 3 completions succeeded so far."
  exit 1
fi
echo "All 3 completions succeeded."
