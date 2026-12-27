.PHONY: test test-backend test-frontend test-contract test-e2e

test: test-backend test-frontend test-contract

test-backend:
	cd backend && go vet ./... && go test -race ./...

test-frontend:
	cd frontend && pnpm test && pnpm run lint && pnpm run build

test-contract:
	cd contract && pnpm run build && pnpm run sdk
	@test -z "$$(git status --porcelain -- contract/tsp-output frontend/src/sdk)" || (git status --short -- contract/tsp-output frontend/src/sdk; echo "Contract artifacts are out of date; regenerate them with make test-contract"; exit 1)

test-e2e:
	cd frontend && pnpm run test:e2e
