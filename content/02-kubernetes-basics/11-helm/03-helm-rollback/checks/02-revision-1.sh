# The release runs the configuration of revision 1
current=$(helm get values frontend -n frontend -o json 2>/dev/null)
first=$(helm get values frontend -n frontend --revision 1 -o json 2>/dev/null)
if [ -z "$current" ] || [ "$current" != "$first" ]; then
  echo "The current values of the release differ from revision 1."
  exit 1
fi
ready=$(kubectl get deployment frontend-podinfo -n frontend -o jsonpath='{.status.readyReplicas}' 2>/dev/null)
if [ "${ready:-0}" -lt 1 ]; then
  echo "The Deployment frontend-podinfo has no ready Pod yet."
  exit 1
fi
echo "The release runs the configuration of revision 1."
