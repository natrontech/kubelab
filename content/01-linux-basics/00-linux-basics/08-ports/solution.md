```bash
cd ~/exercise/ports
ss -tlnp | grep inventory-api
echo {{port}} > port.txt
curl -s http://localhost:{{port}}/ > response.txt
cat response.txt
```

`ss -tlnp` lists listening TCP sockets with numeric ports and the program that owns each one. The line for `inventory-api` shows `*:{{port}}` under `Local Address:Port`: the service accepts connections on port {{port}} on every address of the machine. `curl` sends a GET request and prints only the body. `-s` hides the progress bar. Without `-p`, ss still lists the ports, but not the programs behind them.
