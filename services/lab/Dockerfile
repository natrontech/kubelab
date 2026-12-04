# Lab plane: `lab orchestrator`, `lab gateway`, `lab sweep`.
# Build from the repository root: docker build -f services/lab/Dockerfile .
FROM golang:1.26 AS build
WORKDIR /src
COPY services/lab/go.mod services/lab/go.sum ./
RUN go mod download
COPY services/lab/ ./
ARG VERSION=dev
RUN CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X main.version=${VERSION}" -o /lab .

# Orchestrator with the docker driver, for the kind test only (needs the Docker CLI).
FROM docker:29-cli AS docker-driver
COPY --from=build /lab /lab
ENTRYPOINT ["/lab"]

FROM gcr.io/distroless/static-debian13:nonroot
COPY --from=build /lab /lab
ENTRYPOINT ["/lab"]
