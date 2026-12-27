.PHONY: test test-backend test-frontend

test: test-backend test-frontend

test-backend:
	cd backend && go vet ./... && go test -race ./...

test-frontend:
	cd frontend && pnpm test && pnpm run lint && pnpm run build
