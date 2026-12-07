# Lab plane: `lab orchestrator`, `lab gateway`, `lab sweep`.
# Build from the repository root: docker build -f services/lab/Dockerfile .
FROM golang:1.27@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5 AS build
WORKDIR /src
COPY services/lab/go.mod services/lab/go.sum ./
RUN go mod download
COPY services/lab/ ./
ARG VERSION=dev
RUN CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X main.version=${VERSION}" -o /lab .

# Orchestrator with the docker driver, for the kind test only (needs the Docker CLI).
FROM docker:29-cli@sha256:4e60c31615e83523afbb59773b25d055c0da9edcd5f80a4c6a6eebad49de1a25 AS docker-driver
COPY --from=build /lab /lab
ENTRYPOINT ["/lab"]

FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
COPY --from=build /lab /lab
ENTRYPOINT ["/lab"]
