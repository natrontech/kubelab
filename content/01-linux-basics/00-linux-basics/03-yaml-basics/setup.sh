#!/bin/bash
set -e
mkdir -p ~/exercise
rm -rf ~/exercise/yaml-basics
mkdir ~/exercise/yaml-basics
cat > ~/exercise/yaml-basics/sample.yaml <<'YAML'
name: John Doe
age: 30
is_student: false
hobbies:
  - reading
  - jogging
  - coding
address:
  street: 123 Main St
  city: Anytown
  zip: '12345'
YAML
