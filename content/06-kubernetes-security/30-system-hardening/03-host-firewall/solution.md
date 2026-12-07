Write the table to a file and load it:

```bash
cat > /etc/nftables-{{table}}.nft <<'NFT'
table inet {{table}} {
  chain input {
    type filter hook input priority filter; policy accept;
    iifname "lo" accept
    tcp dport {{port}} drop
  }
}
NFT
nft -f /etc/nftables-{{table}}.nft
nft list table inet {{table}}
```

Then test both sides:

```bash
nc -z -w 2 127.0.0.1 {{port}}
kubectl -n fw-{{table}} exec probe -- nc -z -w 2 <node address> {{port}}
```

The first succeeds, the second times out.

`hook input` puts the chain on the path of every packet addressed to the node itself. Packets that the node forwards to pods take the `forward` hook and never reach this chain. The family `inet` covers IPv4 and IPv6 with one rule. A table of family `ip` would leave the port open over IPv6.

A connection from a program on the node to `127.0.0.1`, or to one of the node's own addresses, never leaves the node: it arrives on the loopback interface `lo`. A pod's connection arrives on the bridge `cni0`, and a connection from another host on `eth0`. The rule `iifname "lo" accept` lets the node's own programs through, and `tcp dport {{port}} drop` stops everything else. `ip saddr 127.0.0.1` would not do the same job: a program on the node that connects to the node's own address does not come from `127.0.0.1`.

The policy stays `accept`, so the chain drops only what its rules name. k3s keeps its own tables (`ip filter`, `ip nat` and their IPv6 twins), and each table's chains run on their own. An accept in your chain does not override a drop in theirs, and the other way round. The priority decides only the order.

A NetworkPolicy would not do the job. It controls traffic to and from pods, not traffic to a program on the node, and it does nothing about other hosts.

`nft` changes are gone after a reboot. On Debian, `nftables.service` loads `/etc/nftables.conf` at boot. Add `include "/etc/nftables-{{table}}.nft"` there and run `systemctl enable nftables`. Debian's default `/etc/nftables.conf` starts with `flush ruleset`. That is harmless at boot, before k3s starts, but `systemctl restart nftables` on a running node also deletes the rules of k3s until it writes them again.
