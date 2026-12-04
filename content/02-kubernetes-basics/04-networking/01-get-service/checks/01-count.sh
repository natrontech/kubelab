# /root/services.txt holds the number of Services in dev
f=/root/services.txt
if [ ! -f "$f" ]; then
  echo "$f does not exist."
  exit 1
fi
want=$(kubectl get services -n dev -o name 2>/dev/null | wc -l)
got=$(tr -d '[:space:]' < "$f")
if [ "$want" -gt 0 ] && [ "$got" = "$want" ]; then
  echo "Correct: the dev namespace has $want Services."
  exit 0
fi
echo "$f contains '$got'. That is not the number of Services in the dev namespace."
exit 1
