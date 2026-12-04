#!/bin/bash
set -e
cd ~/exercise/file-editing
# Same edit as in the interactive session, run through vim's ex mode.
vim -es -c '%s/^Replace this line\.$/Successfully edited with vim./' -c 'wq' editme.txt
cat editme.txt
