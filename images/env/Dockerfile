# Learner environment as a container, for local development, the demo and
# content CI. Build from the repository root: docker build -f images/env/Dockerfile .
FROM golang:1.26@sha256:dd1390438221f8eeb6ac8d2c298a22a55a7212a09d2e66bee100f6103e036d62 AS lab
WORKDIR /src
COPY services/lab/go.mod services/lab/go.sum ./
RUN go mod download
COPY services/lab/ ./
RUN CGO_ENABLED=0 go build -trimpath -o /lab . && \
  CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o /kubelab-demo ./cmd/demo

FROM debian:trixie-slim@sha256:8aa5a7bf5a1955bddbe7d74fcdd0b91ab30e74362a8b73af672b0481b35b44a0
COPY images/env/install.sh /tmp/install.sh
# VERSION (set by release builds) makes each release rerun install.sh instead of reusing a cached layer.
ARG VERSION
RUN sh /tmp/install.sh && rm /tmp/install.sh
COPY images/env/kubelab-k3s /usr/local/bin/kubelab-k3s
COPY images/env/entrypoint.sh /usr/local/bin/kubelab-entrypoint
COPY --from=lab /lab /usr/local/bin/lab
COPY --from=lab /kubelab-demo /usr/local/bin/kubelab-demo
# No systemd in this container: Podman uses cgroupfs and logs events to a file.
# The docker driver mounts a volume at /var/lib/containers for overlay storage.
RUN mkdir -p /etc/containers/containers.conf.d && printf '[engine]\ncgroup_manager = "cgroupfs"\nevents_logger = "file"\n' > /etc/containers/containers.conf.d/10-kubelab.conf
ENV KUBELAB_KEY_FILE=/var/lib/kubelab/agent.key
ENTRYPOINT ["/usr/local/bin/kubelab-entrypoint"]
