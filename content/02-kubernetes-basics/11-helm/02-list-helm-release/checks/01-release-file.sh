# helm_release.txt holds the release data
if [ ! -f ~/exercise/helm_release.txt ]; then
  echo "~/exercise/helm_release.txt does not exist."
  exit 1
fi
expected=$(helm ls -n podinfo -o json | jq -r '.[] | select(.name == "podinfo") | [.name, .namespace, .revision, .chart, .app_version] | join(",")')
if [ -z "$expected" ]; then
  echo "The release podinfo is missing. Run the setup again."
  exit 1
fi
submitted=$(tr -d '[:space:]' < ~/exercise/helm_release.txt)
if [ "$submitted" != "$expected" ]; then
  echo "The file contains '$submitted'. Check every field against the output of helm ls."
  exit 1
fi
echo "helm_release.txt holds the release data."
