# flag.txt holds the decrypted flag
f=~/exercise/flag.txt
[ -f "$f" ] || { echo "$f does not exist yet."; exit 1; }
want=$(kubectl get namespace enigma-realm -o jsonpath='{.metadata.annotations.kubelab\.io/flag-sha256}' 2>/dev/null)
[ -n "$want" ] || { echo "The namespace enigma-realm is missing or incomplete. Reset the exercise."; exit 1; }
got=$(tr -d '[:space:]' < "$f" | sha256sum | cut -d' ' -f1)
[ "$got" = "$want" ] || { echo "flag.txt does not hold the right flag. Check the fragment order and the openssl options."; exit 1; }
echo "flag.txt holds the right flag."
