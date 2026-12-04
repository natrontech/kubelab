# test.txt is renamed to test_moved.txt
cd ~/exercise/linux-basics 2>/dev/null || { echo "~/exercise/linux-basics is missing. Reset the exercise."; exit 1; }
[ -f test_moved.txt ] || { echo "test_moved.txt does not exist yet."; exit 1; }
[ ! -e test.txt ] || { echo "test.txt still exists. Rename it instead of copying it."; exit 1; }
grep -qx "This is a test file." test_moved.txt || { echo "test_moved.txt does not have the content of the old test.txt."; exit 1; }
echo "test.txt is now test_moved.txt."
