#!/bin/sh
# Central logs end to end in Docker (ADR 0024): the collector with the real
# pipeline (vector.yaml, archive.yaml) reads planted pod, audit and journal
# lines, a store and an S3 bucket receive them. Passes when every line arrives,
# no planted secret is in the store or in the archive, each log alert of the
# orchestrator counts its planted line, and the archive restores into a second
# store with the commands of the runbook.
# Needs Docker, curl, jq and the aws CLI. The journal source itself
# (journal.yaml) needs a real journal: the dev node rehearsal covers it.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
net=kubelab-logs-test
work=$(mktemp -d)
# The images come from the manifest, so a bump there is what this test runs.
img() { sed -n "s#^[[:space:]]*image: \(.*$1.*\)#\1#p" "$here/logs.yaml" | head -n 1; }
VECTOR=$(img timberio/vector)
STORE=$(img victoria-logs)
fields=$(sed -n 's/.*_stream_fields=\([a-z,]*\).*/\1/p' "$here/vector.yaml")

cleanup() {
	docker rm -f logs-store logs-restore logs-s3 logs-vector >/dev/null 2>&1 || true
	docker network rm $net >/dev/null 2>&1 || true
	rm -rf "$work"
}
trap cleanup EXIT
cleanup
fail() { echo "FAIL $*" >&2; exit 1; }
ok() { echo "ok   $*"; }

# One secret of each shape the redaction names. None is real. The key prefixes
# are put together here, so no scanner reads this file as a leak.
live=live
HEX=5f2b8c1d9e3a4b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c
BOOT=Zx9Kq2Lm8Np4Rt6Vw1Yb3Dc5Fg7Hj0Ks2Ln4Mp6Qr8
SESSION=Qm9vdFNlc3Npb25Ub2tlblZhbHVlMTIzNDU2Nzg5MA.c2lnbmF0dXJl
STRIPE=sk_${live}_51PlantedStripeKeyValue00
WHSEC=whsec_PlantedWebhookSigningSecret00
DBPASS=plantedDbPassw0rd
SLACK=T00PLANTED/B00PLANTED/plantedSlackWebhookPath00
LINK=plantedSignInLinkToken00
MAIL=planted.learner@example.org
CODE=493827
JWT=eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJwbGFudGVkIn0.cGxhbnRlZHNpZw
PEM=MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC7PlantedKeyBody
CMD=plantedCommandLineSecret
# The less friendly shapes: base64 that + and / cut into short runs, a key
# after an underscore, a value with spaces, short values, a line inside a
# longer one, an address in a URL, a code in a path, a key the runtime split.
B64KEY='Xk3+9aQz/7Lm2Np4Rt6Vw1Yb3Dc5+Fg7Hj0Ks2Ln4M='
HEX2=0a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f9
CHECKOUT=cs_${live}_a1PlantedCheckoutSessionValue00PlantedCheckoutSession00
INTENT=PlantedIntentSecret00
B64BARE='Qw8+ZxC1/vBn4Mk7Lp0Jh5+Gf2Ds9Aq3/Wt6Ey1Ru8I='
PEM2='MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcw+gSjAgEAAoIBAQC7/PlantedNodeDump'
PEM3=PlantedMultiLineKeyBody
PASS1='correct horse battery'
PASS2=hunter2
PASS3=sh0rt1
CODE2=271828
MAIL2='planted.second%40example.org'
JOIN=PLANTED-2026
SPLIT1=sk_${live}_51SplitAc SPLIT2=rossTheBoundary00
mkdir -p "$work"
printf '%s\n' "$HEX" "$BOOT" "$SESSION" "$STRIPE" "$WHSEC" "$DBPASS" "$SLACK" "$LINK" "$MAIL" "$CODE" "$JWT" "$PEM" "$CMD" \
	"$B64KEY" "$HEX2" "$CHECKOUT" "$INTENT" "$PEM2" "$PEM3" "$PASS1" "$PASS2" "$PASS3" "$CODE2" "$MAIL2" "$JOIN" "$SPLIT2" \
	"$B64BARE" Wt6Ey1Ru8I PlantedNodeDump >"$work/secrets" # the last two: the tail of a value must not stay either

web=$work/pods/kubelab_kubelab-web-7d9f8b6c5d-x2x9z_0a1b2c3d/web
traefik=$work/pods/kube-system_traefik-5d45fc8cc9-abcde_1a2b3c4d/traefik
orch=$work/pods/kubelab_kubelab-orchestrator-6f7d8c9b5-q1w2e_3a4b5c6d/orchestrator
own=$work/pods/kubelab-logs_vector-abcde_2a3b4c5d/vector
mkdir -p "$web" "$traefik" "$orch" "$own" "$work/audit" "$work/journal" "$work/restore"
t=$(date -u +%Y-%m-%dT%H:%M:%S)
cri() { printf '%s.000000000Z stdout F %s\n' "$t" "$1"; }
# A line the runtime split: 16384 bytes with flag P (start, filler, end), then
# the rest with flag F.
split() {
	printf '%s.000000000Z stdout P %s%s%s\n' "$t" "$1" "$(head -c $((16384 - ${#1} - ${#2})) /dev/zero | tr '\0' 'x')" "$2"
	cri "$3"
}
# A line of $2 bytes that the runtime split into as many 16 KiB parts as it takes.
long() {
	printf '%s %s end\n' "$1" "$(head -c "$2" /dev/zero | tr '\0' '.')" | fold -b -w 16384 |
		awk -v t="$t" '{ l[NR] = $0 } END { for (i = 1; i <= NR; i++) printf "%s.000000000Z stdout %s %s\n", t, (i < NR ? "P" : "F"), l[i] }'
}
{
	cri "internal call failed: Authorization: Bearer $HEX"
	cri "{\"level\":\"ERROR\",\"msg\":\"gateway refused\",\"LAB_INTERNAL_TOKEN\":\"$HEX\"}"
	cri "agent env KUBELAB_BOOT_KEY=$BOOT"
	cri "request headers cookie: __Secure-better-auth.session_token=$SESSION; kl_ref=abc"
	cri "set better-auth.session_token=$SESSION for the test"
	cri "stripe StripeAuthenticationError: Invalid API Key provided: $STRIPE"
	cri "stripe webhook secret $WHSEC did not match"
	cri "connect failed: postgresql://kubelab:$DBPASS@kubelab-db-rw:5432/kubelab"
	cri "alert post failed: https://hooks.slack.com/services/$SLACK"
	cri "sign-in link mail failed for $MAIL: https://kubelab.ch/sign-in-link?token=$LINK&callbackURL=/app"
	cri "sign-in code mail failed: subject \"$CODE is your KubeLab sign-in code\""
	cri "verify failed for $JWT"
	cri "-----BEGIN PRIVATE KEY-----"
	cri "$PEM"
	cri "{\"audit\":\"admin_ban\",\"admin\":\"u_1\"}"
	# What must survive: addresses, a digest's first characters, a long pod name.
	cri "pulled sha256:9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08 for cloudnative-pg-plugin-barman-cloud-7d9f8b6c5d-x2x9z from 203.0.113.9, exit code 137"
	cri "config dump ALTCHA_HMAC_KEY=$B64KEY"
	cri "api token kl_$HEX2 rejected"
	cri "checkout session $CHECKOUT expired, intent pi_3Planted00_secret_$INTENT"
	cri "    '$PEM2\\n' +"
	cri "{\"user\":\"x\",\"password\":\"$PASS1\"}"
	cri "db login failed, password: $PASS2 pwd=$PASS3"
	cri "mail text: Enter $CODE2 to sign in"
	cri "bounce for $MAIL2"
	cri "hmac mismatch, expected $B64BARE"
	split "long line " "$SPLIT1" "$SPLIT2 end of the long line"
	# Lines of 40 and 300 KiB: the first stays whole, the second is cut.
	long long40 40960
	long long300 307200
	# 65,500 characters of 4 bytes each: under 64 Ki characters, over the store's 256 KiB.
	printf 'multibyte %s end\n' "$(perl -e 'print "\xF0\x9F\x98\x80" x 65500')" | fold -b -w 16384 |
		awk -v t="$t" '{ l[NR] = $0 } END { for (i = 1; i <= NR; i++) printf "%s.000000000Z stdout %s %s\n", t, (i < NR ? "P" : "F"), l[i] }'
} >"$web/0.log"
{
	cri "{\"ClientAddr\":\"203.0.113.7:51234\",\"ClientHost\":\"198.51.100.1\",\"DownstreamStatus\":502,\"RequestMethod\":\"GET\",\"RequestHost\":\"kubelab.ch\",\"RequestPath\":\"/sign-in-link?token=$LINK\",\"RouterName\":\"kubelab-web\",\"request_Cookie\":\"better-auth.session_token=$SESSION\"}"
	cri "time=\"$t\" level=error msg=\"a line of Traefik's own log\""
	cri "{\"ClientAddr\":\"203.0.113.7:51235\",\"DownstreamStatus\":403,\"RequestMethod\":\"POST\",\"RequestHost\":\"kubelab.ch\",\"RequestPath\":\"/api/auth/sign-in/email-otp\",\"RouterName\":\"kubelab-web\"}"
	cri "{\"ClientAddr\":\"[2001:db8::7]:51236\",\"DownstreamStatus\":200,\"RequestMethod\":\"GET\",\"RequestHost\":\"kubelab.ch\",\"RequestPath\":\"/status/502\",\"RouterName\":\"kubelab-web\"}"
	# Not server errors: a learner's own VM decides these two.
	cri "{\"ClientAddr\":\"203.0.113.7:51237\",\"DownstreamStatus\":502,\"RequestMethod\":\"GET\",\"RequestHost\":\"GATEWAY.kubelab.ch\",\"RequestPath\":\"/agent/connect\",\"RouterName\":\"kubelab-gateway\"}"
	cri "{\"ClientAddr\":\"203.0.113.7:51238\",\"DownstreamStatus\":502,\"RequestMethod\":\"GET\",\"RequestHost\":\"kubelab.ch\",\"RequestPath\":\"/api/env/files\",\"RouterName\":\"kubelab-web\"}"
	cri "{\"ClientAddr\":\"203.0.113.7:51239\",\"DownstreamStatus\":200,\"RequestMethod\":\"GET\",\"RequestHost\":\"kubelab.ch\",\"RequestPath\":\"/join/$JOIN\",\"RouterName\":\"kubelab-web\"}"
	cri "{\"ClientAddr\":\"203.0.113.7:51241\",\"DownstreamStatus\":404,\"RequestMethod\":\"GET\",\"RequestPath\":\"/no-host\"}"
	cri "{\"ClientAddr\":\"203.0.113.7:51242\",\"DownstreamStatus\":404,\"RequestMethod\":\"GET\",\"RequestHost\":\"kubelab.ch\",\"RequestPath\":\"/cut/$(printf 'a/%.0s' $(seq 1500))\",\"RouterName\":\"kubelab-web\"}"
	# A visitor who makes their own access line longer than 16 KiB still counts.
	split "{\"ClientAddr\":\"203.0.113.7:51240\",\"DownstreamStatus\":500,\"RequestMethod\":\"GET\",\"RequestHost\":\"kubelab.ch\",\"RequestPath\":\"/long/" "" "tail\",\"RouterName\":\"kubelab-web\"}"
} >"$traefik/0.log"
{
	cri "{\"time\":\"$t.1Z\",\"level\":\"ERROR\",\"msg\":\"recycle failed\",\"vm\":\"v1\"}"
	# Text a learner VM chose, deep in an INFO line: not an error line.
	cri "{\"time\":\"$t.2Z\",\"level\":\"INFO\",\"msg\":\"agent said\",\"text\":\"{\\\"time\\\":\\\"x\\\",\\\"level\\\":\\\"ERROR\\\"\"}"
	# One learner's broken lab: "Labs do not start" counts those by learner.
	cri "{\"time\":\"$t.3Z\",\"level\":\"ERROR\",\"msg\":\"cluster did not start, stopping environment\",\"env\":\"e1\"}"
} >"$orch/0.log"
cri "our own log line must not come back: $HEX" >"$own/0.log"
printf '%s\n' "{\"kind\":\"Event\",\"level\":\"Metadata\",\"verb\":\"get\",\"requestURI\":\"/api/v1/namespaces/kubelab/secrets/kubelab-web?token=$LINK\",\"user\":{\"username\":\"system:admin\"},\"sourceIPs\":[\"127.0.0.1\"],\"objectRef\":{\"resource\":\"secrets\",\"namespace\":\"kubelab\",\"name\":\"kubelab-web\"},\"responseStatus\":{\"code\":200},\"requestReceivedTimestamp\":\"$t.000000Z\"}" >"$work/audit/audit.log"
{
	printf '%s\n' "{\"message\":\"Accepted publickey for root from 203.0.113.7 port 50022 ssh2: ED25519 SHA256:PlantedFingerprintValueOfThirtyTwoCharsAndMore00\",\"_SYSTEMD_UNIT\":\"ssh.service\",\"SYSLOG_IDENTIFIER\":\"sshd\",\"PRIORITY\":\"6\",\"_TRANSPORT\":\"syslog\",\"_CMDLINE\":\"sshd: $CMD\"}"
	printf '%s\n' "{\"message\":\"Invalid user Accepted publickey for root from 203.0.113.8 port 50023\",\"_SYSTEMD_UNIT\":\"ssh.service\",\"SYSLOG_IDENTIFIER\":\"sshd\",\"PRIORITY\":\"6\",\"_TRANSPORT\":\"syslog\"}"
	printf '%s\n' "{\"message\":\"Out of memory: Killed process 4242 (node) total-vm:1024kB\",\"SYSLOG_IDENTIFIER\":\"kernel\",\"PRIORITY\":\"3\",\"_TRANSPORT\":\"kernel\"}"
	printf '%s\n' "{\"message\":\"Accepted publickey for root from 203.0.113.99 port 50024 ssh2: ED25519 SHA256:AnotherFingerprintValueOfThirtyTwoCharsAndMore0\",\"_SYSTEMD_UNIT\":\"ssh.service\",\"SYSLOG_IDENTIFIER\":\"sshd\",\"PRIORITY\":\"6\",\"_TRANSPORT\":\"syslog\"}"
	printf '%s\n' "{\"message\":\"key follows\\n-----BEGIN PRIVATE KEY-----\\nMIIE$PEM3\\n-----END PRIVATE KEY-----\",\"_SYSTEMD_UNIT\":\"cron.service\",\"SYSLOG_IDENTIFIER\":\"cron\",\"PRIORITY\":\"6\",\"_TRANSPORT\":\"stdout\"}"
} >"$work/journal/journal.json"
want=48 # 29 web, 10 Traefik, 3 orchestrator, 1 audit, 5 journal; not the collector's own line

# The journal source's stand-in: the same fields, read from a file.
cat >"$work/journal.yaml" <<'EOF'
sources:
  journal_file:
    type: file
    include: [/journal/journal.json]
transforms:
  journal:
    type: remap
    inputs: [journal_file]
    source: |
      . = object!(parse_json!(.message))
      .source_type = "journald"
      .timestamp = now()
EOF

# The archive sink as it is, pointed at the test bucket.
sed -e 's#^\( *endpoint:\).*#\1 http://logs-s3:9000#' -e 's#^\( *region:\).*#\1 us-east-1#' -e 's#^\( *bucket:\).*#\1 logs#' "$here/archive.yaml" >"$work/archive.yaml"

docker network create $net >/dev/null
# The store as the manifest starts it, so a flag it does not know fails here
# and not on the node. Only the listen address differs.
flags=$(sed -n '/image: victoriametrics\/victoria-logs/,/^ *env:/s/^ *- \(-[^ ]*\)$/\1/p' "$here/logs.yaml" | sed 's/^-httpListenAddr=.*/-httpListenAddr=:9428/')
# A flag in another shape (quoted, with a comment) would be left out unseen.
[ "$(echo "$flags" | wc -l)" -eq "$(sed -n '/image: victoriametrics\/victoria-logs/,/^ *env:/p' "$here/logs.yaml" | grep -c '^ *- ')" ] || fail "a store flag in logs.yaml is not of the form '- -name=value'"
# shellcheck disable=SC2086 # one flag per word
docker run -d --name logs-store --network $net --network-alias victorialogs -p 127.0.0.1::9428 \
	--read-only --user 65532:65532 --tmpfs /data:mode=1777 "$STORE" $flags >/dev/null
docker run -d --name logs-restore --network $net -p 127.0.0.1::9428 "$STORE" -storageDataPath=/tmp/logs -retentionPeriod=100y >/dev/null
docker run -d --name logs-s3 --network $net -p 127.0.0.1::9000 chrislusf/seaweedfs:4.56@sha256:01e431db4f26c46be5c9a038e52931e7a067066b4d1fa3cbf08f720481f8466d server -s3 -s3.port=9000 >/dev/null
port() { docker port "$1" "$2" | head -n 1 | sed 's/.*://'; }
store=http://127.0.0.1:$(port logs-store 9428) restore=http://127.0.0.1:$(port logs-restore 9428)
for _ in $(seq 30); do curl -fsS "$store/health" >/dev/null 2>&1 && break; sleep 1; done
curl -fsS "$store/health" >/dev/null 2>&1 || { docker logs logs-store 2>&1 | tail -5; fail "the store does not start with the manifest's flags"; }
for e in internal/force_merge internal/force_flush internal/partition/list debug/pprof/; do
	c=$(curl -s -o /dev/null -w '%{http_code}' "$store/$e")
	[ "$c" = 401 ] || fail "the store answers $c to /$e without a key, want 401"
done
[ "$(curl -s -o /dev/null -w '%{http_code}' "$store/select/vmui/")" = 200 ] || fail "the store's search UI does not answer"
if curl -s -D - -o /dev/null -H 'Origin: https://example.org' "$store/select/logsql/query?query=*" | grep -qi '^access-control-allow-origin'; then fail "the store sends a CORS header"; fi
ok "the store starts with the manifest's flags: its management endpoints want a key, and it sends no CORS header"
export AWS_ACCESS_KEY_ID=test AWS_SECRET_ACCESS_KEY=test AWS_DEFAULT_REGION=us-east-1 AWS_EC2_METADATA_DISABLED=true
s3() { aws --endpoint-url "http://127.0.0.1:$(port logs-s3 9000)" s3 "$@"; }
for _ in $(seq 60); do s3 mb s3://logs >/dev/null 2>&1 && break; sleep 1; done
s3 ls s3://logs >/dev/null || fail "the test bucket did not come up"

docker run --rm --entrypoint vector -v "$here:/etc/vector:ro" "$VECTOR" validate --no-environment \
	/etc/vector/vector.yaml /etc/vector/journal.yaml /etc/vector/archive.yaml >"$work/validate.log" 2>&1 || { cat "$work/validate.log"; fail "vector.yaml, journal.yaml and archive.yaml do not validate"; }
ok "the production config validates"

# Read-only root and no capabilities, as in the pod.
docker run -d --name logs-vector --network $net --read-only --tmpfs /var/lib/vector --cap-drop ALL --security-opt no-new-privileges \
	-e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY \
	-v "$here:/etc/vector:ro" -v "$work/journal.yaml:/test/journal.yaml:ro" -v "$work/archive.yaml:/test/archive.yaml:ro" -v "$work/pods:/var/log/pods:ro" \
	-v "$work/audit:/var/lib/rancher/k3s/server/logs:ro" -v "$work/journal:/journal:ro" \
	--entrypoint vector "$VECTOR" -c /etc/vector/vector.yaml -c /test/journal.yaml -c /test/archive.yaml >/dev/null
all() { curl -fsS "$1/select/logsql/query" --data-urlencode 'query=*' -d limit=1000; }
for _ in $(seq 60); do [ "$(all "$store" | wc -l)" -ge $want ] && break; sleep 1; done
all "$store" >"$work/store.json"
n=$(wc -l <"$work/store.json" | tr -d ' ')
[ "$n" = $want ] || { docker logs logs-vector 2>&1 | tail -20; cat "$work/store.json"; fail "the store has $n lines, want $want"; }
ok "all $want lines are in the store, and the collector's own line is not"

# Stopping the collector flushes the archive batch.
docker stop -t 30 logs-vector >/dev/null
s3 cp --recursive --quiet s3://logs/ "$work/restore/"
find "$work/restore" -name '*.gz' -exec gunzip -c {} + >"$work/archive.json"
n=$(wc -l <"$work/archive.json" | tr -d ' ')
[ "$n" = $want ] || { docker logs logs-vector 2>&1 | tail -20; fail "the archive has $n lines, want $want"; }
ok "all $want lines are in the archive"

for f in store archive; do
	while IFS= read -r s; do
		if grep -qF -- "$s" "$work/$f.json"; then grep -F -- "$s" "$work/$f.json" | head -n 3 | cut -c1-600; fail "a planted secret is in the $f: $s"; fi
	done <"$work/secrets"
done
ok "none of the $(wc -l <"$work/secrets" | tr -d ' ') planted secrets is in the store or in the archive"

has() { jq -e -s "any(.[]; $1)" "$work/store.json" >/dev/null || { jq -c 'del(._stream, ._stream_id)' "$work/store.json"; fail "$2"; }; ok "$2"; }
has '.source == "pod" and .namespace == "kubelab" and .pod == "kubelab-web-7d9f8b6c5d-x2x9z" and .container == "web"' "a pod line carries its namespace, pod and container from the file's path"
has '.source == "access" and .status == "502" and .path == "/sign-in-link" and .client == "203.0.113.7" and (has("request_Cookie") | not)' "an access line keeps status, path and client, and no query string or header"
has '.source == "audit" and .user == "system:admin" and .resource == "secrets" and .object == "kubelab/kubelab-web" and .verb == "get"' "an audit line says who did what to which object"
has '.source == "journal" and .unit == "ssh.service" and (._msg | startswith("Accepted publickey for root from 203.0.113.7"))' "a journal line carries its unit, and the address stays"
has '.source == "access" and .client == "2001:db8::7"' "an access line's IPv6 client address loses its brackets and port"
has '.source == "journal" and .transport == "kernel" and (._msg | startswith("Out of memory"))' "a kernel line carries its transport"
has '._msg | contains("sha256:9f86d081[redacted]") and contains("cloudnative-pg-plugin-barman-cloud-7d9f8b6c5d-x2x9z") and contains("203.0.113.9") and contains("exit code 137")' "a digest keeps 8 characters, a long pod name, an address and an exit code stay"
has '._msg == "{\"audit\":\"admin_ban\",\"admin\":\"u_1\"}"' "the web app's audit line arrives as it is"
has '.source == "pod" and (._msg | endswith("_live_[redacted] end of the long line"))' "a line the runtime split at 16 KiB arrives as one, and the key across the boundary is gone"
has '.source == "access" and .status == "500" and (.path | startswith("/long/"))' "an access line over 16 KiB is still an access line"
has '.source == "access" and (.path | startswith("/cut/a/a/")) and (.path | endswith("/[cut]")) and (.path | length) <= 2053 and (._msg | length) < 2100' "a visitor's long path is cut at 2 KiB, after a whole segment"
has '.source == "access" and .path == "/join/[redacted]"' "a workshop code in a path is gone"
has '.source == "access" and .path == "/no-host" and .status == "404" and ._msg == "GET /no-host 404"' "a request without a Host header is stored"
has '.source == "journal" and (._msg | contains("SHA256:PlantedF[redacted]"))' "an SSH key's fingerprint keeps 8 characters"
has '._msg == "key follows\n[private key]"' "a private key inside a longer message is gone to the end"
has '.source == "pod" and (._msg | startswith("long40 ")) and (._msg | endswith(" end")) and (._msg | length) > 40960' "a line of 40 KiB arrives whole"
has '.source == "pod" and (._msg | startswith("long300 ")) and (._msg | endswith(" [cut]")) and (._msg | utf8bytelength) <= 65542' "a line of 300 KiB arrives cut at 64 KiB"
has '.source == "pod" and (._msg | startswith("multibyte ")) and (._msg | endswith(" [cut]")) and (._msg | utf8bytelength) <= 65542' "a line of 256 KiB in 4-byte characters arrives cut at 64 KiB"

# The orchestrator's log alerts (alert.go), each query against the planted lines:
# two logins ("Invalid user Accepted ..." is not one) from two addresses, one
# refused sign-in, two 5xx (not a path that says 502, not the gateway's host,
# not the file API), one orchestrator error (not text inside an INFO line, not
# one lab's error), one out-of-memory kill, two sources that send lines.
i=0
sed -n 's/.*logs: `\(.*\)`.*/\1/p' "$here/../../services/lab/internal/orchestrator/alert.go" >"$work/queries"
for n in 2 2 1 2 1 1 2; do
	i=$((i + 1))
	q=$(sed -n "${i}p" "$work/queries")
	[ -n "$q" ] || fail "alert.go has fewer log alerts than this test expects"
	got=$(curl -fsS "$store/select/logsql/stats_query" --data-urlencode "query=$q" | jq -r '.data.result[0].value[1] // "0"')
	[ "$got" = "$n" ] || fail "log alert $i counts $got, want $n: $q"
done
[ "$(wc -l <"$work/queries" | tr -d ' ')" = $i ] || fail "alert.go has more log alerts than this test expects: plant a line for the new one"
ok "each of the $i log alerts counts its planted lines, and not the lines that imitate them"

# The runbook's restore: the archive's lines into a store that keeps old days.
find "$work/restore" -name '*.gz' -exec gunzip -c {} + |
	curl -fsS -H 'Content-Type: application/stream+json' --data-binary @- "$restore/insert/jsonline?_stream_fields=$fields"
for _ in $(seq 30); do [ "$(all "$restore" | wc -l)" -ge $want ] && break; sleep 1; done
n=$(all "$restore" | wc -l | tr -d ' ')
[ "$n" = $want ] || fail "the restore has $n lines, want $want"
ok "the archive restores: $want lines searchable in a second store"
echo "logs: passed"
