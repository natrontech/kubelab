```bash
cd ~/exercise/grep-basics
grep 'Hello' sample.txt > hello_lines.txt
grep -c 'Hello' sample.txt > hello_count.txt
```

grep prints each line that contains the pattern, in file order. `-c` counts those lines instead. The search is case-sensitive, so the line with `hello` does not count. `grep -i` would ignore case.
