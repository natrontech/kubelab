# Lab plane: `lab orchestrator`, `lab gateway`, `lab sweep`.
# Build from the repository root: docker build -f services/lab/Dockerfile .
FROM golang:1.26@sha256:32e4116251cf38ec753a68834050bf4c973d3fd6678ffc02a0d932d1bcd4b0f3 AS build
WORKDIR /src
COPY services/lab/go.mod services/lab/go.sum ./
RUN go mod download
COPY services/lab/ ./
ARG VERSION=dev
RUN CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -X main.version=${VERSION}" -o /lab .

# Orchestrator with the docker driver, for the kind test only (needs the Docker CLI).
FROM docker:29-cli@sha256:cc8dfc3346c62e18fef4a763004e6a4a09edbe23c2796b5a531bc416fea27439 AS docker-driver
COPY --from=build /lab /lab
ENTRYPOINT ["/lab"]

FROM gcr.io/distroless/static-debian13:nonroot@sha256:8ce6dd87e9823c5b48dcfb2c8604714ccb351ce59607327bcc4957448da279b5
COPY --from=build /lab /lab
ENTRYPOINT ["/lab"]
