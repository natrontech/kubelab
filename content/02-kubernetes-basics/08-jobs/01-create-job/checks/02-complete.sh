# The Job completed successfully
complete=$(kubectl get job update-servers -n updates -o jsonpath='{.status.conditions[?(@.type=="Complete")].status}' 2>/dev/null)
if [ "$complete" != "True" ]; then
  echo "Job update-servers has not completed successfully yet."
  exit 1
fi
if ! kubectl logs job/update-servers -n updates 2>/dev/null | grep -q "Updating servers"; then
  echo "The Job did not print 'Updating servers'."
  exit 1
fi
echo "Job update-servers completed and printed 'Updating servers'."
