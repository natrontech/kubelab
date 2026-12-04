# helm_version.txt holds the Helm version
if [ ! -f ~/exercise/helm_version.txt ]; then
  echo "~/exercise/helm_version.txt does not exist."
  exit 1
fi
expected=$(helm version --template '{{.Version}}')
submitted=$(tr -d '[:space:]' < ~/exercise/helm_version.txt)
if [ "$submitted" != "$expected" ]; then
  echo "The file contains '$submitted'. That is not the installed Helm version in the format vX.Y.Z."
  exit 1
fi
echo "helm_version.txt holds $expected."
