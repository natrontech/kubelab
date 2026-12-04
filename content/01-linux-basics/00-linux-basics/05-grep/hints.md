`grep PATTERN FILE` prints every line of FILE that contains PATTERN. The shell operator `>` writes the output of a command to a file.

---

grep is case-sensitive unless you pass `-i`, so `Hello` does not match `hello`. The option `-c` prints the number of matching lines instead of the lines.

---

```bash
cd ~/exercise/grep-basics
grep 'Hello' sample.txt > hello_lines.txt
```

For the count, run the same search with `-c` and redirect it to `hello_count.txt`.
