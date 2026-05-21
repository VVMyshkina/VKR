# Restore Guide

Files in this directory:

- `dump-petelka-202603311427.sql` — PostgreSQL custom archive dump created by `pg_dump` (`PGDMP` header). Restore it with `pg_restore`.
- `petelka.zip` — MinIO object dump. The archive root is `petelka/`, which matches the bucket name used by this project.

## Prerequisites

- Running stack from the repo root via `docker compose up -d`
- Existing `.env` with at least:
  - `POSTGRES_USER`
  - `POSTGRES_PASSWORD`
  - `POSTGRES_DB`
  - `MINIO_ACCESS_KEY`
  - `MINIO_SECRET_KEY`

## 1. Stop the app

Stop the application before restoring the database so it does not keep active connections:

```bash
docker compose stop app
```

## 2. Restore PostgreSQL

This dump contains `CREATE DATABASE petelka`, so restore it with `--create` and connect to the maintenance database:

```bash
cat dump/dump-petelka-202603311427.sql | docker compose exec -T postgres \
  pg_restore \
  -U "${POSTGRES_USER}" \
  -d postgres \
  --clean \
  --if-exists \
  --create \
  --no-owner \
  --no-privileges
```

If your shell session does not export variables from `.env`, use explicit values:

```bash
cat dump/dump-petelka-202603311427.sql | docker compose exec -T postgres \
  pg_restore \
  -U petelka \
  -d postgres \
  --clean \
  --if-exists \
  --create \
  --no-owner \
  --no-privileges
```

## 3. Restore MinIO objects

Unpack the archive locally:

```bash
rm -rf dump/minio-restore
mkdir -p dump/minio-restore
unzip -o dump/petelka.zip -d dump/minio-restore
```

Upload the extracted objects to the MinIO bucket using a temporary `minio/mc` client container:

```bash
docker run --rm \
  --network petelka_default \
  -v "$(pwd)/dump/minio-restore:/restore" \
  minio/mc sh -c '
    mc alias set local http://minio:9000 minioadmin changeme &&
    mc mb --ignore-existing local/petelka &&
    mc cp --recursive /restore/petelka/ local/petelka/
  '
```

If you want a full replacement instead of additive upload, wipe the bucket before copying:

```bash
docker run --rm \
  --network petelka_default \
  minio/mc sh -c '
    mc alias set local http://minio:9000 minioadmin changeme &&
    mc rm --recursive --force local/petelka
  '
```

Then run the upload command above again.

If your MinIO credentials differ from the defaults, replace `minioadmin changeme` with the values from `.env`.

## 4. Start the app again

```bash
docker compose up -d app
docker compose ps
docker compose logs --tail=200 app
```

## 5. Quick verification

```bash
docker compose exec -T postgres psql -U petelka -d petelka -c '\dt'
curl -I http://127.0.0.1:8080
```
