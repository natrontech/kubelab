Create a Secret that holds database credentials. Secrets store sensitive values, separate from Pod specs and ConfigMaps.

- Name: `{{secret}}`
- Namespace: `{{ns}}`
- Type: generic (`Opaque`)
- Key `USERNAME` with the value `{{user}}`
- Key `PASSWORD` with the value `{{password}}`
