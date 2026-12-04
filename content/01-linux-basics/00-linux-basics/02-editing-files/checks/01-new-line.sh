# editme.txt contains the new line
f=~/exercise/file-editing/editme.txt
[ -f "$f" ] || { echo "$f is missing. Reset the exercise."; exit 1; }
grep -Eq '^Successfully edited with (nano|vim)\.?[[:space:]]*$' "$f" || { echo "No line reads 'Successfully edited with nano.' or 'Successfully edited with vim.' yet."; exit 1; }
echo "The new line is in the file."
