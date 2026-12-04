# The CronJob runs every day at 08:00
schedule=$(kubectl get cronjob daily-run -n news -o jsonpath='{.spec.schedule}' 2>/dev/null)
# Ignore leading zeros and extra spaces, so "00 08 * * *" counts too.
normalized=$(echo "$schedule" | tr -s ' ' | sed -E 's/(^| )0+([0-9])/\1\2/g; s/^ //; s/ $//')
if [ "$normalized" != "0 8 * * *" ]; then
  echo "The schedule '${schedule}' does not run every day at 08:00."
  exit 1
fi
echo "The CronJob runs every day at 08:00."
