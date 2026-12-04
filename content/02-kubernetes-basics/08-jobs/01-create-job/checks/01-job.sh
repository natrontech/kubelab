# Job update-servers runs busybox:1.37
image=$(kubectl get job update-servers -n updates -o jsonpath='{.spec.template.spec.containers[0].image}' 2>/dev/null)
if [ -z "$image" ]; then
  echo "Job update-servers does not exist in namespace updates."
  exit 1
fi
if ! [[ "$image" =~ ^(docker\.io/)?(library/)?busybox:1\.37$ ]]; then
  echo "The Job uses image '$image', expected busybox:1.37."
  exit 1
fi
echo "Job update-servers runs busybox:1.37."
