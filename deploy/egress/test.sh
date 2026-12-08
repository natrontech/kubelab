#!/bin/sh
# Runs resolver, proxy, mirror and meter in Docker the way the platform pod
# does (one network namespace) and checks the allowlist from a client container.
# Needs Docker and internet access. IPv4 here; production answers AAAA.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
net=kubelab-egress-test
addr=172.31.53.2
mirror=mirror.kubelab.test
work=$(mktemp -d)
# The images come from the manifest, so a bump there is what this test runs.
img() { sed -n "s#^[[:space:]]*image: \(.*$1.*\)#\1#p" "$here/egress.yaml" | head -n 1; }
COREDNS=$(img coredns/coredns)
NGINX=$(img nginx)
ZOT=$(img project-zot/zot)

cleanup() {
	docker rm -f egress-dns egress-proxy egress-mirror egress-meter >/dev/null 2>&1 || true
	docker network rm $net >/dev/null 2>&1 || true
	rm -rf "$work"
}
trap cleanup EXIT
cleanup
mkdir -p "$work/conf" "$work/tls"

openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 1 \
	-subj "/CN=$mirror" -addext "subjectAltName=DNS:$mirror" \
	-keyout "$work/tls/tls.key" -out "$work/tls/tls.crt" 2>/dev/null
chmod 644 "$work/tls/tls.key"
EGRESS_ADDR=$addr MIRROR_HOST=$mirror GATEWAY_HOST=gateway.kubelab.test GATEWAY_ADDR=192.0.2.80 ZOT_TLS_DIR=/tls ZOT_HUB_CREDENTIALS=/nonexistent \
	sh "$here/render.sh" "$here/allowlist.txt" "$work/conf"
# The configs reference their own directory: mount it at the same path.
docker network create --subnet 172.31.53.0/24 $net >/dev/null
# Same hardening as the platform pod: read-only root, minimal capabilities.
hard="--read-only --tmpfs /tmp --security-opt no-new-privileges --cap-drop ALL"
docker run -d --name egress-dns --network $net --ip $addr -v "$work/conf:$work/conf:ro" \
	$hard --cap-add NET_BIND_SERVICE --user 0 $COREDNS -conf "$work/conf/Corefile" >/dev/null
# The meter is `lab meter` from the lab image, as in the pod.
docker build -q -f "$here/../../services/lab/Dockerfile" -t kubelab-lab:egress-test "$here/../.." >/dev/null
docker run -d --name egress-meter --network container:egress-dns $hard --user 65532 -e LAB_METER_TOKEN=egress-test kubelab-lab:egress-test meter >/dev/null
docker run -d --name egress-proxy --network container:egress-dns -v "$work/conf:$work/conf:ro" \
	$hard --cap-add NET_BIND_SERVICE --cap-add SETUID --cap-add SETGID --cap-add CHOWN $NGINX nginx -c "$work/conf/nginx.conf" -g 'daemon off;' >/dev/null
docker run -d --name egress-mirror --network container:egress-dns -v "$work/conf:$work/conf:ro" -v "$work/tls:/tls:ro" \
	$hard --tmpfs /var/lib/zot --user 65532 $ZOT serve "$work/conf/zot.json" >/dev/null
printf 'FROM alpine:3.22\nRUN apk add --no-cache curl bind-tools\n' | docker build -q -t kubelab-egress-client - >/dev/null
sleep 2

fail=0
check() { # name, expected substring, command...
	name=$1 want=$2
	shift 2
	got=$(docker run --rm --network $net --dns $addr -v "$work/tls:/tls:ro" kubelab-egress-client sh -c "$*" 2>&1 || true)
	case $got in
	*"$want"*) echo "ok   $name" ;;
	*) echo "FAIL $name: want '$want', got: $(printf '%s' "$got" | tail -3)"; fail=1 ;;
	esac
}
check "allowlisted name resolves to the egress address" "$addr" "dig +short github.com @$addr"
check "the gateway resolves to itself, not the proxy" "192.0.2.80" "dig +short gateway.kubelab.test @$addr"
check "AAAA-only in production, A here: no other records" "NOERROR" "dig MX github.com @$addr | grep status"
check "unknown name is NXDOMAIN" "NXDOMAIN" "dig example.com @$addr | grep status"
check "HTTPS to an allowlisted name passes" "HTTP/2 200" "curl -sI https://dl.k8s.io/release/stable.txt -L | grep -i '^HTTP/2 200'"
check "HTTPS by SNI to an unlisted name is cut" "curl: (35)" "curl -sS --resolve example.com:443:$addr https://example.com"
check "HTTP to an allowlisted name passes" "200" "curl -s -o /dev/null -w '%{http_code}' http://deb.debian.org/debian/dists/stable/Release"
check "HTTP to an unlisted name is refused" "403" "curl -s -o /dev/null -w '%{http_code}' --resolve example.com:80:$addr http://example.com/"
check "mirror pulls on demand" "200" "curl -s -o /dev/null -w '%{http_code}' --cacert /tls/tls.crt -H 'Accept: application/vnd.oci.image.index.v1+json' https://$mirror/v2/docker.io/library/busybox/manifests/latest"
# k3s's own images on Docker Hub still use Docker media types.
check "mirror pulls Docker media types" "200" "curl -s -o /dev/null -w '%{http_code}' --cacert /tls/tls.crt -H 'Accept: application/vnd.docker.distribution.manifest.list.v2+json' https://$mirror/v2/docker.io/rancher/mirrored-pause/manifests/3.10.2"
check "mirror refuses pushes" "40" "curl -s -o /dev/null -w '%{http_code}' --cacert /tls/tls.crt -X POST https://$mirror/v2/docker.io/library/evil/blobs/uploads/"
# The meter counts per VM: a /64 in production, one address here. One client with a fixed address.
docker run --rm --network $net --ip 172.31.53.200 --dns $addr kubelab-egress-client sh -c "
	dig +short github.com @$addr; dig refused.example @$addr
	curl -s https://dl.k8s.io/release/stable.txt
	curl -s --resolve evil.example:443:$addr https://evil.example
	curl -s -H 'Host: 10.43.0.1' http://$addr/" >/dev/null 2>&1 || true
sleep 1
meter="curl -s -H 'Authorization: Bearer egress-test' 'http://$addr:9180/vm?prefix=172.31.53.200/32&since=0"
check "meter counts denied connects, internal targets and refused lookups" '"proxyDenied":2,"internal":1,"dnsRefused":1' "$meter'"
check "meter gives refused names only when asked" '"denied":["10.43.0.1","evil.example"],"refused":["refused.example"]' "$meter&names=1'"
check "meter keeps names out of the counts" '"refusedNames":3}' "$meter'"
check "meter answers only the orchestrator's token" "401" "curl -s -o /dev/null -w '%{http_code}' 'http://$addr:9180/vm?prefix=172.31.53.200/32&since=0&names=1'"
# Docker Hub images come from Google's cache first, so no Docker Hub account is needed.
jq -e '.extensions.sync.registries[] | select(.content[0].destination == "/docker.io") | .urls | index("https://mirror.gcr.io") == 1' "$work/conf/zot.json" >/dev/null &&
	echo "ok   Docker Hub images come from mirror.gcr.io first" || { echo "FAIL zot has no mirror.gcr.io for docker.io"; fail=1; }
jq -e 'all(.extensions.sync.registries[]; .manifestCheckInterval == "1h")' "$work/conf/zot.json" >/dev/null &&
	echo "ok   known tags are served locally for an hour" || { echo "FAIL a registry has no manifestCheckInterval"; fail=1; }
# Without the Docker Hub Secret zot pulls anonymously; with it, zot.json names the file.
hub=$(grep -c credentialsFile "$work/conf/zot.json" || true)
mkdir -p "$work/hub"
for bad in '{"registry-1.docker.io": {}}' '{"registry-1.docker.io": {}, "mirror.gcr.io": {"username": "a", "password": "t"}}'; do
	echo "$bad" >"$work/hub/credentials.json"
	EGRESS_ADDR=$addr MIRROR_HOST=$mirror GATEWAY_HOST=gateway.kubelab.test GATEWAY_ADDR=192.0.2.80 ZOT_HUB_CREDENTIALS="$work/hub/credentials.json" \
		sh "$here/render.sh" "$here/allowlist.txt" "$work/hub/conf" 2>&1 >/dev/null | grep -q 'needs an empty mirror.gcr.io entry' &&
		echo "ok   render.sh refuses a Docker Hub login that would also go to mirror.gcr.io" ||
		{ echo "FAIL render.sh accepts $bad"; fail=1; }
done
echo '{"registry-1.docker.io": {}, "mirror.gcr.io": {"username": "", "password": ""}}' >"$work/hub/credentials.json"
EGRESS_ADDR=$addr MIRROR_HOST=$mirror GATEWAY_HOST=gateway.kubelab.test GATEWAY_ADDR=192.0.2.80 ZOT_HUB_CREDENTIALS="$work/hub/credentials.json" \
	sh "$here/render.sh" "$here/allowlist.txt" "$work/hub/conf"
jq -e .extensions.sync.credentialsFile "$work/hub/conf/zot.json" >/dev/null || fail=1
case "$hub $(grep -c credentialsFile "$work/hub/conf/zot.json")" in
"0 1") echo "ok   zot logs in to Docker Hub only with the credentials file" ;;
*) echo "FAIL zot credentials: want '0 1', got '$hub $(grep -c credentialsFile "$work/hub/conf/zot.json")'"; fail=1 ;;
esac
[ $fail = 0 ] || { docker logs egress-mirror 2>&1 | tail -5; docker logs egress-proxy 2>&1 | tail -5; docker logs egress-meter 2>&1 | tail -5; }
exit $fail
