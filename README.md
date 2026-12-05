# STUDYSPACE

Образовательная платформа: совместная учёба в комнатах, база знаний, структурированные дискуссии и AI-конспекты. Единый backend и общая система аккаунтов для веба, Windows и Android.

> Текущее состояние: **Этап 1 (Foundation) завершён и проверен**. Учебные комнаты, заметки, дискуссии, AI, статистика и клиенты для Windows/Android ещё не реализованы — см. [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

## Стек

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Zustand, Lucide.
- **Backend:** Python 3.12, FastAPI, SQLAlchemy 2, Alembic, Pydantic, JWT, Argon2.
- **БД:** PostgreSQL 16.
- **Инфраструктура:** Docker Compose (подготовлен, локально не запускался — Docker не установлен).

## Структура

```
studyspace/
  backend/
    app/
      api/v1/        # auth, users, dashboard
      core/          # config, db, security, deps, rate limit
      models/        # User, RefreshToken, ActivityLog
      schemas/       # Pydantic-схемы
      services/      # activity, ai/ (заготовка)
      websocket/     # заготовка для комнат
    migrations/      # Alembic
    tests/           # Pytest
  frontend/
    src/
      components/    # UI-кит и layout
      features/      # auth, dashboard, profile
      lib/           # api-клиент, query client, утилиты
      stores/        # Zustand: auth, theme, toast
      styles/        # CSS-переменные и темы
      types/         # типы API
  docker-compose.yml
  README.md
  DEVELOPMENT_STATUS.md
```

## Локальный запуск (macOS, без Docker)

Требуются Node 20+, Python 3.12, PostgreSQL 16.

```bash
# 1. Базы данных
brew services start postgresql@16
createdb studyspace
createdb studyspace_test

# 2. Backend
cd backend
python3.12 -m venv .venv
./.venv/bin/pip install -r requirements.txt
cp .env.example .env        # заполните SECRET_KEY и DATABASE_URL
./.venv/bin/alembic upgrade head
./.venv/bin/uvicorn app.main:app --reload --port 8000

# 3. Frontend (в отдельном терминале)
cd frontend
npm install
npm run dev
```

- Веб-приложение: http://localhost:5173
- Swagger: http://localhost:8000/docs
- Health: http://localhost:8000/health

Frontend проксирует `/api` на `http://127.0.0.1:8000` (см. `frontend/vite.config.ts`), поэтому cookie refresh-токена работают как same-origin.

### Переменные окружения backend

| Переменная | Описание |
|---|---|
| `SECRET_KEY` | Секрет подписи JWT (обязательно) |
| `DATABASE_URL` | `postgresql+psycopg://user@host:5432/studyspace` |
| `CORS_ORIGINS` | Список origin через запятую |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | Время жизни access-токена (15) |
| `REFRESH_TOKEN_EXPIRE_DAYS` | Время жизни refresh-токена (30) |
| `RATE_LIMIT_ENABLED` | Лимитер чувствительных маршрутов |
| `GIGACHAT_CLIENT_ID` / `GIGACHAT_CLIENT_SECRET` | Ключи GigaChat (только backend) |

Секреты не коммитятся: `.env` в `.gitignore`.

## Тесты и проверки

```bash
cd backend
./.venv/bin/pytest -q          # 17 тестов: авторизация, доступ, AI-суммаризатор

cd frontend
npm run build                  # tsc -b + vite build
npm run lint                   # oxlint
```

Фактические результаты последнего прогона — в [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

## Docker Compose (подготовлено)

```bash
cp .env.example .env
docker compose up --build
```

- frontend: http://localhost:8080
- backend: http://localhost:8000

Конфигурация не проверялась в этой среде: Docker на машине не установлен.

## Безопасность (реализовано)

- Пароли — Argon2id.
- Access-токен — JWT 15 минут, хранится только в памяти frontend.
- Refresh-токен — HttpOnly cookie, в БД хранится SHA-256 хеш, ротация при обновлении.
- При повторном использовании старого refresh-токена (после 30-секундного окна) отзываются все сессии.
- Проверка прав на каждом защищённом маршруте, защита от IDOR через выборку по текущему пользователю.
- Rate limiting на регистрацию и вход (in-memory; для production нужен Redis).
- Серверная валидация Pydantic, уникальность email/username.

## AI (GigaChat)

Провайдер подключён и проверен реальными запросами.

- OAuth 2.0: `Authorization: Basic base64(client_id:client_secret)` + `RqUID`, scope `GIGACHAT_API_PERS`.
- Access token кешируется до истечения срока и обновляется автоматически.
- Модель по умолчанию — `GigaChat`; доступны `GigaChat-2`, `GigaChat-Pro`, `GigaChat-Max`.
- `AIService` — абстракция провайдера; `Summarizer` режет документ на фрагменты, обрабатывает по частям и агрегирует итоговый конспект.
- Ключи хранятся только в `backend/.env` и не попадают в репозиторий, логи и клиентские сборки.
- `GET /api/v1/ai/status` (требует авторизации) сообщает провайдера, модель и факт настройки.

Домены Сбера используют российские корневые сертификаты. Для локальной разработки допускается `GIGACHAT_VERIFY_SSL=false`; в production установите сертификаты и включите проверку TLS.

## Дальнейшие этапы

1. Учебные комнаты: CRUD, роли, приглашения, WebSocket, общий Pomodoro, история сессий.
2. База знаний: TipTap, теги, связи, публичные заметки, граф React Flow.
3. Дискуссии: дерево аргументов, голосования, источники.
4. AI: GigaChat OAuth, очередь, PDF/TXT, конспекты.
5. Статистика, поиск, уведомления.
6. Tauri (Windows), Capacitor (Android), landing, GitHub Actions/Releases.
