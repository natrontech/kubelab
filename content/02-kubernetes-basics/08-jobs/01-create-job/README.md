Run a one-off task as a Job. A Job starts a Pod, waits until its command finishes, and records whether it succeeded.

- Name: `update-servers`
- Namespace: `updates`
- Image: `busybox:1.37`
- Command: `echo "Updating servers"`
- The Job must complete successfully.
