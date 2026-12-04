# crd_count.txt holds the number of CRDs
if [ ! -f ~/exercise/crd_count.txt ]; then
  echo "~/exercise/crd_count.txt does not exist."
  exit 1
fi
expected=$(kubectl get crds --no-headers 2>/dev/null | wc -l | tr -d ' ')
submitted=$(tr -d '[:space:]' < ~/exercise/crd_count.txt)
if [ "$submitted" != "$expected" ]; then
  echo "The file contains '$submitted', but the cluster has a different number of CRDs."
  exit 1
fi
echo "crd_count.txt holds the number of CRDs: $expected."
