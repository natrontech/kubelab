#!/bin/bash
set -e
mkdir -p ~/exercise
rm -rf ~/exercise/grep-basics
mkdir ~/exercise/grep-basics
cat > ~/exercise/grep-basics/sample.txt <<'TXT'
Hello World!
This is a sample text file.
It contains several lines of text.
Say hello to grep. It is case-sensitive.
There are some repeated words in this file.
Hello again!
grep is a powerful tool.
You can use grep to search for specific patterns.
Have fun learning grep!
TXT
