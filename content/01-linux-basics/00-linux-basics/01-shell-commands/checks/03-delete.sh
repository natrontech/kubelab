# empty.txt is deleted
cd ~/exercise/linux-basics 2>/dev/null || { echo "~/exercise/linux-basics is missing. Reset the exercise."; exit 1; }
[ ! -e empty.txt ] || { echo "empty.txt still exists."; exit 1; }
[ -f hello.txt ] || { echo "hello.txt is missing. Delete only empty.txt."; exit 1; }
echo "empty.txt is deleted."
