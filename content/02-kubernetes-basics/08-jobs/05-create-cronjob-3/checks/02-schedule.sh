# The CronJob runs on the first day of the month at 03:45
schedule=$(kubectl get cronjob release -n development -o jsonpath='{.spec.schedule}' 2>/dev/null)
normalized=$(echo "$schedule" | tr -s ' ' | sed -E 's/(^| )0+([0-9])/\1\2/g; s/^ //; s/ $//')
if [ "$normalized" != "45 3 1 * *" ]; then
  echo "The schedule '${schedule}' does not run on the first day of the month at 03:45."
  exit 1
fi
echo "The CronJob runs on the first day of the month at 03:45."
