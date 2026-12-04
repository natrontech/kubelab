The pod `server` runs a small web server that returns a random number. Use the pod `client` to fetch that number through the Service `server`, and save it to a file.

- Namespace: `exercise`
- Call the Service `server` on port `1234` from inside the pod `client`.
- File: `/root/output.txt` on your terminal, not inside the pod
- Content: only the number
