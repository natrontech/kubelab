#!/bin/bash
mkdir -p ~/exercise
helm version --template '{{.Version}}' > ~/exercise/helm_version.txt
