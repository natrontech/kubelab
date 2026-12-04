# address.zip is "67890"
f=~/exercise/jq-basics/sample.json
[ -f "$f" ] || { echo "$f is missing. Reset the exercise."; exit 1; }
[ -s "$f" ] && jq empty "$f" 2>/dev/null || { echo "sample.json is empty or not valid JSON. Did jq write into the file it was reading? Reset the exercise and write to a temporary file first."; exit 1; }
jq -e '.address.zip == "67890"' "$f" >/dev/null || { echo "address.zip is not the string \"67890\" yet."; exit 1; }
echo "address.zip is \"67890\"."
