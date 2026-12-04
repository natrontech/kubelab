# CronJob daily-run runs busybox:1.37
image=$(kubectl get cronjob daily-run -n news -o jsonpath='{.spec.jobTemplate.spec.template.spec.containers[0].image}' 2>/dev/null)
if [ -z "$image" ]; then
  echo "CronJob daily-run does not exist in namespace news."
  exit 1
fi
if ! [[ "$image" =~ ^(docker\.io/)?(library/)?busybox:1\.37$ ]]; then
  echo "The CronJob uses image '$image', expected busybox:1.37."
  exit 1
fi
echo "CronJob daily-run runs busybox:1.37."
