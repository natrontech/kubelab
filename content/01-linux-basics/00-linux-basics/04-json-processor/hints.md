`jq '.address' sample.json` prints part of the file. jq can also change values: `=` sets a value and `+=` appends to an array. jq never edits the file itself. It prints the result.

---

The filter `.hobbies += ["dancing"]` appends to the array. Do not redirect into the file you are reading (`jq ... sample.json > sample.json`): the shell empties the file before jq reads it. Write to a temporary file and then `mv` it over the original.

---

```bash
cd ~/exercise/jq-basics
jq '.hobbies += ["dancing"]' sample.json > tmp.json && mv tmp.json sample.json
```

The zip code works the same way with `.address.zip = "67890"`.
