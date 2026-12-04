#!/bin/bash
set -e
cd ~/exercise/yaml-basics
yq -i '.is_student = true | .hobbies += ["dancing"] | .address.zip = "67890"' sample.yaml
cat sample.yaml
