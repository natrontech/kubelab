# The update strategy is Recreate
strategy=$(kubectl get deployment appdata -n world -o jsonpath='{.spec.strategy.type}' 2>/dev/null)
if [ "$strategy" != "Recreate" ]; then
  echo "The update strategy is '${strategy:-missing}', expected Recreate."
  exit 1
fi
echo "The update strategy is Recreate."
