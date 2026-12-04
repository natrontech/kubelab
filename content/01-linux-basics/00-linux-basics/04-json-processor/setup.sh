#!/bin/bash
set -e
mkdir -p ~/exercise
rm -rf ~/exercise/jq-basics
mkdir ~/exercise/jq-basics
cat > ~/exercise/jq-basics/sample.json <<'JSON'
{
  "name": "John Doe",
  "age": 30,
  "is_student": false,
  "hobbies": ["reading", "jogging", "coding"],
  "address": {
    "street": "123 Main St",
    "city": "Anytown",
    "zip": "12345"
  }
}
JSON
