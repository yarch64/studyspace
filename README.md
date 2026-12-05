# STUDYSPACE

Образовательная платформа: совместная учёба в комнатах, база знаний, структурированные дискуссии и AI-конспекты. Единый backend и общая система аккаунтов для веба, Windows и Android.

> Текущее состояние: **этапы 1–6 завершены и проверены** — авторизация, профиль, дашборд, комнаты с WebSocket и Pomodoro, база знаний с графом, дискуссии, AI-конспекты на GigaChat, статистика, поиск и уведомления. Остались клиенты Windows/Android и landing с релизами — см. [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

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
      services/      # activity, rooms, pomodoro, ai/
      websocket/     # комната: presence, таймер, статусы
    migrations/      # Alembic
    tests/           # Pytest
  frontend/
    src/
      components/    # UI-кит и layout
      features/      # auth, dashboard, profile, rooms, notes, discussions, documents, statistics, search, notifications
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
./.venv/bin/pytest -q          # 53 теста: авторизация, комнаты, заметки, дискуссии, документы, статистика, поиск, уведомления, AI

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

## Учебные комнаты

- Создание, редактирование и удаление комнат; публичные и приватные с уникальным кодом приглашения.
- Роли Owner / Moderator / Member; права проверяются на сервере.
- WebSocket-синхронизация участников, онлайн-статусов и смены статуса «Учусь / Перерыв / Отошёл».
- Общий Pomodoro: 25/5/15 по умолчанию, настраиваемые интервалы, автоматическое переключение режимов и длинный перерыв после четырёх рабочих циклов.
- Сервер — источник истины по таймеру: клиент считает обратный отсчёт от `ends_at` с поправкой на `server_time`, управление доступно только владельцу и модератору.
- Учёт учебных сессий: сессия открывается при подключении и закрывается при потере последнего соединения, без двойного учёта.
- Аутентификация WebSocket через subprotocol — access-токен не попадает в URL и логи.
- REST: `/rooms`, `/rooms/{id}`, join/leave, join-by-code, участники и история сессий.

## База знаний

- Заметки с TipTap: заголовки, списки, цитаты, блоки кода, ссылки и изображения по URL.
- Автосохранение с debounce 900 мс и индикатором состояния; сохранение при уходе со страницы.
- Теги: нормализация, до 10 на заметку, фильтрация и счётчики.
- Связанные заметки и граф знаний на React Flow; клик по узлу открывает заметку.
- Приватные и публичные заметки, каталог публичных с автором и датой публикации.
- Markdown-импорт и экспорт через `marked` и `turndown`.
- Права: читать приватную заметку может только автор, публичную — любой авторизованный пользователь; редактирует только автор.
- REST: `/notes`, `/notes/public`, `/notes/graph`, `/notes/tags`, связи `/notes/{id}/links`.

## Дискуссии

- Создание дискуссий с основным вопросом, описанием и категорией.
- Дерево аргументов: позиции «За», «Против» и «Уточнение», вложенные ответы и контраргументы.
- Ограничение глубины — 6 уровней; сервер отклоняет более глубокие ответы.
- Голосование за аргументы с защитой от повторного голоса; за собственный аргумент голосовать нельзя.
- Источники: ссылка и название, до 5 на аргумент.
- Редактирование и удаление собственных аргументов; удаление каскадно убирает ответы.
- Сортировка дерева: по популярности, времени и числу ответов.
- REST: `/discussions`, `/discussions/{id}/arguments`, `/arguments/{id}/reply`, `/arguments/{id}/vote`, `/arguments/{id}/sources`.

## Документы и AI-конспекты

- Загрузка PDF и TXT до 20 МБ с проверкой типа, магии PDF и размера; текст извлекается через `pypdf` с поддержкой UTF-8 и Windows-1251.
- Генерация конспекта через GigaChat в фоне: статусы «Загружен → Обработка → Готов / Ошибка», повторный запуск и понятные сообщения об ошибках.
- Результат: краткое содержание, ключевые понятия, основные тезисы, 5–10 вопросов и карточки вопрос-ответ.
- Редактирование структурированного конспекта, экспорт Markdown и создание заметки из конспекта.
- Документы приватны: доступ только у владельца; исходный файл сохраняется при ошибке AI.
- Текст документа отправляется в GigaChat — это внешний провайдер.

## Статистика, поиск и уведомления

- Статистика строится только на завершённых учебных сессиях: всего, сегодня, за неделю и месяц, число сессий, средняя длительность, активность по дням, распределение по категориям и история занятий. Двойной учёт исключён.
- Глобальный поиск использует PostgreSQL Full Text Search (`russian`) по публичным заметкам, доступным комнатам и дискуссиям; пользователи ищутся по username и bio. Есть фильтр по типу.
- Уведомления: ответ в вашей дискуссии, ответ на ваш аргумент, голос за аргумент и упоминания `@username`. Непрочитанные, отметка прочтения (по одному или все), удаление, счётчик в сайдбаре и страница уведомлений.
- REST: `/statistics/*`, `/search`, `/notifications`, `/notifications/unread-count`, `/notifications/read`.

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

1. Tauri (Windows EXE) и Capacitor (Android APK) на общем frontend.
2. Landing website, GitHub Pages, GitHub Releases и CI/CD.
