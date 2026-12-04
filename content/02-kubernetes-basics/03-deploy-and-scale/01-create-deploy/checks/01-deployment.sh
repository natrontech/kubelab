# Deployment continents uses redis:8.2-alpine
images=$(kubectl get deployment continents -n earth -o jsonpath='{.spec.template.spec.containers[*].image}' 2>/dev/null)
if [ -z "$images" ]; then
  echo "There is no Deployment continents in the namespace earth."
  exit 1
fi
for i in $images; do
  case "$i" in
    redis:8.2-alpine | docker.io/library/redis:8.2-alpine)
      echo "Deployment continents uses $i."
      exit 0 ;;
  esac
done
echo "Deployment continents uses $images, expected redis:8.2-alpine."
exit 1
