# dancing is in the hobbies array
f=~/exercise/jq-basics/sample.json
[ -f "$f" ] || { echo "$f is missing. Reset the exercise."; exit 1; }
[ -s "$f" ] && jq empty "$f" 2>/dev/null || { echo "sample.json is empty or not valid JSON. Did jq write into the file it was reading? Reset the exercise and write to a temporary file first."; exit 1; }
jq -e '.hobbies | index("dancing") != null' "$f" >/dev/null 2>&1 || { echo "dancing is not in the hobbies array yet."; exit 1; }
jq -e '(.hobbies | sort) == ["coding","dancing","jogging","reading"]' "$f" >/dev/null || { echo "hobbies should hold reading, jogging, coding and dancing."; exit 1; }
echo "The hobbies array contains dancing."
