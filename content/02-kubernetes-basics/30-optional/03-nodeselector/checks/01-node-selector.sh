# The Deployment selects nodes with kubernetes.io/os=linux
if ! kubectl get deployment webservice -n team-b >/dev/null 2>&1; then
  echo "Deployment webservice does not exist in namespace team-b."
  exit 1
fi
selector=$(kubectl get deployment webservice -n team-b -o jsonpath='{.spec.template.spec.nodeSelector.kubernetes\.io/os}')
if [ "$selector" != "linux" ]; then
  echo "The Pod template has no nodeSelector kubernetes.io/os=linux."
  exit 1
fi
echo "The Deployment selects nodes with kubernetes.io/os=linux."
