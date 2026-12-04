# dancing is in the hobbies list
f=~/exercise/yaml-basics/sample.yaml
[ -f "$f" ] || { echo "$f is missing. Reset the exercise."; exit 1; }
yq '.' "$f" >/dev/null 2>&1 || { echo "sample.yaml is not valid YAML. Check the indentation."; exit 1; }
[ "$(yq -o=json -I=0 '.hobbies' "$f")" != null ] || { echo "The hobbies list is missing."; exit 1; }
[ "$(yq -o=json -I=0 '.hobbies | contains(["dancing"])' "$f")" = true ] || { echo "dancing is not in the hobbies list yet. List items start with '- ' at the same indentation."; exit 1; }
[ "$(yq -o=json -I=0 '.hobbies | sort' "$f")" = '["coding","dancing","jogging","reading"]' ] || { echo "The hobbies list should hold reading, jogging, coding and dancing."; exit 1; }
echo "The hobbies list contains dancing."
