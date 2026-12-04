# The LimitRange in test2 allows a 400Mi container
if [ -z "$(kubectl get limitrange -n test2 -o name 2>/dev/null)" ]; then
  echo "The namespace test2 has no LimitRange any more. Change the policy instead of deleting it."
  exit 1
fi
# A server-side dry run passes admission without creating anything.
if out=$(kubectl create --dry-run=server -o name -f - 2>&1 <<'YAML'
apiVersion: v1
kind: Pod
metadata:
  name: limit-probe
  namespace: test2
spec:
  containers:
  - name: probe
    image: nginx:1.29-alpine
    resources:
      limits:
        memory: 400Mi
YAML
); then
  echo "The LimitRange allows a container with a 400Mi memory limit."
  exit 0
fi
echo "The LimitRange still rejects a 400Mi memory limit: $out"
exit 1
