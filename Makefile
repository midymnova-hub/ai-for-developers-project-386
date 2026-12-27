.PHONY: test test-backend

test: test-backend

test-backend:
	cd backend && go vet ./... && go test -race ./...
