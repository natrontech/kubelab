```bash
kubectl exec client -n {{ns}} -- wget -qO- http://server:{{port}} > /root/output.txt
cat /root/output.txt
```

The cluster DNS resolves the name `server` to the cluster IP of the Service `server`, and the Service forwards the request to the server pod. The `>` redirect is outside the `kubectl exec` command, so the shell on your terminal writes the file.
