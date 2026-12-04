#!/bin/bash
cat > /tmp/init-patch.yaml <<'EOF'
spec:
  template:
    spec:
      initContainers:
      - name: wait-for-db
        image: postgres:17-alpine
        command:
        - /bin/sh
        - -c
        - |
          until pg_isready -h postgres -U myuser -d mydatabase; do
            echo "Waiting for the database to be available..."
            sleep 2
          done
EOF
kubectl patch deployment myapp -n myapp --patch-file /tmp/init-patch.yaml
