# hello_lines.txt holds the matching lines
dir=~/exercise/grep-basics
[ -f "$dir/hello_lines.txt" ] || { echo "hello_lines.txt does not exist yet."; exit 1; }
[ "$(cat "$dir/hello_lines.txt")" = "$(printf '%s\n' 'Hello World!' 'Hello again!')" ] || { echo "hello_lines.txt does not hold exactly the lines that contain 'Hello'. Remember that grep is case-sensitive."; exit 1; }
echo "hello_lines.txt holds the matching lines."
