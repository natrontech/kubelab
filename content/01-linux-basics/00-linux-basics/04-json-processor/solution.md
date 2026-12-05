```bash
cd ~/exercise/jq-basics
jq '.hobbies += ["{{hobby}}"]' sample.json > tmp.json && mv tmp.json sample.json
jq '.address.zip = "{{zip}}"' sample.json > tmp.json && mv tmp.json sample.json
```

jq reads the file, applies the filter and prints the new document. `+=` appends to the array and `=` replaces a value, so the rest of the document stays the same. The temporary file is needed because `> sample.json` would empty the file before jq reads it.
