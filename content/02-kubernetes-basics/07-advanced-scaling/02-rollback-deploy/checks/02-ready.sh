# Both replicas are ready
IFS='|' read -r gen observed updated ready < <(kubectl get deployment myapp -n api -o jsonpath='{.metadata.generation}|{.status.observedGeneration}|{.status.updatedReplicas}|{.status.readyReplicas}' 2>/dev/null)
if [ -z "$gen" ]; then
  echo "Deployment myapp does not exist in namespace api."
  exit 1
fi
if [ "$gen" != "$observed" ] || [ "${updated:-0}" != "2" ] || [ "${ready:-0}" != "2" ]; then
  echo "${ready:-0} of 2 replicas are ready."
  exit 1
fi
echo "Both replicas are ready."
