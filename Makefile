SHELL=/bin/bash

override VERSION := $(shell jq -r '.version' manifest.json)

FILES = LICENSE README.md manifest.json background.js browser-polyfill.js error.html error.js \
	choose-window.html choose-window.css choose-window.js \
	options/options.css options/options.html options/options.js \
        $(wildcard icons/*.svg icons/*.png)

.PHONY: all xpi lint test sync check-tag release

all: lint test
xpi: sync ReplaceAllInTabs-${VERSION}.xpi

ReplaceAllInTabs-${VERSION}.xpi: Makefile ${FILES}
	zip $@ ${FILES}

sync_json = @jq --arg v "$(VERSION)" '$(1)' $(2) > $(2).tmp && { cmp -s $(2).tmp $(2) && rm $(2).tmp || mv $(2).tmp $(2); }

check-tag:
	@tag=""; \
	if [ "$$GITHUB_REF_TYPE" = "tag" ]; then \
		tag="$$GITHUB_REF_NAME"; \
	else \
		tag=$$(git describe --exact-match --tags HEAD 2>/dev/null || true); \
	fi; \
	if [ -n "$$tag" ] && [ "$$tag" != "v$(VERSION)" ]; then \
		echo "ERROR: tag $$tag does not match manifest version v$(VERSION)" >&2; \
		exit 1; \
	fi

sync: check-tag
	$(call sync_json,.version_name = $$v,manifest.json)
	$(call sync_json,.version = $$v,package.json)
	$(call sync_json,.version = $$v | .packages[""].version = $$v,package-lock.json)

lint: sync
	@echo "Installing Node dependencies (if needed)..."
	npm install
	@echo "Running linter..."
	npm run lint

test: sync
	@echo "Installing Node dependencies (if needed)..."
	npm install
	@echo "Running tests..."
	npm test

release: sync
	@echo "Checking for uncommitted changes..."
	@git diff --quiet HEAD -- || (echo "ERROR: Uncommitted changes found. Please commit or stash them." && exit 1)
	@if git rev-parse "v$(VERSION)^{commit}" >/dev/null 2>&1; then \
		echo "ERROR: tag v$(VERSION) already exists." >&2; \
		exit 1; \
	fi
	@echo "Creating release tag v$(VERSION)..."
	git tag -a "v$(VERSION)" -m "Release $(VERSION)"
	@echo "Created local tag v$(VERSION). Push the tag when ready."
