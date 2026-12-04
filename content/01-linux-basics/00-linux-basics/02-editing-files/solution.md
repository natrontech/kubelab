With nano:

```bash
nano ~/exercise/file-editing/editme.txt
# go to the second line, delete it, type: Successfully edited with nano.
# Ctrl+O, Enter to save, Ctrl+X to exit
```

With vim:

```bash
vim ~/exercise/file-editing/editme.txt
# go to the second line, type cc, then: Successfully edited with vim.
# Esc, then :wq and Enter
```

Both editors work on a copy in memory and only change the file when you save. In vim, `cc` replaces the whole current line. The same edit also runs without the editor screen: `vim -es -c '%s/^Replace this line\.$/Successfully edited with vim./' -c wq editme.txt`.
