Edit the file with `nano ~/exercise/yaml-basics/sample.yaml` so it reads:

```yaml
name: John Doe
age: 30
is_student: true
hobbies:
  - reading
  - jogging
  - coding
  - dancing
address:
  street: 123 Main St
  city: Anytown
  zip: '67890'
```

Or make all three changes with `yq`:

```bash
yq -i '.is_student = true | .hobbies += ["dancing"] | .address.zip = "67890"' ~/exercise/yaml-basics/sample.yaml
```

The new list item needs the same indentation as the other items, or YAML reads it as a different structure. `zip` stays indented under `address`, so it remains a field of the address.
