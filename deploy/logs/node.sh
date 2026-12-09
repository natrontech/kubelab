#!/bin/sh
# Node settings for central logs (ADR 0024). deploy/platform.sh runs this on
# the platform node at every deploy, so old and new nodes get the same.
# Idempotent: k3s restarts only when the audit settings changed (pods keep
# running, the API is away for a few seconds), and Traefik rolls only when its
# access log was off (open terminals reconnect). If k3s does not come back, the
# audit settings are removed again and the deploy stops.
set -eu

# The Kubernetes audit log, level Metadata: who did what to which object,
# never a request or response body. It records people (the admin kubeconfig)
# and every shell or tunnel into a pod. The cluster's own parts read and
# write all day and are left out, so a service account that reads a Secret
# leaves no line. The file itself keeps each request's URL, and for a shell
# that is its command: it stays on the node, readable by root only, and the
# collector does not forward the URL.
install -d -m 700 /var/lib/rancher/k3s/server/logs
install -d /etc/rancher/k3s/config.yaml.d
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cat >"$tmp/audit.yaml" <<'EOF'
apiVersion: audit.k8s.io/v1
kind: Policy
omitStages: [RequestReceived]
rules:
  - level: Metadata
    resources:
      - { group: '', resources: [pods/exec, pods/attach, pods/portforward] }
  - level: None
    userGroups: ['system:nodes', 'system:serviceaccounts']
  - level: None
    users: ['system:apiserver', 'system:kube-controller-manager', 'system:kube-scheduler', 'system:kube-proxy', 'system:k3s-controller', 'system:k3s-supervisor', 'k3s-cloud-controller-manager']
  - level: None
    resources:
      - { group: '', resources: [events] }
      - { group: events.k8s.io, resources: [events] }
      - { group: coordination.k8s.io, resources: [leases] }
  - level: None
    nonResourceURLs: ['/healthz*', '/readyz*', '/livez*', '/version', '/api*', '/openapi*']
  - level: Metadata
EOF
# 30 days at most, like every other log on the node (privacy policy).
cat >"$tmp/kubelab-audit.yaml" <<'EOF'
kube-apiserver-arg:
  - audit-log-path=/var/lib/rancher/k3s/server/logs/audit.log
  - audit-policy-file=/var/lib/rancher/k3s/server/audit.yaml
  - audit-log-maxage=30
  - audit-log-maxbackup=3
  - audit-log-maxsize=50
EOF
changed=
put() { # file, destination
	cmp -s "$1" "$2" && return 0
	install -m 600 "$1" "$2"
	changed=1
}
put "$tmp/audit.yaml" /var/lib/rancher/k3s/server/audit.yaml
put "$tmp/kubelab-audit.yaml" /etc/rancher/k3s/config.yaml.d/kubelab-audit.yaml
ready() {
	for _ in $(seq 60); do
		k3s kubectl get --raw /readyz >/dev/null 2>&1 && return 0
		sleep 2
	done
	return 1
}
if [ -n "$changed" ]; then
	# The restarts are bounded and never fatal: ready decides, also when k3s exits at start or hangs.
	timeout 300 systemctl restart k3s || true
	if ! ready || ! [ -e /var/lib/rancher/k3s/server/logs/audit.log ]; then
		rm -f /etc/rancher/k3s/config.yaml.d/kubelab-audit.yaml
		timeout 300 systemctl restart k3s || true
		ready || echo "node: k3s is still not ready" >&2
		echo "node: k3s did not start with the audit log. The setting is removed again." >&2
		exit 1
	fi
	echo "node: Kubernetes audit log on, k3s restarted"
fi

# Traefik's access log as JSON on stdout, without headers and query strings:
# sign-in links and terminal tokens travel in query strings. The file is the
# HelmChartConfig cloud-init wrote; k3s applies it again when it changes.
f=/var/lib/rancher/k3s/server/manifests/traefik-config.yaml
if ! grep -q '^    accessLog:' "$f"; then
	sed -i '/^  valuesContent: |-$/a\    accessLog:\n      enabled: true\n      format: json\n      fields:\n        headers: { defaultMode: drop }\n        queryParameters: { defaultMode: drop }' "$f"
	grep -q '^    accessLog:' "$f" || { echo "node: could not add the access log to $f" >&2; exit 1; }
	# k3s applies the file within seconds and Helm rolls Traefik. Wait for it,
	# so the deploy's checks do not run into the rollout.
	on() { k3s kubectl -n kube-system get deploy traefik -o jsonpath='{.spec.template.spec.containers[0].args}' 2>/dev/null | grep -q -- --accesslog=true; }
	for _ in $(seq 60); do
		on && break
		sleep 2
	done
	if on && k3s kubectl -n kube-system rollout status deploy/traefik --timeout=180s >/dev/null; then
		echo "node: Traefik access log on"
	else
		echo "node: WARN Traefik has not rolled out with the access log" >&2
	fi
fi
