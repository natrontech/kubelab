Create a ConfigMap that holds two settings for a web server. [ConfigMaps](https://kubernetes.io/docs/concepts/configuration/configmap/) store non-secret configuration as key-value pairs.

- Name: `{{cm}}`
- Namespace: `{{ns}}`
- Key `background` with the value `{{background}}`
- Key `title` with the value `{{heading}}`
