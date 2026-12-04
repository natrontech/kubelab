#!/bin/bash
set -e
mkdir -p ~/exercise
rm -rf ~/exercise/linux-basics
mkdir ~/exercise/linux-basics
cd ~/exercise/linux-basics
echo "Hello, World!" > hello.txt
echo "This is a test file." > test.txt
: > empty.txt
echo "You found the hidden file." > .hidden
