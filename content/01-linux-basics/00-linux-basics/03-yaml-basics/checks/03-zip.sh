# The zip code is 67890
f=~/exercise/yaml-basics/sample.yaml
[ -f "$f" ] || { echo "$f is missing. Reset the exercise."; exit 1; }
yq '.' "$f" >/dev/null 2>&1 || { echo "sample.yaml is not valid YAML. Check the indentation."; exit 1; }
[ "$(yq '.address.zip' "$f")" = 67890 ] || { echo "address.zip is not 67890 yet. It must stay under address."; exit 1; }
echo "The zip code is 67890."
