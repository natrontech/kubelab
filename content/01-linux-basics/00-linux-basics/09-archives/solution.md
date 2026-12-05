```bash
cd ~/exercise/archives
tar -czf project.tar.gz --exclude=project/{{skip}} project
tar -tzf project.tar.gz
tar -tzf backup.tar.gz > contents.txt
tar -xzf backup.tar.gz -C restore config/{{file}}
```

`c` creates an archive, `z` compresses it with gzip and `f` names the file. tar stores each path as you name it on the command line, so archiving `project` from its parent directory gives paths that start with `project/`. `--exclude` takes a pattern and leaves out every matching path. In GNU tar it only applies to the directories named after it. `t` lists the entries without extracting them. When you name a member after `x`, tar extracts only that member. `-C restore` changes into `restore` first, so the file lands in `restore/config/{{file}}`.
