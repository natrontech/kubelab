# Deployment sun keeps at most 4 old revisions
limit=$(kubectl get deployment sun -n summer -o jsonpath='{.spec.revisionHistoryLimit}' 2>/dev/null)
if [ "$limit" = 4 ]; then
  echo "Deployment sun keeps 4 old revisions."
  exit 0
fi
echo "Deployment sun keeps ${limit:-an unknown number of} old revisions, expected 4."
exit 1
