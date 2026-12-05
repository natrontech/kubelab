Pack a directory into a compressed archive, look inside an archive and take one file out of it. `tar` with gzip is the usual format for backups and releases on Linux. The files are in `~/exercise/archives`. Read more in the [GNU tar manual](https://www.gnu.org/software/tar/manual/tar.html).

## Requirements

- Create `~/exercise/archives/project.tar.gz`, a gzip-compressed tar archive of the directory `project`. The paths in the archive start with `project/`. Leave out the subdirectory `project/{{skip}}`.
- Write the names of all entries in `backup.tar.gz` to `~/exercise/archives/contents.txt`, one per line, as `tar` lists them.
- Extract only `config/{{file}}` from `backup.tar.gz` into the directory `~/exercise/archives/restore`. The file keeps its path: `restore/config/{{file}}`.

## Also try

- Compare the sizes of `project` and `project.tar.gz` with `du -sh project` and `ls -lh project.tar.gz`.
- `tar -tvzf` lists the entries with mode, owner, size and date, like `ls -l`.
- Print one file from an archive without extracting it: `tar -xzOf backup.tar.gz config/{{file}}`.
