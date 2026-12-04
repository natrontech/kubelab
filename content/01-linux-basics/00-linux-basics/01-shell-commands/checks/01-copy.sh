# hello.txt is copied to hello_copy.txt
cd ~/exercise/linux-basics 2>/dev/null || { echo "~/exercise/linux-basics is missing. Reset the exercise."; exit 1; }
[ -f hello_copy.txt ] || { echo "hello_copy.txt does not exist yet."; exit 1; }
[ -f hello.txt ] || { echo "hello.txt is gone. Copy it instead of moving it."; exit 1; }
[ "$(cat hello.txt)" = "$(cat hello_copy.txt)" ] || { echo "hello_copy.txt does not have the same content as hello.txt."; exit 1; }
echo "hello_copy.txt is a copy of hello.txt."
