Use a label selector to find the pods you care about among many others. Many pods run in the namespace `chaos`, and only some of them are important.

## Requirements

- Count the pods in the namespace `chaos` that have the label `important=true`.
- Write the number to `~/exercise/important_pods.txt`. The file contains only the number.
