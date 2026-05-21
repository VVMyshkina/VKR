# Stage 1: Build frontend
FROM node:20-alpine AS frontend-builder

WORKDIR /app
COPY web-ui/package*.json ./
RUN npm ci
COPY web-ui/ ./
RUN npm run build

# Stage 2: Build Go API
FROM golang:1.25-alpine AS api-builder

WORKDIR /app
COPY api/go.mod api/go.sum ./
RUN go mod download

COPY api/ ./

RUN go install github.com/swaggo/swag/cmd/swag@latest
RUN swag init -g cmd/app/main.go --output docs

RUN go build -o app cmd/app/main.go

# Stage 3: Runtime
FROM alpine:latest

RUN apk --no-cache add ca-certificates

WORKDIR /app

COPY --from=api-builder /app/app .
COPY --from=api-builder /app/docs ./docs
COPY --from=frontend-builder /app/dist ./web

EXPOSE 8080

CMD ["./app"]
