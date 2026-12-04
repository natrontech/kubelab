#!/bin/bash
set -e
mkdir -p ~/exercise
rm -rf ~/exercise/file-editing
mkdir ~/exercise/file-editing
printf '%s\n' "Welcome to the file editing exercise." "Replace this line." > ~/exercise/file-editing/editme.txt
