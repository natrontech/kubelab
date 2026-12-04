# The CronJob runs Monday to Friday at 06:00
schedule=$(kubectl get cronjob get-up -n alarm -o jsonpath='{.spec.schedule}' 2>/dev/null)
normalized=$(echo "$schedule" | tr -s ' ' | sed -E 's/(^| )0+([0-9])/\1\2/g; s/^ //; s/ $//')
case "$normalized" in
  "0 6 * * 1-5" | "0 6 * * 1,2,3,4,5")
    echo "The CronJob runs Monday to Friday at 06:00."
    exit 0 ;;
esac
echo "The schedule '${schedule}' does not run Monday to Friday at 06:00 with numeric weekdays."
exit 1
