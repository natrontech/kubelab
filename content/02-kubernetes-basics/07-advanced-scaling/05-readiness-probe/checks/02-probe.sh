# The container has a TCP readiness probe on port 80
c=$(kubectl get deployment web -n web-services -o json 2>/dev/null | jq -c '.spec.template.spec.containers[0] // empty')
if [ -z "$c" ]; then
  echo "Deployment web does not exist in namespace web-services."
  exit 1
fi
port=$(echo "$c" | jq -r '.readinessProbe.tcpSocket.port // empty')
# A named port is fine if it points to container port 80.
if [ -n "$port" ] && ! [[ "$port" =~ ^[0-9]+$ ]]; then
  port=$(echo "$c" | jq -r --arg n "$port" '.ports // [] | map(select(.name == $n)) | .[0].containerPort // empty')
fi
if [ "$port" != "80" ]; then
  echo "The container has no TCP readiness probe on port 80."
  exit 1
fi
delay=$(echo "$c" | jq -r '.readinessProbe.initialDelaySeconds // 0')
period=$(echo "$c" | jq -r '.readinessProbe.periodSeconds // 10')
if [ "$delay" != "5" ] || [ "$period" != "10" ]; then
  echo "The probe uses initialDelaySeconds=$delay and periodSeconds=$period, expected 5 and 10."
  exit 1
fi
echo "The readiness probe checks TCP port 80 every 10 s after 5 s."
