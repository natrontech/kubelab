# /root/survived.txt has the right answer
f=/root/survived.txt
if [ ! -f "$f" ]; then
  echo "$f does not exist."
  exit 1
fi
answer=$(tr -d '[:space:]' < "$f" | tr '[:upper:]' '[:lower:]')
case "$answer" in
  no)
    echo "Correct: an emptyDir volume is deleted together with its pod."
    exit 0 ;;
  yes)
    echo "Not quite. Delete the pod again and look for the file in the new pod."
    exit 1 ;;
esac
echo "$f must contain yes or no."
exit 1
