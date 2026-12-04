#!/bin/bash
set -e
cd ~/exercise/jq-basics
jq '.hobbies += ["dancing"]' sample.json > tmp.json && mv tmp.json sample.json
jq '.address.zip = "67890"' sample.json > tmp.json && mv tmp.json sample.json
jq . sample.json
