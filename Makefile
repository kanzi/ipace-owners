.DEFAULT_GOAL := help

SHELL := /bin/bash

GCP_REGION ?= europe-west2
FUNCTION_ENTRYPOINTS ?= Api
FIREBASE_PREVIEW_JSON ?= firebase-preview.json
FIREBASE_PREVIEW_ERROR ?= firebase-preview-error.log
GOVULNCHECK_VERSION ?= v1.11.0
GOAUDIT_TOOLCHAIN ?= go1.27.5
INFRA_ENV_SCRIPT := scripts/infra-env.sh

.PHONY: help functions check-node install ci-install dev dev-impact build clean lint lint-js lint-css lint-markdown lint-data lint-templates lint-shell lint-go lint-tofu lint-svg audit audit-node audit-go test test-node test-go test-go-race test-go-fuzz test-security-local test-visual test-e2e-responsive test-e2e-auth test-e2e-member-story smoke join-reengagement update-service-providers write-functions-env authorize-preview-domain deploy-functions deploy-hosting-preview delete-hosting-preview deploy-hosting-production secret-version-bootstrap infra-config infra-auth infra-init infra-workspace infra-dns-records infra-resend-dns-records infra-email-domain infra-plan infra-apply deploy-hosting-env

help: ## Show available make targets.
	@awk 'BEGIN {FS = ":.*##"; printf "Available targets:\n"} /^[a-zA-Z0-9_.-]+:.*##/ {printf "  %-28s %s\n", $$1, $$2}' $(MAKEFILE_LIST)

functions: ## List Cloud Function entrypoints deployed by deploy-functions.
	@printf '%s\n' $(FUNCTION_ENTRYPOINTS)

secret-version-bootstrap: ## Build the local Secret Manager version bootstrap tool.
	cd functions/firebase-go && go build -o secret-version-bootstrap ./cmd/secret-version-bootstrap

check-node: ## Verify the active Node.js major matches .nvmrc.
	@required="$$(tr -d '[:space:]' < .nvmrc)"; \
	actual="$$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || true)"; \
	if [ "$$actual" != "$$required" ]; then \
		echo "Node.js $$required LTS is required (active: $${actual:-not found}). Run 'nvm use'." >&2; \
		exit 1; \
	fi

install: check-node ## Install npm dependencies for local development.
	npm install

ci-install: check-node ## Install npm dependencies reproducibly for CI.
	npm ci

dev: check-node ## Start the Eleventy local development server.
	npm run dev

dev-impact: check-node ## Try the H572 calculator locally with a sample member and vehicle.
	FIREBASE_WEB_API_KEY= npm run build
	node scripts/dev-impact.mjs

build: check-node ## Build the static site into _site/.
	npm run build

clean: check-node ## Remove generated static site output.
	npm run clean

lint: lint-js lint-css lint-markdown lint-data lint-templates lint-shell lint-go lint-tofu lint-svg ## Lint all source languages.

lint-js: check-node ## Lint JavaScript with ESLint.
	npm run lint:js

lint-css: check-node ## Lint CSS with Stylelint.
	npm run lint:css

lint-markdown: check-node ## Lint Markdown content and documentation.
	npm run lint:markdown

lint-data: check-node ## Check JSON and YAML formatting and syntax.
	npm run lint:data

lint-templates: ## Compile Nunjucks and HTML templates with Eleventy.
	npm run build

lint-shell: ## Check Bash script syntax.
	bash -n scripts/*.sh

lint-go: ## Check Go formatting and run go vet.
	@test -z "$$(gofmt -l functions/firebase-go)" || { gofmt -l functions/firebase-go; echo "Go files above require gofmt" >&2; exit 1; }
	cd functions/firebase-go && go vet ./...

lint-tofu: ## Check OpenTofu/HCL formatting recursively.
	tofu fmt -check -recursive infra/opentofu

lint-svg: check-node ## Validate SVG/XML syntax.
	node scripts/lint-svg.mjs

audit: audit-node audit-go ## Check Node and Go dependencies for known vulnerabilities.

audit-node: check-node ## Fail on new high or critical Node dependency vulnerabilities.
	node scripts/audit-node.mjs

audit-go: ## Check Go code for reachable known vulnerabilities.
	cd functions/firebase-go && GOTOOLCHAIN=$(GOAUDIT_TOOLCHAIN) go run golang.org/x/vuln/cmd/govulncheck@$(GOVULNCHECK_VERSION) ./...

test: test-node test-go test-visual ## Run local Node, Go and visual test suites.

test-node: check-node ## Run the Node.js test suite.
	npm test

test-go: ## Run Go Cloud Function tests.
	cd functions/firebase-go && go test ./...

test-security-local: check-node ## Run local security policy, signed-out browser, Go race and privacy checks.
	node --test test/hosting-policy.test.js test/security-workflow.test.js
	E2E_BASE_URL= FIREBASE_WEB_API_KEY= LOCAL_POLICY_TEST=1 ./node_modules/.bin/playwright test tests/public-responsive.spec.ts --grep 'signed-out visitors' --trace off
	$(MAKE) test-go-race
	$(MAKE) test-go-fuzz

FUZZ_TIME ?= 30s
test-go-fuzz: ## Exercise privacy rules with generated synthetic data.
	cd functions/firebase-go && go test -run='^$$' -fuzz='^FuzzCampaignConsent$$' -fuzztime=$(FUZZ_TIME) -parallel=2 .
	cd functions/firebase-go && go test -run='^$$' -fuzz='^FuzzPublicCohortPrivacy$$' -fuzztime=$(FUZZ_TIME) -parallel=2 .

test-go-race: ## Run Go tests with the race detector.
	cd functions/firebase-go && go test -race -count=1 ./...

test-visual: check-node ## Render deterministic desktop/mobile admin states with installed Chrome.
	node scripts/run-visual-check.mjs

test-e2e-responsive: check-node ## Run Playwright checks across desktop and mobile browsers.
	npm run test:e2e:responsive

test-e2e-auth: check-node ## Run the opt-in staging Playwright magic-link journey.
	npm run test:e2e:auth

test-e2e-member-story: check-node ## Run the opt-in staging media upload and story-save journey.
	npm run test:e2e:member-story

smoke: check-node ## Run deployment smoke tests against SMOKE_BASE_URL.
	npm run smoke:deployment

join-reengagement: ## Extract Join candidates for ENV; pass RESULTS and optional ARGS.
	cd functions/firebase-go && go run ./cmd/reengagement --env "$(ENV)" --results "$(RESULTS)" $(ARGS)

update-service-providers: check-node ## Refresh the UK Jaguar EV service-provider directory from Jaguar's locator.
	node scripts/update-jaguar-service-providers.mjs

infra-config: ## Show resolved infrastructure values for ENV=staging|production.
	@ENV="$(ENV)" TFVARS="$(TFVARS)" $(INFRA_ENV_SCRIPT) config

infra-auth: ## Ensure gcloud user/ADC authentication and quota project for ENV.
	@ENV="$(ENV)" TFVARS="$(TFVARS)" $(INFRA_ENV_SCRIPT) auth

infra-init: ## Initialise the shared OpenTofu infrastructure root for ENV.
	@ENV="$(ENV)" TFVARS="$(TFVARS)" $(INFRA_ENV_SCRIPT) init

infra-workspace: ## Select or create the OpenTofu workspace matching ENV.
	@ENV="$(ENV)" TFVARS="$(TFVARS)" $(INFRA_ENV_SCRIPT) workspace

infra-dns-records: ## Show Firebase Hosting DNS records and validation state for ENV.
	@ENV="$(ENV)" TFVARS="$(TFVARS)" $(INFRA_ENV_SCRIPT) dns

infra-resend-dns-records: ## Show Resend sending-domain DNS records and validation state for ENV.
	@ENV="$(ENV)" TFVARS="$(TFVARS)" $(INFRA_ENV_SCRIPT) resend-dns

infra-email-domain: ## Reconcile supported Firebase Auth email settings and sender-domain verification for ENV.
	@ENV="$(ENV)" TFVARS="$(TFVARS)" $(INFRA_ENV_SCRIPT) email-domain

infra-plan: ## Authenticate and create an OpenTofu plan for ENV.
	@ENV="$(ENV)" TFVARS="$(TFVARS)" $(INFRA_ENV_SCRIPT) plan

infra-apply: secret-version-bootstrap ## Build the secret bootstrap tool, then authenticate and apply OpenTofu infrastructure for ENV.
	@ENV="$(ENV)" TFVARS="$(TFVARS)" $(INFRA_ENV_SCRIPT) apply

deploy-hosting-env: infra-apply ## Deploy all GCP/Firebase infrastructure for ENV.

write-functions-env: ## Write the Cloud Functions environment file from current env vars.
	node scripts/write-functions-env.mjs

authorize-preview-domain: ## Add FIREBASE_PREVIEW_URL to the Firebase Auth allowlist.
	node scripts/authorize-firebase-preview-domain.mjs

deploy-functions: write-functions-env ## Deploy all Go Cloud Functions to GCP.
	@if [ -z "$${GCP_PROJECT_ID}" ]; then echo "GCP_PROJECT_ID is required"; exit 1; fi
	@if [ -z "$${FUNCTIONS_SERVICE_ACCOUNT}" ]; then echo "FUNCTIONS_SERVICE_ACCOUNT is required"; exit 1; fi
	@for fn in $(FUNCTION_ENTRYPOINTS); do \
		echo "Deploying Cloud Function $$fn"; \
		secret_values="VIN_PEPPER=vin-pepper:latest,RESEND_API_KEY=resend-api-key:latest,IDEAL_POSTCODES_API_KEY=ideal-postcodes-api-key:latest,INSTAGRAM_ACCESS_TOKEN=instagram-access-token:latest"; \
		if [ "$${RESEND_WEBHOOK_ENABLED}" = "true" ]; then secret_values="$$secret_values,RESEND_WEBHOOK_SECRET=resend-webhook-secret:latest"; fi; \
		if node -e 'const rule = JSON.parse(require("./functions-env.json").MEMBER_FEATURE_ACCESS)["jlr-journeys"]; process.exit(rule && rule !== "off" ? 0 : 1)'; then secret_values="$$secret_values,JLR_CONFIG=jlr-config:latest"; fi; \
		secret_args=""; if [ -n "$${secret_values}" ]; then secret_args="--set-secrets=$${secret_values}"; fi; \
		gcloud functions deploy "$$fn" \
			--gen2 \
			--project="$${GCP_PROJECT_ID}" \
			--region="$${GCP_REGION:-$(GCP_REGION)}" \
			--runtime=go127 \
			--source=functions/firebase-go \
			--entry-point="$$fn" \
			--trigger-http \
			--allow-unauthenticated \
			--timeout=180s \
			--service-account="$${FUNCTIONS_SERVICE_ACCOUNT}" \
			--env-vars-file=functions-env.json $$secret_args; \
	done

deploy-hosting-preview: ## Deploy Firebase Hosting preview channel and extract its URL.
	@if [ -z "$${GCP_PROJECT_ID}" ]; then echo "GCP_PROJECT_ID is required"; exit 1; fi
	@if [ -z "$${CHANNEL_ID}" ]; then echo "CHANNEL_ID is required"; exit 1; fi
	@error_log="$(FIREBASE_PREVIEW_ERROR)"; \
	status=1; \
	for attempt in 1 2 3; do \
		: > "$$error_log"; \
		: > "$(FIREBASE_PREVIEW_JSON)"; \
		if NODE_OPTIONS="$${NODE_OPTIONS:+$${NODE_OPTIONS} }--require=./scripts/firebase-access-token-preload.cjs" npx firebase-tools hosting:channel:deploy "$${CHANNEL_ID}" --config "$${PREVIEW_CONFIG:-firebase.json}" --no-authorized-domains --project "$${GCP_PROJECT_ID}" --expires 14d --json --debug > "$(FIREBASE_PREVIEW_JSON)" 2>"$$error_log"; then \
			status=0; \
			break; \
		else \
			status=$$?; \
		fi; \
		cat "$$error_log" >&2; \
		if [ "$$attempt" -lt 3 ]; then \
			echo "Firebase Hosting preview deployment attempt $$attempt failed; retrying." >&2; \
			sleep $$((attempt * 5)); \
		fi; \
	done; \
	cat "$$error_log" >&2; \
	if [ "$$status" -ne 0 ]; then \
		echo "Firebase Hosting preview deployment failed with exit code $$status." >&2; \
		if [ -s "$(FIREBASE_PREVIEW_JSON)" ]; then cat "$(FIREBASE_PREVIEW_JSON)" >&2; fi; \
		if [ -n "$${GITHUB_STEP_SUMMARY:-}" ]; then \
			{ \
				echo "### Firebase Hosting preview deployment error"; \
				echo '```text'; \
				tail -80 "$$error_log"; \
				echo '```'; \
			} >> "$${GITHUB_STEP_SUMMARY}"; \
		fi; \
		exit "$$status"; \
	fi; \
	rm -f "$$error_log"
	node scripts/extract-firebase-preview-url.mjs "$(FIREBASE_PREVIEW_JSON)"

delete-hosting-preview: ## Delete a Firebase Hosting preview channel; requires GCP_PROJECT_ID and CHANNEL_ID.
	@test -n "$(GCP_PROJECT_ID)" || (echo "GCP_PROJECT_ID is required" >&2; exit 2)
	@test -n "$(CHANNEL_ID)" || (echo "CHANNEL_ID is required" >&2; exit 2)
	NODE_OPTIONS="$${NODE_OPTIONS:+$${NODE_OPTIONS} }--require=./scripts/firebase-access-token-preload.cjs" npx firebase-tools hosting:channel:delete "$(CHANNEL_ID)" --project "$(GCP_PROJECT_ID)" --force

deploy-hosting-production: ## Deploy Firebase Hosting production.
	@if [ -z "$${GCP_PROJECT_ID}" ]; then echo "GCP_PROJECT_ID is required"; exit 1; fi
	NODE_OPTIONS="$${NODE_OPTIONS:+$${NODE_OPTIONS} }--require=./scripts/firebase-access-token-preload.cjs" npx firebase-tools deploy --only hosting --project "$${GCP_PROJECT_ID}"
