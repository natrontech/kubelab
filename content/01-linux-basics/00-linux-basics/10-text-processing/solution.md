```bash
cd ~/exercise/text
awk '{print $1}' access.log | sort | uniq -c | sort -rn | head -n 1 | awk '{print $2}' > top-client.txt
awk '{print $9}' access.log | sort | uniq -c > status-counts.txt
sed -i 's/^log_level = .*/log_level = {{level}}/' server.conf
```

`awk '{print $1}'` prints the first field of each line, the client address. `uniq -c` only merges lines that follow each other, so `sort` groups equal addresses first. `sort -rn` orders the counts as numbers, highest first, and `head -n 1` keeps the winner. The last `awk` drops the count. `cut -d' ' -f1` would pick the address too. Field 9 is the status code, so the same pipeline without the ranking counts the codes. `sed -i` edits the file in place. `^log_level = .*` matches the whole line, whatever its value was.
