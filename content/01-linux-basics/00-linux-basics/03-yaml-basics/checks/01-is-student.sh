# is_student is true
f=~/exercise/yaml-basics/sample.yaml
[ -f "$f" ] || { echo "$f is missing. Reset the exercise."; exit 1; }
yq '.' "$f" >/dev/null 2>&1 || { echo "sample.yaml is not valid YAML. Check the indentation."; exit 1; }
[ "$(yq '.is_student' "$f")" = true ] || { echo "is_student is not true yet."; exit 1; }
[ "$(yq '.is_student | tag' "$f")" = '!!bool' ] || { echo "is_student is a string. Remove the quotes so it is a boolean."; exit 1; }
echo "is_student is true."
