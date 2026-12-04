Create a Secret that holds database credentials. Secrets store sensitive values, separate from Pod specs and ConfigMaps.

- Name: `db-config`
- Namespace: `orange`
- Type: generic (`Opaque`)
- Key `USERNAME` with the value `admin`
- Key `PASSWORD` with the value `supersafe`
