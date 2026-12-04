# count-log-2 streams the lines of /var/log/2.log
if ! kubectl logs counter -n counting-service -c count-log-2 --tail=5 2>/dev/null | grep -q " INFO "; then
  echo "The logs of count-log-2 show no lines from /var/log/2.log yet."
  exit 1
fi
echo "count-log-2 streams /var/log/2.log."
