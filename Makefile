.PHONY: test test-backend test-frontend test-e2e

test: test-backend test-frontend

test-backend:
	cd backend && go vet ./... && go test -race ./...

test-frontend:
	cd frontend && pnpm test && pnpm run lint && pnpm run build

test-e2e:
	cd frontend && pnpm run test:e2e
