# The CronJob keeps 6 successful Jobs
limit=$(kubectl get cronjob release -n development -o jsonpath='{.spec.successfulJobsHistoryLimit}' 2>/dev/null)
if [ "$limit" != "6" ]; then
  echo "successfulJobsHistoryLimit is '${limit:-unset}', expected 6."
  exit 1
fi
echo "The CronJob keeps 6 successful Jobs."
