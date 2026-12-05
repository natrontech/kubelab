Find out which program listens on which port, and talk to it. A small web service called `inventory-api` runs on this machine. Nobody wrote down its TCP port. Read more about `ss` in [ss(8)](https://man7.org/linux/man-pages/man8/ss.8.html).

## Requirements

- Find the TCP port that `inventory-api` listens on. Write the number to `~/exercise/ports/port.txt`. The file holds only the number.
- Send an HTTP GET request for `/` to that port with `curl`. Save the body of the answer to `~/exercise/ports/response.txt`.

## Also try

- `ss -tlnp` also lists k3s. Which ports does it listen on?
- `curl -i` prints the HTTP headers too. `curl -v` shows the whole conversation.
- `inventory-api` also answers on `/healthz`.
