# Petelka

Интернет-магазин пряжи и изделий. Монорепозиторий — фронтенд собирается вместе с бэкендом в один Docker-образ.

## Структура

```
petelka/
├── api/          # Go REST API (gorilla/mux, PostgreSQL, Redis, MinIO)
├── web-ui/       # React + TypeScript + Vite фронтенд
├── Dockerfile    # Мультистадийная сборка: node → golang → alpine
├── docker-compose.yml
└── .env          # Переменные окружения (не коммитить в git)
```

## Быстрый старт

### Требования

- Docker & Docker Compose
- Внешние сервисы: PostgreSQL, Redis, MinIO (указать в `.env`)

### Запуск

```bash
# Скопировать и настроить переменные окружения
cp .env .env.local   # или отредактировать .env

# Запустить
docker compose up -d

# Приложение доступно на http://localhost:8080
```

### Сборка образа вручную

```bash
docker build -t petelka:latest .
```

## Переменные окружения (`.env`)

| Переменная       | Описание                              | Пример                                          |
|------------------|---------------------------------------|-------------------------------------------------|
| `DATABASE_URL`   | PostgreSQL connection string          | `postgres://user:pass@host:5432/db?sslmode=disable` |
| `REDIS_URL`      | Redis адрес                           | `localhost:6379`                                |
| `REDIS_PASS`     | Redis пароль                          | `redis-secret`                                  |
| `JWT_SECRET`     | Секрет для подписи JWT                | `changeme`                                      |
| `MINIO_ENDPOINT` | MinIO endpoint                        | `minio.example.com`                             |
| `MINIO_ACCESS_KEY` | MinIO access key                    | `minioadmin`                                    |
| `MINIO_SECRET_KEY` | MinIO secret key                    | `miniosecret`                                   |
| `MINIO_BUCKET`   | Имя бакета                            | `petelka`                                       |
| `MINIO_USE_SSL`  | Использовать SSL для MinIO            | `true`                                          |
| `APP_PORT`       | Порт приложения                       | `8080`                                          |

## API

Swagger UI доступен по адресу: `http://localhost:8080/swagger/`

Метрики Prometheus: `http://localhost:8080/metrics`

## CI/CD

GitHub Actions автоматически:
1. **lint** — проверяет Go код (`golangci-lint`) и сборку фронтенда
2. **test** — запускает интеграционные тесты Go с PostgreSQL и Redis
3. **build** — собирает и публикует Docker-образ в `ghcr.io` (только при push в `main`)

Образ публикуется в GitHub Container Registry:
```
ghcr.io/<owner>/<repo>:latest
ghcr.io/<owner>/<repo>:<sha>
```

## Разработка

### API (Go)

```bash
cd api
go run cmd/app/main.go
```

### Web UI (React + Vite)

```bash
cd web-ui
npm install
npm run dev
```
