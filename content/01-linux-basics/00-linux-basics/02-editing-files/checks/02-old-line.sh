# The old line is replaced and the first line is kept
f=~/exercise/file-editing/editme.txt
[ -f "$f" ] || { echo "$f is missing. Reset the exercise."; exit 1; }
! grep -q 'Replace this line' "$f" || { echo "The line 'Replace this line.' is still in the file. Replace it, do not add below it."; exit 1; }
grep -qx 'Welcome to the file editing exercise\.' "$f" || { echo "The first line changed. Keep 'Welcome to the file editing exercise.' as it is."; exit 1; }
echo "The old line is gone and the first line is unchanged."
