```bash
cat > ~/exercise/scripts/bin/{{script}} <<'EOF'
#!/bin/bash
echo "$GREETING, $1!"
EOF
chmod +x ~/exercise/scripts/bin/{{script}}

cat > ~/.bashrc.d/scripts.sh <<'EOF'
export PATH="$HOME/exercise/scripts/bin:$PATH"
export GREETING={{greeting}}
EOF
source ~/.bashrc.d/scripts.sh
{{script}} Anna
```

The shebang line `#!/bin/bash` tells the kernel which program runs the script, and `chmod +x` lets you start it like any other command. Inside the script, `$1` is the first argument. `$GREETING` comes from the environment the script inherits. The shell looks for commands in the directories on `PATH` from left to right, so the new directory goes in front. `export` puts a variable into the environment of every program the shell starts. Without it, `GREETING` only exists in the shell itself, and the script prints `, Anna!`. Inside double quotes the shell does not expand `~`, so the file uses `$HOME`.
