# hello_count.txt holds the number of matching lines
dir=~/exercise/grep-basics
[ -f "$dir/hello_count.txt" ] || { echo "hello_count.txt does not exist yet."; exit 1; }
[ "$(tr -d '[:space:]' < "$dir/hello_count.txt")" = 2 ] || { echo "hello_count.txt does not hold the right number. It must contain only the number of lines with 'Hello'."; exit 1; }
echo "hello_count.txt holds the right number."
