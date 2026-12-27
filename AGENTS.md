# AGENTS.md

## Проект

Учебный сервис бронирования встреч в духе Cal.com: Go backend, TypeScript + React + Vite frontend, TypeSpec-контракт API. Владелец один и задан заранее, авторизации нет, данные хранятся в памяти процесса.

## Окружение и команды

Всё окружение и задачи — через mise (`mise.toml`, `mise.lock`): Go 1.27.5, Node 26.13.0, pnpm 12.30.1, hk 2.19.0, pitchfork 2.41.0.

- `mise run setup` — установить зависимости и git-хуки.
- `mise run check` — все проверки: формат, линтеры, `jactionlint`, тесты backend/contract/frontend и E2E.
- `mise run test-backend`, `mise run test-frontend`, `mise run test-contract`, `mise run test-e2e` — отдельные наборы тестов.
- `mise run fix` — применить автоисправления hk.

## Структура

- `backend/` — Go API и доменная логика (`internal/booking`), тесты `go test -race ./...`.
- `frontend/` — React + Vite + TypeScript, Vitest + Testing Library, Playwright E2E, сгенерированный SDK в `src/sdk/`.
- `contract/` — TypeSpec-контракт (`main.tsp`); из него генерируются `contract/tsp-output/openapi.yaml` и SDK в `frontend/src/sdk/`. Сгенерированные файлы руками не править — менять контракт и запускать `mise run test-contract`.
- `hk.pkl` — git-хуки: pre-commit (формат и линт изменённых файлов), commit-msg (commitlint), pre-push (проверки и тесты).

## Коммиты: Conventional Commits

Формат: `<type>(<scope>): <subject>`

- type: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- scope (желателен): `backend`, `frontend`, `contract`, `ci`, `hooks`, `deps`, `docs`, `mise`.
- subject: английский, повелительное наклонение, первая буква строчная, без точки в конце, до 72 символов.
- тело — через пустую строку: что и почему, строки до 100 символов.
- ломающие изменения — `type(scope)!: ...` или футер `BREAKING CHANGE: ...`.
- Формат проверяется `commitlint` (`commitlint.config.mjs`, `@commitlint/config-conventional`) в `commit-msg`-хуке.
