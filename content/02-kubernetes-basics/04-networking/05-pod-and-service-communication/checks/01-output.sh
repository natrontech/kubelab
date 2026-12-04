# /root/output.txt holds the number from the server
f=/root/output.txt
if [ ! -f "$f" ]; then
  echo "$f does not exist."
  exit 1
fi
ip=$(kubectl get service server -n exercise -o jsonpath='{.spec.clusterIP}' 2>/dev/null)
want=$(curl -s -m 3 "http://$ip:1234/" | tr -d '[:space:]')
got=$(tr -d '[:space:]' < "$f")
if [ -z "$want" ]; then
  echo "The Service server does not answer. Is the pod server running?"
  exit 1
fi
if [ "$got" = "$want" ]; then
  echo "Correct: the server returns $want."
  exit 0
fi
echo "$f contains '$got'. That is not what the server returns."
exit 1
