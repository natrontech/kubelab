# ConfigMap and Secret are fixed
ns=advanced-lab
value=$(kubectl -n $ns get configmap advanced-config -o jsonpath='{.data.advanced-config-key}' 2>/dev/null)
[ "$value" = advanced-value ] || { echo "ConfigMap advanced-config has no key advanced-config-key with the value advanced-value."; exit 1; }
s=$(kubectl -n $ns get secret app-secret -o json 2>/dev/null) || { echo "Secret app-secret is missing."; exit 1; }
for k in username password; do
  [ -n "$(jq -r --arg k "$k" '.data[$k] // "" | @base64d' <<<"$s")" ] || { echo "Secret app-secret has no value for the key $k."; exit 1; }
done
echo "The ConfigMap and the Secret hold the right keys."
