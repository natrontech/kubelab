# kubelab-demo as an image (ghcr.io/natrontech/kubelab-demo): the exercise web app
# from services/lab/cmd/demo. Learner VMs have the binary already and build their
# own images from it; this image is for workshops and clusters outside KubeLab.
# Build from the repository root: docker build -f images/demo/Dockerfile .
FROM --platform=$BUILDPLATFORM golang:1.26@sha256:dd1390438221f8eeb6ac8d2c298a22a55a7212a09d2e66bee100f6103e036d62 AS build
ARG TARGETOS TARGETARCH
WORKDIR /src
COPY services/lab/go.mod services/lab/go.sum ./
COPY services/lab/cmd/demo ./cmd/demo
RUN CGO_ENABLED=0 GOOS=$TARGETOS GOARCH=$TARGETARCH go build -trimpath -ldflags "-s -w" -o /kubelab-demo ./cmd/demo

FROM scratch
COPY --from=build /kubelab-demo /kubelab-demo
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/kubelab-demo"]
