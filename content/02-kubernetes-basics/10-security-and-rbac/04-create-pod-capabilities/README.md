Give a container one extra Linux capability, so that it may set the system clock without running fully privileged.

- Pod name: `{{pod}}`
- Namespace: `{{ns}}`
- Image: `nginx:1.29-alpine`
- Add the capability `SYS_TIME` to the container.
