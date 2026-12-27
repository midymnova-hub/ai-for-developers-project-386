# AGENTS.md

## Проект

Учебный сервис бронирования встреч в духе Cal.com (Hexlet). Go backend, TypeScript + React + Vite frontend, TypeSpec-контракт API. Владелец один и задан заранее, авторизации и внешних календарей нет, данные в памяти процесса (перезапуск сбрасывает записи).

## Окружение и команды

Всё окружение и задачи — через mise (`mise.toml`, `mise.lock`): Go 1.27.5, Node 26.13.0, pnpm 12.30.1, hk 2.19.0, pitchfork 2.41.0, commitlint.

- `mise run setup` — зависимости + `hk install --mise`.
- `mise run check` — единая точка входа: `hk check --all` (формат, линтеры, `jactionlint`, `mise run test`) + E2E.
- Точечно: `mise run test-backend`, `mise run test-contract`, `mise run test-frontend`, `mise run test-e2e`; автоисправления — `mise run fix`.
- `mise run test` запускает backend → contract → frontend **последовательно**. Не переводить на параллель: генерация SDK в `test-contract` конфликтует с `oxlint`/сборкой frontend.
- Один тест: `cd backend && go test -race ./internal/booking -run TestConcurrentBookingSingleWinner`; `cd frontend && pnpm exec vitest run src/App.test.tsx`; `cd frontend && pnpm exec playwright test e2e/smoke.spec.ts`.

## Структура и что важно знать

- `backend/` — Go, только стандартная библиотека; `main.go` — HTTP-сервер (`PORT`, по умолчанию 8080) с одним `GET /health`. Маршруты `/api/*` из контракта в HTTP ещё не реализованы.
- `backend/internal/booking/service.go` — in-memory домен: типы встреч, слоты, запись. Константы: `Europe/Moscow`, 09:00–18:00, шаг 30 мин, окно 14 календарных дней; `NewService(now func() time.Time)` — часы инжектируются для детерминированных тестов. Пересечения запрещены (стык «конец = начало» разрешён), проверка слота и запись атомарны под `sync.Mutex`.
- `contract/` — источник истины API: `main.tsp` → `contract/tsp-output/openapi.yaml` → SDK `frontend/src/sdk/`. Сгенерированные файлы руками не править; после изменения контракта — `mise run test-contract` (перегенерирует и падает при drift).
- Генератор SDK (`@hey-api/openapi-ts` 0.99) ставится в `contract/` вместе с `typescript@6.0.3`: на TypeScript 7 генератор падает. Не переносить его во `frontend/` и не обновлять TS в `contract/` без проверки.
- `frontend/` — React 19 + Vite 8 + TypeScript 7; Vitest + Testing Library (`src/**/*.test.{ts,tsx}`), Playwright E2E (`e2e/`). `playwright.config.ts` сам поднимает backend на 18080 и Vite на 5173. `pnpm run build` = `tsc -b && vite build`. Пока это стартовый шаблон Vite, UI записи не реализован.
- `hk.pkl` — хуки: pre-commit (фиксит и стейджит изменённые файлы: `go-fmt`, `go-vet`, `oxlint`, `tsp-format`, `mise`), commit-msg (`commitlint`), pre-push/check/fix (плюс `jactionlint` и `mise run test`). `mise run check` дополнительно запускает E2E.

## Git и коммиты

- Коммиты — Conventional Commits, проверяется `commitlint` (`commitlint.config.mjs`). Формат: `<type>(<scope>): <subject>`; type: `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`; scope: `backend`, `frontend`, `contract`, `ci`, `hooks`, `deps`, `docs`, `mise`; subject на английском, повелительное наклонение, строчная первая буква, без точки, до 72 символов; тело через пустую строку, строки до 100; ломающие изменения `!:` или `BREAKING CHANGE:`.
- В этой машине у git CLI нет credentials: пушить в `github.com/midymnova-hub/ai-for-developers-project-386` через GitHub MCP (`tools.github.*`), предварительно согласовав текст коммита. `git fetch`/`git reset --hard origin/main` работают для синхронизации локального клона.
- `.mise/` — локальное состояние mise, в `.gitignore`.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues of `midymnova-hub/ai-for-developers-project-386`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context layout: `GLOSSARY.md` and `docs/adr/` at repo root. See `docs/agents/domain.md`.
