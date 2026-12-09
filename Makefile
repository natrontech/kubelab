# KubeLab monorepo. `make help` lists targets.
SHELL := /bin/bash
LAB := services/lab
BIN := $(LAB)/bin

# Development values only. Production gets real secrets from OpenBao.
export DATABASE_URL ?= postgres://kubelab:kubelab@127.0.0.1:55433/kubelab
export ORIGIN ?= http://localhost:5173
export BETTER_AUTH_SECRET ?= dev-only-secret-not-for-production-0000
export NEWSLETTER_SECRET ?= dev-only-newsletter-secret-not-for-production
export LAB_INTERNAL_TOKEN ?= dev-internal-token
export LAB_TERMINAL_SECRET ?= dev-terminal-secret
# The dev tokens above are public, and the gateway runs any script as root in a lab
# container: on a Mac it listens on loopback, where Docker Desktop forwards
# host.docker.internal. Native Linux Docker maps that name to docker0, so there the
# gateway listens on all interfaces: open port 8081 to docker0 only (with ufw:
# `ufw allow in on docker0 to any port 8081`), so labs reach it and the network does not.
export LAB_ADDR ?= $(if $(filter Linux,$(shell uname -s)),:8081,127.0.0.1:8081)
export LAB_GATEWAY_API ?= http://127.0.0.1:8081
export LAB_GATEWAY_WS ?= ws://localhost:8081
export LAB_GATEWAY_PUBLIC ?= http://host.docker.internal:8081
export LAB_ORIGINS ?= localhost:5173,localhost:4173,127.0.0.1:5173
export LAB_DRIVER ?= docker
export LAB_MIN_POOL ?= small=1
export LAB_MAX_VMS ?= 4
export STRIPE_SECRET_KEY ?= sk_test_123
export STRIPE_API_BASE ?= http://127.0.0.1:12111
export STRIPE_WEBHOOK_SECRET ?= whsec_dev
export RESEND_WEBHOOK_SECRET ?= whsec_ZGV2LWluYm91bmQtc2VjcmV0
export SMTP_URL ?= smtp://127.0.0.1:51025
# Seeded admin (scripts/seed.ts); gets the workshop request alert in Mailpit.
export ADMIN_EMAILS ?= admin@example.test
# Verified emails on these domains get Pro without paying, like admins. Comma list.
export STAFF_EMAIL_DOMAINS ?=
export S3_ENDPOINT ?= http://127.0.0.1:59000
export S3_ACCESS_KEY ?= dev
export S3_SECRET_KEY ?= dev
export S3_CREATE_BUCKET ?= true
# Private content packs, relative to apps/web. The e2e pack is visible to one test org only.
export CONTENT_PACKS ?= e2e/fixtures/pack
export KUBELAB_OPS_DIR ?= $(HOME)/code/github.com/natrontech/kubelab-ops
# Proposed display prices live in kubelab-ops until launch (no prices in this repo).
export PRICING ?= $(shell cat $(KUBELAB_OPS_DIR)/pricing.json 2>/dev/null)

.PHONY: help
help: ## Show targets
	@grep -E '^[a-z0-9-]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*## "}{printf "  \033[36m%-16s\033[0m %s\n",$$1,$$2}'

.PHONY: install
install: ## Install dependencies
	pnpm install
	cd $(LAB) && go mod download

.PHONY: up down
up: ## Start Postgres, Mailpit, stripe-mock and S3, apply migrations
	docker compose up -d --wait
	pnpm --filter web db:migrate
down: ## Stop the local stack
	docker compose down

.PHONY: env-image
env-image: ## Build the learner environment image (docker driver)
	docker build -f images/env/Dockerfile -t kubelab-env:dev .

.PHONY: snapshot
snapshot: ## Build the Hetzner snapshot and boot it once (needs HCLOUD_TOKEN of the kubelab project; VERSION=x)
	@# A release snapshot carries the agent of that release: the tag, nothing uncommitted.
	@# Other names, like dev-1, build from the working tree.
	@if echo "$(VERSION)" | grep -Eq '^[0-9]{2}\.([1-9]|1[0-2])\.[0-9]+$$'; then \
	  [ -z "$$(git status --porcelain -- services/lab images/env)" ] || { echo "snapshot VERSION=$(VERSION): commit services/lab and images/env first" >&2; exit 1; }; \
	  [ "$$(git describe --exact-match --tags HEAD 2>/dev/null)" = "$(VERSION)" ] || { echo "snapshot VERSION=$(VERSION): check out the tag $(VERSION) first" >&2; exit 1; }; \
	fi
	cd $(LAB) && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags "-X main.version=$(or $(VERSION),dev)" -o bin/lab-linux-amd64 .
	cd $(LAB) && CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -trimpath -ldflags "-s -w" -o bin/kubelab-demo-linux-amd64 ./cmd/demo
	@# The build server checks every upload against these hashes (env.pkr.hcl).
	cd $(LAB)/bin && shasum -a 256 lab-linux-amd64 kubelab-demo-linux-amd64 >SHA256SUMS
	cd images/env && shasum -a 256 install.sh kubelab-k3s >>../../$(LAB)/bin/SHA256SUMS
	cd images/env/systemd && shasum -a 256 k3s.service kubelab-agent.service >>../../../$(LAB)/bin/SHA256SUMS
	cd images/env && packer init env.pkr.hcl && packer build -var version=$(or $(VERSION),dev) -var "sha256sums=$$(cat ../../$(LAB)/bin/SHA256SUMS)" env.pkr.hcl
	@# The hashes prove the uploads, not the image: one server boots from the new snapshot before anyone deploys it.
	images/env/boot-check.sh "$$(hcloud image list -t snapshot -l kubelab/version=$(or $(VERSION),dev) -s created:desc -o noheader -o columns=id | head -1)"

.PHONY: build
build: ## Build the lab binary and the web app
	cd $(LAB) && CGO_ENABLED=0 go build -o bin/lab .
	pnpm --filter web build

.PHONY: gateway orchestrator
gateway: ## Run the gateway on the host
	cd $(LAB) && go run . gateway
orchestrator: ## Run the orchestrator on the host (docker driver)
	cd $(LAB) && go run . orchestrator

.PHONY: web
web: ## Only the web app (gateway and orchestrator run elsewhere)
	pnpm --filter web dev --host 127.0.0.1

.PHONY: dev
dev: up ## Web, gateway and orchestrator together (Ctrl-C stops all)
	@cd $(LAB) && go build -o bin/lab .
	@trap 'kill 0' EXIT; \
	  $(BIN)/lab gateway 2>&1 | sed 's/^/[gateway] /' & \
	  $(BIN)/lab orchestrator 2>&1 | sed 's/^/[orch] /' & \
	  pnpm --filter web dev --host 127.0.0.1 2>&1 | sed 's/^/[web] /'

.PHONY: check-fast check test
check-fast: ## Lint, types and unit tests (under 2 min)
	cd $(LAB) && go vet ./... && go test ./...
	pnpm --filter web check
	pnpm --filter web lint
	pnpm --filter web exec vitest run
check: check-fast content-lint ## Everything except e2e and content runs

PROMTOOL = docker run --rm --network none -v "$(CURDIR)/deploy:/w:ro" -w /w --entrypoint promtool quay.io/prometheus/prometheus:v3.16.0@sha256:9332054523223e2ddc18d8101799d54a4a8d823b030c53216f063a6c117773cd
.PHONY: alerts-test
alerts-test: ## Check and unit-test the alert rules for the owner's Prometheus (deploy/alerts.yaml)
	$(PROMTOOL) check rules alerts.yaml
	$(PROMTOOL) test rules alerts.test.yaml

.PHONY: logs-test
logs-test: ## Central logs in Docker: planted secrets must not reach the store or the archive, and the archive restores (ADR 0024)
	sh deploy/logs/test.sh

.PHONY: og
og: ## Render the link preview images (apps/web/static/og) and the GitHub preview (assets/social-preview.png)
	cd apps/web && node og/render.ts

.PHONY: content-lint content-test content-gaps
content-gaps: ## Which CKAD, CKA and CKS competencies no task covers
	pnpm --filter web exec node scripts/content-gaps.ts
content-lint: ## Validate content structure
	pnpm --filter web exec node scripts/content-lint.ts
content-test: ## Run setup, checks and solutions in real environments (EX=path for one)
	CONTENT_TEST_PARALLEL=$(or $(CONTENT_TEST_PARALLEL),3) pnpm --filter web exec node scripts/content-test.ts $(EX)

.PHONY: e2e
e2e: up ## Playwright golden paths against the local stack (one file: make e2e E2E=e2e/auth.e2e.ts; other port: E2E_PORT=5181 ORIGIN=http://localhost:5181)
	pnpm --filter web exec node scripts/seed.ts
	pnpm --filter web exec playwright test $(E2E)

.PHONY: load-test
VUS ?= 20
LAB_VUS ?= 0
DURATION ?= 2m
K6_IMAGE ?= grafana/k6:2.3.0
load-test: ## k6 against the running stack at ORIGIN, local only (VUS=20 DURATION=2m LAB_VUS=0; docs/runbooks/platform.md)
	SEED_LEARNERS=$$(($(VUS) + $(LAB_VUS))) pnpm --filter web exec node scripts/seed.ts
	@opts="-e VUS=$(VUS) -e LAB_VUS=$(LAB_VUS) -e DURATION=$(DURATION) -e ORIGIN=$(ORIGIN)"; \
	if command -v k6 >/dev/null; then k6 run $$opts -e BASE_URL=$(ORIGIN) loadtest/k6.js; \
	else docker run --rm -e BETTER_AUTH_SECRET -v "$(CURDIR)/loadtest:/loadtest:ro" $(K6_IMAGE) run $$opts \
		-e BASE_URL=$(subst 127.0.0.1,host.docker.internal,$(subst localhost,host.docker.internal,$(ORIGIN))) /loadtest/k6.js; fi

.PHONY: demo
demo: up ## Seed data and start everything with the feedback button on
	@docker image inspect kubelab-env:dev >/dev/null 2>&1 || $(MAKE) env-image
	pnpm --filter web exec node scripts/seed.ts
	@echo "Open http://localhost:5173. Accounts: apps/web/scripts/seed.ts. Notes: http://localhost:5173/feedback"
	FEEDBACK_DIR=$(KUBELAB_OPS_DIR)/feedback $(MAKE) dev

.PHONY: sweep
sweep: ## Delete provider servers without a live record
	cd $(LAB) && go run . sweep

.PHONY: platform-up deploy platform-test platform-upgrade platform-down pins release
platform-up: ## Create the Hetzner platform node (ENV=dev, the default, or prod)
	./deploy/platform.sh up $(or $(ENV),dev)

deploy: ## Build, apply and smoke test on the platform node (ENV=dev; prod needs VERSION and CONFIRM=prod)
	./deploy/platform.sh deploy $(or $(ENV),dev)

platform-test: ## Run one exercise in a real learner VM on the platform node (EX=path)
	./deploy/platform.sh test $(or $(ENV),dev) $(EX)

platform-upgrade: ## OS packages, k3s to the pinned version, reboot if needed, smoke test (ENV=dev; prod needs CONFIRM=prod)
	./deploy/platform.sh upgrade $(or $(ENV),dev)

pins: ## List pins Dependabot does not see that have a newer upstream release
	./scripts/pins.sh

platform-down: ## Delete the dev platform node, its learner VMs and firewalls
	./deploy/platform.sh down $(or $(ENV),dev)

release: ## Tag the next CalVer version (yy.m.index, or VERSION=26.12.1) and push it: CI builds the images and writes the release notes
	@git diff --quiet HEAD || { echo "commit first" >&2; exit 1; }
	@# A release is main as CI tested it, not a branch or a commit that was never pushed.
	@git fetch -q origin main; [ "$$(git rev-parse HEAD)" = "$$(git rev-parse origin/main)" ] || { echo "release tags origin/main: git switch --detach origin/main" >&2; exit 1; }
	@git fetch -q --tags origin; v=$(VERSION); m=$$(date +%y.%-m); \
	[ -n "$$v" ] || v=$$m.$$(( $$(git tag -l "$$m.*" | sed "s/^$$m\.//" | sort -n | tail -1) + 1 )); \
	echo "$$v" | grep -Eq '^[0-9]{2}\.([1-9]|1[0-2])\.[0-9]+$$' || { echo "VERSION must be yy.m.index, like 26.12.1" >&2; exit 2; }; \
	git tag -a "$$v" -m "$$v" && git push origin "$$v"

.PHONY: kind-test
kind-test: ## Deploy the Kustomize base to a kind cluster and smoke test it
	./deploy/kind-test.sh

.PHONY: restore-rehearsal
restore-rehearsal: ## Back up and restore Postgres with the production manifests in a throwaway kind cluster
	./deploy/restore-rehearsal.sh
