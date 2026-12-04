#!/bin/sh
# Renders the egress configs from the allowlist (ADR 0004):
#   Corefile    split DNS: allowlisted names and the mirror resolve to the
#               egress address, everything else is NXDOMAIN. Never asks upstream.
#   nginx.conf  SNI proxy on 443 and Host proxy on 80 for allowlisted names;
#               the mirror's name goes to zot.
#   zot.json    pull-through cache for five registries, read-only.
# Usage: render.sh <allowlist> <outdir>
# Env:   EGRESS_ADDR  address learner VMs reach (IPv6 in production)
#        MIRROR_HOST  the mirror's name, also its TLS certificate's name
#        UPSTREAM_DNS resolver the proxy and zot use (default Quad9)
#        ZOT_TLS_DIR  directory with tls.crt and tls.key (empty: plain HTTP, tests only)
set -eu
list=$1
out=$2
: "${EGRESS_ADDR:?}" "${MIRROR_HOST:?}"
UPSTREAM_DNS=${UPSTREAM_DNS:-9.9.9.9 [2620:fe::fe]}
ZOT_TLS_DIR=${ZOT_TLS_DIR:-}

names=$(sed 's/#.*//; s/[[:space:]]//g; /^$/d' "$list" | tr 'A-Z' 'a-z' | sort -u)
label='[a-z0-9]([a-z0-9-]*[a-z0-9])?'
if printf '%s\n' "$names" "$MIRROR_HOST" | grep -Evq "^\.?$label(\.$label)+$"; then
	echo "render.sh: invalid name in $list or MIRROR_HOST" >&2
	exit 1
fi

case $EGRESS_ADDR in
*:*) rr=AAAA listen="[$EGRESS_ADDR]" ;;
*) rr=A listen=$EGRESS_ADDR ;; # local tests on IPv4-only Docker
esac
mkdir -p "$out"

zones=$(printf '%s\n' $names "$MIRROR_HOST" | sed 's/^\.//' | sort -u | tr '\n' ' ')
cat >"$out/Corefile" <<EOF
. {
	bind $EGRESS_ADDR
	log . "{remote} denied {name} {type}"
	template ANY ANY {
		rcode NXDOMAIN
	}
}
$zones{
	bind $EGRESS_ADDR
	template IN $rr {
		answer "{{ .Name }} 60 IN $rr $EGRESS_ADDR"
	}
	template ANY ANY {
		rcode NOERROR
	}
}
EOF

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
events {}

stream {
	resolver $UPSTREAM_DNS valid=60s;
	# ponytail: per /64 only when the first four groups are written out
	# (Hetzner prefixes are); a compressed prefix counts per address.
	map \$remote_addr \$src {
		"~^(?<p>[0-9a-f]+:[0-9a-f]+:[0-9a-f]+:[0-9a-f]+):" \$p;
		default \$remote_addr;
	}
	map \$ssl_preread_server_name \$upstream {
		hostnames;
		include $out/sni.map;
		default 127.0.0.1:9;
	}
	limit_conn_zone \$src zone=src:10m;
	log_format egress '\$time_iso8601 tls \$remote_addr \$ssl_preread_server_name \$upstream \$status \$bytes_sent \$bytes_received \$session_time';
	access_log /dev/stdout egress;
	server {
		listen $listen:443;
		ssl_preread on;
		limit_conn src 64;
		proxy_pass \$upstream;
		proxy_connect_timeout 10s;
		proxy_timeout 5m;
		proxy_download_rate 10m;
		proxy_upload_rate 1m;
	}
}

http {
	resolver $UPSTREAM_DNS valid=60s;
	map \$remote_addr \$src {
		"~^(?<p>[0-9a-f]+:[0-9a-f]+:[0-9a-f]+:[0-9a-f]+):" \$p;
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
	client_body_temp_path /tmp/client_body;
	proxy_temp_path /tmp/proxy;
	fastcgi_temp_path /tmp/fastcgi;
	uwsgi_temp_path /tmp/uwsgi;
	scgi_temp_path /tmp/scgi;
	server_tokens off;
	server {
		listen $listen:80;
		limit_conn src_http 64;
		limit_rate 10m;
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
reg() { printf '{"urls": ["%s"], "onDemand": true, "tlsVerify": true, "maxRetries": 2, "retryDelay": "5s", "content": [{"prefix": "**", "destination": "/%s"}]}' "$1" "$2"; }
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
		"accessControl": {"repositories": {"**": {"anonymousPolicy": ["read"]}}}
	},
	"log": {"level": "info"},
	"extensions": {
		"sync": {
			"enable": true,
			"registries": [
				$(reg https://registry-1.docker.io docker.io),
				$(reg https://ghcr.io ghcr.io),
				$(reg https://quay.io quay.io),
				$(reg https://registry.k8s.io registry.k8s.io),
				$(reg https://gcr.io gcr.io)
			]
		}
	}
}
EOF
