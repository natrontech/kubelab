# Learner environment as a container, for local development, the demo and
# content CI. Build from the repository root: docker build -f images/env/Dockerfile .
FROM golang:1.26@sha256:32e4116251cf38ec753a68834050bf4c973d3fd6678ffc02a0d932d1bcd4b0f3 AS lab
WORKDIR /src
COPY services/lab/go.mod services/lab/go.sum ./
RUN go mod download
COPY services/lab/ ./
RUN CGO_ENABLED=0 go build -trimpath -o /lab . && \
  CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o /kubelab-demo ./cmd/demo

FROM debian:trixie-slim@sha256:faa19aad47c2bab02ff384beff2e98af8a452d6a089015a639b502e123d48979
COPY images/env/install.sh /tmp/install.sh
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
