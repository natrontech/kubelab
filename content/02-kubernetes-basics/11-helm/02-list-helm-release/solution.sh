#!/bin/bash
helm ls -n podinfo
helm ls -n podinfo -o json | jq -r '.[0] | [.name, .namespace, .revision, .chart, .app_version] | join(",")' > ~/exercise/helm_release.txt
helm get manifest podinfo -n podinfo > /tmp/manifest-current.yaml
helm get manifest podinfo -n podinfo --revision 2 > /tmp/manifest-revision-2.yaml
diff /tmp/manifest-revision-2.yaml /tmp/manifest-current.yaml || true
