Every request to a cluster goes through the API server, so its access rules decide how far an attacker gets. These exercises close the doors that are open by accident: a ServiceAccount with more rights than its app needs, tokens mounted into pods that never use them, and an API server that answers requests without credentials.

## You will learn how to
- Cut a ServiceAccount down to least privilege with a Role and a RoleBinding
- Keep ServiceAccount tokens out of pods that do not need them
- Turn off anonymous access to the API server
