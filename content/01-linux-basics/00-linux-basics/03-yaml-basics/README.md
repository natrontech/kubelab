Edit a YAML file and keep its structure valid. Kubernetes manifests are YAML, so you will do this a lot. The file is `~/exercise/yaml-basics/sample.yaml`. Read more in the [yq documentation](https://mikefarah.gitbook.io/yq/).

## Requirements

- Set `is_student` to the boolean `true`.
- Add `{{hobby}}` to the `hobbies` list. Keep the other hobbies.
- Set `zip` under `address` to `{{zip}}`.
- The file stays valid YAML.
