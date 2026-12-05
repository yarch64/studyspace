# DEVELOPMENT STATUS

Дата: 06.12.2026
Текущий этап: **1 — Foundation (завершён)**
Следующий этап: **2 — Учебные комнаты и WebSocket**

## Что сделано

### Backend

- [x] Структура `backend/app` (api, core, models, schemas, services, websocket).
- [x] Конфигурация через pydantic-settings, `.env`, отдельный development/production флаг.
- [x] PostgreSQL, SQLAlchemy 2, Alembic; первая миграция применена.
- [x] Модели: `users`, `refresh_tokens`, `activity_logs` с FK, индексами и каскадами.
- [x] Регистрация, вход, refresh с ротацией, выход; Argon2id, JWT.
- [x] Refresh-токен в HttpOnly cookie, в БД — SHA-256 хеш; reuse detection.
- [x] `GET/PATCH /users/me`, публичный профиль `GET /users/{username}`.
- [x] `GET /dashboard/overview` (реальные данные; пустые состояния до появления модулей).
- [x] Rate limiting чувствительных маршрутов.
- [x] OpenAPI/Swagger на `/docs`.
- [x] 10 pytest-тестов авторизации, прав доступа и профиля — **все проходят**.

### AI (GigaChat)

- [x] OAuth 2.0: `Basic base64(client_id:client_secret)` + `RqUID`, scope `GIGACHAT_API_PERS`.
- [x] Кеширование access token с автообновлением, повтор запроса при 401.
- [x] `AIService` (абстракция) и `GigaChatProvider`.
- [x] `Summarizer`: разбиение текста на фрагменты, промежуточные конспекты, агрегация.
- [x] Pydantic-схема конспекта: summary, key_concepts, main_points, questions, flashcards.
- [x] `GET /api/v1/ai/status` (защищён авторизацией).
- [x] 7 тестов AI-модуля с mock-провайдером.
- [ ] Загрузка PDF/TXT, извлечение текста, сохранение конспектов и UI — следующий шаг AI-этапа.

### Frontend

- [x] Vite + React 19 + TypeScript + Tailwind.
- [x] Дизайн-система: CSS-переменные, тёмная/светлая темы, карточки, кнопки, поля, empty states, skeleton-состояния загрузки.
- [x] Роутинг React Router, защищённые маршруты.
- [x] API-клиент с автоматическим refresh при 401.
- [x] Zustand: auth, theme, toast; TanStack Query.
- [x] Страницы входа и регистрации с клиентской и серверной валидацией.
- [x] Dashboard на реальном API: приветствие, дата, статистика, график 7 дней, активность.
- [x] Профиль: редактирование bio и аватара, сохранение на backend.
- [x] Адаптивная навигация (sidebar на десктопе, drawer на мобильных).
- [x] `npm run build` проходит (tsc + vite).

## Как проверено

| Команда | Результат |
|---|---|
| `pytest -q` | 17 passed |
| `npm run build` | success, 327 kB JS (gzip 103 kB) |
| GigaChat OAuth | 200, access token получен |
| GigaChat `GET /models` | 200 (GigaChat, GigaChat-2, GigaChat-Max, …) |
| GigaChat `POST /chat/completions` | 200, тестовый ответ получен |
| `GET /health` | 200 `{"status":"ok"}` |
| Регистрация через Vite-прокси | 201, access token выдан |
| Вход + `GET /users/me` через прокси | 200, пользователь возвращён |
| `POST /auth/refresh` | 200, новая пара токенов |
| `POST /auth/logout` → `POST /auth/refresh` | 204 → 401 |

## Известные ограничения

1. **Docker Compose не запускался** — Docker на машине отсутствует. Файлы подготовлены, требуют проверки на машине с Docker.
2. **Rate limiting in-memory** — при нескольких инстансах нужен Redis.
3. **Refresh-токен: 30-секундное окно** повторного использования для параллельных вкладок. Компромисс между UX и reuse detection; для production можно уменьшить/ужесточить.
4. **Frontend-тесты отсутствуют** — проверялись сборка и ручные сценарии; unit/e2e тесты добавить на этапе финализации.
5. **GigaChat подключён и проверен**, но пользовательские сценарии (загрузка документов, извлечение PDF/TXT, сохранение и редактирование конспектов, UI) ещё не реализованы.
6. Dashboard возвращает нули и пустые списки, пока не реализованы комнаты/заметки — это осознанное поведение, а не заглушка с фиктивными данными.
7. Кнопки «Создать комнату/заметку» намеренно disabled с пояснением до реализации соответствующих модулей.

## Следующий конкретный шаг

Этап 2: реализовать `rooms`, `room_members`, `room_sessions`, `user_sessions`; CRUD комнат, роли Owner/Moderator/Member, вход/выход, WebSocket-менеджер, серверный Pomodoro-таймер и синхронизацию статусов.
