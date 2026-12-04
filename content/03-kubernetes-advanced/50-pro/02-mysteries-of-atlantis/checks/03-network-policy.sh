# Only the Web Relic can reach the database
ns=atlantis
np=$(kubectl -n $ns get networkpolicy db-access-policy -o json 2>/dev/null) || { echo "NetworkPolicy db-access-policy is missing."; exit 1; }
db=$(kubectl -n $ns get deployment db-backend -o jsonpath='{.spec.template.metadata.labels}' 2>/dev/null)
web=$(kubectl -n $ns get deployment web-app -o jsonpath='{.spec.template.metadata.labels}' 2>/dev/null)
[ -n "$db" ] && [ -n "$web" ] || { echo "Create the Deployments db-backend and web-app first."; exit 1; }
result=$(jq -r --argjson db "$db" --argjson web "$web" '
  def sel($l): ((.matchLabels // {}) | to_entries | all(. as $e | $l[$e.key] == $e.value))
    and ((.matchExpressions // []) | all(. as $x | $l[$x.key] as $v |
      if $x.operator == "In" then $v != null and ($x.values | index($v)) != null
      elif $x.operator == "NotIn" then $v == null or ($x.values | index($v)) == null
      elif $x.operator == "Exists" then $v != null
      else $v == null end));
  .spec as $s
  | if ($s.podSelector | sel($db) | not) then "The policy does not select the db-backend pods."
    elif ($s.podSelector | sel($web)) then "The policy also selects the web-app pods. Select only db-backend."
    elif (($s.policyTypes // ["Ingress"]) | index("Ingress")) == null then "The policy does not restrict Ingress."
    elif ($s.ingress // []) | length == 0 then "The policy has no ingress rule, so it blocks the web-app too."
    elif ($s.ingress | any((.from // []) | length == 0)) then "An ingress rule has no from section, so it allows every source."
    elif ($s.ingress | any(.from[] | (.ipBlock != null) or (.namespaceSelector != null) or (.podSelector == null))) then "Allow only pods of this namespace, by podSelector."
    elif ($s.ingress | any(.from[] | .podSelector | (sel($web) | not) or sel($db))) then "Every from entry must select the web-app pods and nothing else."
    elif ($s.ingress | any(.ports != null and ((.ports | any((.port == 5432 or .port == "5432") and ((.protocol // "TCP") == "TCP"))) | not))) then "The allowed ports do not include TCP 5432."
    else "ok" end' <<<"$np")
[ "$result" = ok ] || { echo "$result"; exit 1; }
echo "Only web-app pods can reach db-backend."
