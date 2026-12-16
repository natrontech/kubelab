Edit a text file with a terminal editor. Both nano and vim are installed. New to both? Take nano: it lists its shortcuts at the bottom of the screen.

Open the file with `nano ~/exercise/file-editing/editme.txt` or `vim ~/exercise/file-editing/editme.txt`.

- **nano:** type your change. **Ctrl O**, then Enter, saves. **Ctrl X** quits.
- **vim:** press `i` to type, Esc to stop typing, then `:wq` and Enter to save and quit. Stuck? Press Esc, type `:q!` and Enter: vim quits without saving. Read more in the [Vim user manual](https://vimhelp.org/usr_01.txt.html).

## Requirements

- Replace the line `Replace this line.` in `~/exercise/file-editing/editme.txt` with `Successfully edited with nano.` or `Successfully edited with vim.`. Name the editor you used.
- Keep the first line as it is.
- Save the file and exit the editor.
