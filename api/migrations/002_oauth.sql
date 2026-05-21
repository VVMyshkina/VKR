-- Миграция: поддержка OAuth-авторизации
-- Применять к существующей БД один раз:
--   psql $DATABASE_URL -f api/migrations/002_oauth.sql

-- 1. Разрешаем NULL-пароль для пользователей, зарегистрированных через OAuth
ALTER TABLE users ALTER COLUMN password DROP NOT NULL;

-- 2. Таблица OAuth-аккаунтов
--    provider         — 'google' | 'github'
--    provider_user_id — ID пользователя на стороне провайдера
--    Один пользователь может иметь несколько провайдеров.
--    Один провайдер+ID всегда ведёт к одному пользователю.
CREATE TABLE IF NOT EXISTS oauth_accounts (
    id               SERIAL PRIMARY KEY,
    user_id          INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider         VARCHAR(50)  NOT NULL,
    provider_user_id VARCHAR(255) NOT NULL,
    created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (provider, provider_user_id)
);
