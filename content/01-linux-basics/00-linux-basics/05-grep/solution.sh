#!/bin/bash
set -e
cd ~/exercise/grep-basics
grep 'Hello' sample.txt
grep 'Hello' sample.txt > hello_lines.txt
grep -c 'Hello' sample.txt > hello_count.txt
cat hello_count.txt
