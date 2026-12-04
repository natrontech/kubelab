# Learner environment as a container, for local development, the demo and
# content CI. Build from the repository root: docker build -f images/env/Dockerfile .
FROM golang:1.26 AS lab
WORKDIR /src
COPY services/lab/go.mod services/lab/go.sum ./
RUN go mod download
COPY services/lab/ ./
RUN CGO_ENABLED=0 go build -trimpath -o /lab .

FROM debian:trixie-slim
COPY images/env/install.sh /tmp/install.sh
RUN sh /tmp/install.sh && rm /tmp/install.sh
COPY images/env/kubelab-k3s /usr/local/bin/kubelab-k3s
COPY images/env/entrypoint.sh /usr/local/bin/kubelab-entrypoint
COPY --from=lab /lab /usr/local/bin/lab
ENV KUBELAB_KEY_FILE=/var/lib/kubelab/agent.key
ENTRYPOINT ["/usr/local/bin/kubelab-entrypoint"]
