# The Job runs 3 completions, 2 at a time
IFS='|' read -r completions parallelism < <(kubectl get job update-web -n updates-dev -o jsonpath='{.spec.completions}|{.spec.parallelism}' 2>/dev/null)
if [ "$completions" != "3" ] || [ "$parallelism" != "2" ]; then
  echo "The Job has completions=${completions:-unset} and parallelism=${parallelism:-unset}, expected 3 and 2."
  exit 1
fi
echo "The Job runs 3 completions, 2 at a time."
