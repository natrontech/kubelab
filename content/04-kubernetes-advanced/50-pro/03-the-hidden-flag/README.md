Explore the namespace `{{ns}}`, collect the pieces of a secret key and decrypt a hidden flag. You need `kubectl exec`, [JSONPath](https://kubernetes.io/docs/reference/kubectl/jsonpath/) and `openssl`.

## Requirements

- Three pods each hold one key fragment in the file `/tmp/fragment.txt`.
- Join the fragments in pod order (1, 2, 3) with `-` between them. The result is the key.
- The ConfigMap `cipher-map` holds the encrypted flag. It was encrypted with `openssl enc -aes-256-cbc -pbkdf2 -a -A`, with the key as the password.
- Write the decrypted flag to `~/exercise/flag.txt`.
