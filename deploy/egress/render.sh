#!/bin/sh
# Renders the egress configs from the allowlist (ADR 0004):
#   Corefile    split DNS: allowlisted names and the mirror resolve to the
#               egress address, the gateway's name to the gateway's address,
#               everything else is NXDOMAIN. Never asks upstream.
#   nginx.conf  SNI proxy on 443 and Host proxy on 80 for allowlisted names;
#               the mirror's name goes to zot.
#               Both the resolver and the proxy also report to `lab meter` on
#               loopback (ADR 0021): refused lookups as dnstap, every
#               connection and request as a syslog line.
#   zot.json    pull-through cache for five registries, read-only. Docker Hub
#               images come from Google's cache mirror.gcr.io first: it has no
#               pull limit. An image it does not hold comes from Docker Hub.
# Usage: render.sh <allowlist> <outdir>
# Env:   EGRESS_ADDR  address learner VMs reach (IPv6 in production)
#        MIRROR_HOST  the mirror's name, also its TLS certificate's name
#        GATEWAY_HOST the gateway's name and GATEWAY_ADDR its address: agents
#                     must reach it directly, or the gateway would see the
#                     proxy's address instead of the VM's /64
#        UPSTREAM_DNS resolver the proxy and zot use (default Quad9)
#        ZOT_TLS_DIR  directory with tls.crt and tls.key (empty: plain HTTP, tests only)
#        ZOT_HUB_CREDENTIALS  Docker Hub login for zot (default /hub/credentials.json);
#                     optional: without it, the images mirror.gcr.io lacks come
#                     from Docker Hub anonymously, under Hub's lower limit
set -eu
list=$1
out=$2
: "${EGRESS_ADDR:?}" "${MIRROR_HOST:?}" "${GATEWAY_HOST:?}" "${GATEWAY_ADDR:?}"
UPSTREAM_DNS=${UPSTREAM_DNS:-9.9.9.9 [2620:fe::fe]}
ZOT_TLS_DIR=${ZOT_TLS_DIR:-}
ZOT_HUB_CREDENTIALS=${ZOT_HUB_CREDENTIALS:-/hub/credentials.json}

names=$(sed 's/#.*//; s/[[:space:]]//g; /^$/d' "$list" | tr 'A-Z' 'a-z' | sort -u)
label='[a-z0-9]([a-z0-9-]*[a-z0-9])?'
if printf '%s\n' "$names" "$MIRROR_HOST" "$GATEWAY_HOST" | grep -Evq "^\.?$label(\.$label)+$"; then
	echo "render.sh: invalid name in $list, MIRROR_HOST or GATEWAY_HOST" >&2
	exit 1
fi

# The pod listens on all its addresses; a Service maps the node's egress
# address to it. IPv4-only Docker in local tests has no [::].
case $EGRESS_ADDR in
*:*) rr=AAAA l443='[::]:443 ipv6only=off' l80='[::]:80 ipv6only=off' ;;
*) rr=A l443=443 l80=80 ;;
esac
case $GATEWAY_ADDR in
*:*) grr=AAAA ;;
*) grr=A ;;
esac
mkdir -p "$out"

zones=$(printf '%s\n' $names "$MIRROR_HOST" | sed 's/^\.//' | sort -u | tr '\n' ' ')
cat >"$out/Corefile" <<EOF
. {
	log . "{remote} denied {name} {type}"
	dnstap tcp://127.0.0.1:6000 full
	template ANY ANY {
		rcode NXDOMAIN
	}
}
$zones{
	template IN $rr {
		answer "{{ .Name }} 60 IN $rr $EGRESS_ADDR"
	}
	template ANY ANY {
		rcode NOERROR
	}
}
$GATEWAY_HOST {
	template IN $grr {
		answer "{{ .Name }} 60 IN $grr $GATEWAY_ADDR"
	}
	template ANY ANY {
		rcode NOERROR
	}
}
EOF

# The proxy resolves upstreams over IPv4 only: k3s's network policy does not
# enforce the egress pod's IPv6 rules (seen on the dev node), so an AAAA
# answer could reach cluster addresses. The IPv4 rules hold.
#
# nginx "hostnames" maps match the allowlist syntax: ".x.org" is x.org and
# every subdomain, "x.org" is that name only.
{
	printf '%s $ssl_preread_server_name:443;\n' $names
	printf '%s 127.0.0.1:5000;\n' "$MIRROR_HOST"
} >"$out/sni.map"
printf '%s 1;\n' $names >"$out/http.map"

cat >"$out/nginx.conf" <<EOF
worker_processes auto;
pid /tmp/nginx.pid;
events { worker_connections 4096; }

stream {
	resolver $UPSTREAM_DNS valid=60s ipv6=off;
	# Key per /64: the first four groups. A "::" inside them stands for
	# zero groups, written out so both spellings of one /64 share a key.
	# IPv4: per address.
	map \$remote_addr \$src {
		"~^(?<p>[0-9a-f]+:[0-9a-f]+:[0-9a-f]+:[0-9a-f]+):" \$p;
		"~^(?<p>[0-9a-f]+:[0-9a-f]+:[0-9a-f]+)::" \$p:0;
		"~^(?<p>[0-9a-f]+:[0-9a-f]+)::" \$p:0:0;
		"~^(?<p>[0-9a-f]+)::" \$p:0:0:0;
		default \$remote_addr;
	}
	map \$ssl_preread_server_name \$upstream {
		hostnames;
		include $out/sni.map;
		default 127.0.0.1:9;
	}
	# For the meter: a fixed token instead of \$upstream, which holds the SNI.
	map \$upstream \$listed {
		127.0.0.1:9 0;
		default 1;
	}
	limit_conn_zone \$src zone=src:10m;
	log_format egress '\$time_iso8601 tls \$remote_addr \$ssl_preread_server_name \$upstream \$status \$bytes_sent \$bytes_received \$session_time';
	access_log /dev/stdout egress;
	# The name goes last: it is the one field a VM chooses, and it may hold spaces.
	log_format meter 'kubelab-meter tls \$remote_addr \$listed \$bytes_received \$bytes_sent \$ssl_preread_server_name';
	access_log syslog:server=127.0.0.1:5514,nohostname,tag=tls meter;
	server {
		listen $l443;
		ssl_preread on;
		# Mirror and proxy share this limit: limit_conn runs before the SNI
		# is read, and containerd keeps a dozen mirror connections open.
		# On the platform node, nftables caps each /64 at 10 MB/s per
		# direction, so the count only guards nginx's connection slots.
		limit_conn src 64;
		proxy_pass \$upstream;
		proxy_connect_timeout 10s;
		proxy_timeout 5m;
		proxy_download_rate 5m;
		proxy_upload_rate 1m;
	}
}

http {
	resolver $UPSTREAM_DNS valid=60s ipv6=off;
	map \$remote_addr \$src {
		"~^(?<p>[0-9a-f]+:[0-9a-f]+:[0-9a-f]+:[0-9a-f]+):" \$p;
		"~^(?<p>[0-9a-f]+:[0-9a-f]+:[0-9a-f]+)::" \$p:0;
		"~^(?<p>[0-9a-f]+:[0-9a-f]+)::" \$p:0:0;
		"~^(?<p>[0-9a-f]+)::" \$p:0:0:0;
		default \$remote_addr;
	}
	map \$host \$allowed {
		hostnames;
		include $out/http.map;
		default 0;
	}
	limit_conn_zone \$src zone=src_http:10m;
	log_format egress '\$time_iso8601 http \$remote_addr \$host \$request_method \$status \$body_bytes_sent \$request_time';
	access_log /dev/stdout egress;
	log_format meter 'kubelab-meter http \$remote_addr \$allowed \$request_length \$bytes_sent \$host';
	access_log syslog:server=127.0.0.1:5514,nohostname,tag=http meter;
	client_body_temp_path /tmp/client_body;
	proxy_temp_path /tmp/proxy;
	fastcgi_temp_path /tmp/fastcgi;
	uwsgi_temp_path /tmp/uwsgi;
	scgi_temp_path /tmp/scgi;
	server_tokens off;
	server {
		listen $l80;
		limit_conn src_http 16;
		limit_rate 5m;
		client_max_body_size 10m;
		if (\$allowed = 0) {
			return 403 "Not on the KubeLab egress allowlist: \$host\n";
		}
		location / {
			proxy_pass http://\$host\$request_uri;
			proxy_set_header Host \$host;
			proxy_buffering off;
		}
	}
}
EOF

tls=''
[ -n "$ZOT_TLS_DIR" ] && tls="\"tls\": {\"cert\": \"$ZOT_TLS_DIR/tls.crt\", \"key\": \"$ZOT_TLS_DIR/tls.key\"},"
creds=''
if [ -s "$ZOT_HUB_CREDENTIALS" ]; then
	# zot hands the registry's login to every mirror without an entry of its own: without
	# the empty mirror.gcr.io entry the Docker Hub token would go to Google.
	tr -d ' \t\r\n' <"$ZOT_HUB_CREDENTIALS" | grep -Eq '"mirror\.gcr\.io":\{("username":"","password":"")?\}' || {
		echo "render.sh: credentials.json needs an empty mirror.gcr.io entry (docs/runbooks/platform.md)" >&2
		exit 1
	}
	creds="\"credentialsFile\": \"$ZOT_HUB_CREDENTIALS\","
fi
echo "render.sh: Docker Hub login $([ -n "$creds" ] && echo on || echo off)" >&2
# The first URL is the registry; zot's client (regclient) tries the others first
# and falls back to the registry on a 404 or an error.
# manifestCheckInterval: a tag the mirror already has is served locally for an hour
# without asking upstream, so a 429 from mirror.gcr.io (and the backoff it starts)
# does not slow down every pull, k3s's own images at boot included.
reg() { printf '{"urls": [%s], "onDemand": true, "tlsVerify": true, "maxRetries": 2, "retryDelay": "2s", "manifestCheckInterval": "1h", "content": [{"prefix": "**", "destination": "/%s"}]}' "$1" "$2"; }
cat >"$out/zot.json" <<EOF
{
	"distSpecVersion": "1.1.1",
	"storage": {
		"rootDirectory": "/var/lib/zot",
		"dedupe": true,
		"gc": true,
		"retention": {
			"policies": [{"repositories": ["**"], "deleteUntagged": true, "keepTags": [{"pulledWithin": "720h"}]}]
		}
	},
	"http": {
		"address": "127.0.0.1",
		"port": "5000",
		$tls
		"compat": ["docker2s2"],
		"accessControl": {"repositories": {"**": {"anonymousPolicy": ["read"]}}}
	},
	"log": {"level": "info"},
	"extensions": {
		"sync": {
			"enable": true,
			$creds
			"registries": [
				$(reg '"https://registry-1.docker.io", "https://mirror.gcr.io"' docker.io),
				$(reg '"https://ghcr.io"' ghcr.io),
				$(reg '"https://quay.io"' quay.io),
				$(reg '"https://registry.k8s.io"' registry.k8s.io),
				$(reg '"https://gcr.io"' gcr.io)
			]
		}
	}
}
EOF
