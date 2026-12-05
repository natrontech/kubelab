Use [`jq`](https://jqlang.org/manual/) to change a JSON file from the command line. kubectl prints JSON with `-o json`, and jq is the usual tool to filter and change it. The file is `~/exercise/jq-basics/sample.json`.

## Requirements

- Add `"{{hobby}}"` to the `hobbies` array. Keep the other hobbies.
- Set `address.zip` to the string `"{{zip}}"`.
- `sample.json` stays valid JSON.
