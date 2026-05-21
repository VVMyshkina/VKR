.PHONY: test test-service test-handler test-all lint build

# Run all tests (requires TEST_DATABASE_URL and TEST_REDIS_URL or local defaults).
# JWT_SECRET must match handler.jwtKey — pass it explicitly:
#   make test JWT_SECRET=TESTKEY
JWT_SECRET ?= TESTKEY
TEST_DATABASE_URL ?= postgres://postgres:supersecret@localhost:5432/petelka_test?sslmode=disable
TEST_REDIS_URL    ?= localhost:6379
TEST_REDIS_PASS   ?=

GOTEST_FLAGS = -v -timeout 120s -count=1
GOTEST_ENV   = JWT_SECRET=$(JWT_SECRET) \
               TEST_DATABASE_URL=$(TEST_DATABASE_URL) \
               TEST_REDIS_URL=$(TEST_REDIS_URL) \
               TEST_REDIS_PASS=$(TEST_REDIS_PASS)

test-service:
	$(GOTEST_ENV) go test $(GOTEST_FLAGS) ./tests/service/...

test-handler:
	$(GOTEST_ENV) go test $(GOTEST_FLAGS) ./tests/handler/...

test: test-service test-handler

lint:
	go vet ./...
	golangci-lint run --timeout=5m

build:
	go install github.com/swaggo/swag/cmd/swag@latest
	swag init -g cmd/app/main.go --output docs
	go build -o app cmd/app/main.go
