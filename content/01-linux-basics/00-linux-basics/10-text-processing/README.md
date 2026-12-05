Answer questions about a log file with a pipeline of small tools, and change a config file without an editor. The files are in `~/exercise/text`: an access log of a web server and its config file. Read more in the [GNU Awk User's Guide](https://www.gnu.org/software/gawk/manual/gawk.html). The VM runs mawk, which knows the same basics.

## Requirements

- Find the client IP address that sent the most requests in `access.log`. Write only the address to `~/exercise/text/top-client.txt`.
- Count the requests per HTTP status code. Write the result to `~/exercise/text/status-counts.txt`: one line per status code, the number of requests first, then the code. `uniq -c` prints this format.
- Change the line `log_level = debug` in `server.conf` to `log_level = {{level}}` with `sed`. Keep every other line.

## Also try

- Run `uniq -c` on the IP addresses without `sort` first. Why does the same address show up many times?
- Which path returned status 404 most often?
- `sed 's/old/new/' file` without `-i` prints the changed text and leaves the file alone. Use it to test an expression first.
