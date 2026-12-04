YAML uses indentation for structure. Items of a list start with `- ` and have the same indentation as their siblings. Use spaces, never tabs.

---

Open the file with `nano` or `vim`. `true` without quotes is a boolean. `'true'` in quotes is a string. After saving, `yq . sample.yaml` prints the file or shows where the syntax breaks.

---

The relevant lines must look like this:

```yaml
is_student: true
hobbies:
  - reading
  - jogging
  - coding
  - dancing
address:
  zip: '67890'
```
