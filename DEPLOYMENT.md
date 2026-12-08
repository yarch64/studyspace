# DEPLOYMENT

Инструкция для production-развёртывания STUDYSPACE. Ничего из описанного ниже не было развёрнуто автоматически: на машине разработки нет production-сервера, домена и Docker. Все шаги нужно выполнить владельцу проекта.

## 1. Что понадобится

- VPS или хостинг с Docker (2 ГБ RAM достаточно для старта).
- Домен и HTTPS-сертификат (Let's Encrypt).
- PostgreSQL 16 (в Docker Compose уже есть).
- Аккаунт GigaChat с `client_id` и `client_secret`.
- GitHub-репозиторий с правами на Actions и Releases.

## 2. Backend

```bash
git clone https://github.com/yarch64/studyspace.git
cd studyspace
cp .env.example .env
```

Заполните `.env`:

```env
POSTGRES_USER=studyspace
POSTGRES_PASSWORD=<сильный пароль>
POSTGRES_DB=studyspace
SECRET_KEY=<openssl rand -base64 48>
CORS_ORIGINS=https://app.example.com,https://api.example.com,capacitor://localhost,tauri://localhost,http://tauri.localhost
GIGACHAT_CLIENT_ID=<id>
GIGACHAT_CLIENT_SECRET=<secret>
```

`backend/.env` для локального запуска не используется в контейнере: переменные передаёт `docker-compose.yml`.

Запуск:

```bash
docker compose up -d --build
docker compose logs -f backend
```

Backend-контейнер сам применяет `alembic upgrade head`. Проверка:

```bash
curl https://api.example.com/health
curl https://api.example.com/docs
```

Файлы документов лежат в volume `uploads_data`, база — в `db_data`.

### Reverse proxy (nginx)

Один домен может отдавать frontend и проксировать API:

```nginx
server {
    listen 443 ssl;
    server_name app.example.com;
    ssl_certificate /etc/letsencrypt/live/app.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/app.example.com/privkey.pem;

    root /var/www/studyspace;   # собранный frontend/dist
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 120s;
    }

    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

WebSocket требует заголовков `Upgrade`/`Connection` — без них комнаты не синхронизируются.

## 3. Frontend (веб)

```bash
cd frontend
npm ci
npm run build
```

Если frontend и API на одном домене, `VITE_API_URL` можно не задавать: используется относительный `/api/v1`. Если API на отдельном домене:

```bash
VITE_API_URL=https://api.example.com/api/v1 npm run build
```

`dist/` раздаётся nginx. Не храните секреты в frontend-сборке.

## 4. Нативные клиенты

Перед сборкой обязательно задайте абсолютный адрес API:

```bash
cd frontend
VITE_API_URL=https://api.example.com/api/v1 npm run build
```

- Windows: соберите на Windows с Node 22, Rust, Visual Studio Build Tools и WebView2: `npm run desktop:build`. Либо запустите workflow `Windows desktop build`.
- Android: `npx cap sync android`, затем `cd android && ./gradlew assembleDebug` (debug) или `assembleRelease` при наличии keystore.
- CORS backend должен разрешать `capacitor://localhost`, `tauri://localhost`, `http://tauri.localhost` и `https://localhost` (уже добавлены в пример).

### Подпись APK

```bash
keytool -genkeypair -v -keystore studyspace-release.jks \
  -alias studyspace -keyalg RSA -keysize 2048 -validity 10000
base64 -i studyspace-release.jks | pbcopy
```

Добавьте в GitHub Secrets:

- `ANDROID_KEYSTORE_BASE64`
- `ANDROID_KEYSTORE_PASSWORD`
- `ANDROID_KEY_ALIAS`
- `ANDROID_KEY_PASSWORD`

Keystore и пароли не коммитить. Без секретов workflow собирает только debug APK и не публикует его как финальный релиз.

### Windows SmartScreen

Без сертификата подписи Windows покажет предупреждение SmartScreen. Это ожидаемо; подпись требует отдельного сертификата.

## 5. Landing и GitHub Pages

Landing собирается отдельно:

```bash
cd landing
npm ci
VITE_WEB_APP_URL=https://app.example.com \
VITE_WINDOWS_URL=https://github.com/yarch64/studyspace/releases/download/v0.1.0/STUDYSPACE-Setup.exe \
VITE_ANDROID_URL=https://github.com/yarch64/studyspace/releases/download/v0.1.0/STUDYSPACE.apk \
npm run build
```

Если ссылки не заданы, кнопки показывают «Скоро» — фиктивных URL нет.

В GitHub:

1. Settings → Pages → Source: **GitHub Actions**.
2. Добавьте repository variables: `WEB_APP_URL`, `WINDOWS_DOWNLOAD_URL`, `ANDROID_DOWNLOAD_URL`.
3. Запустите workflow `Landing Pages` или сделайте push в `landing/`.

Важно: для публичного сайта из приватного репозитория нужен GitHub Pro/Team. Для публичных скачиваний репозиторий должен быть публичным. Workflow использует base path `/studyspace/`; при custom domain или переименовании репозитория измените `base` в `landing/vite.config.ts`.

## 6. GitHub Actions и релизы

Repository variable:

- `STUDYSPACE_API_URL` = `https://api.example.com/api/v1` — обязательна для Windows и Android сборок.

Workflows:

- `CI` — pytest с PostgreSQL, сборка и линт frontend, сборка landing.
- `Landing Pages` — публикация сайта.
- `Windows desktop build` — NSIS-установщик.
- `Android APK` — debug APK всегда, signed release APK при наличии keystore.

Релиз:

```bash
git tag v0.1.0
git push origin v0.1.0
```

Workflows соберут артефакты и прикрепят их к релизу (Windows EXE и signed APK — при наличии нужных переменных и секретов).

## 7. Резервное копирование

```bash
docker compose exec db pg_dump -U studyspace studyspace > backup-$(date +%F).sql
docker run --rm -v studyspace_uploads_data:/data -v "$PWD":/backup alpine \
  tar czf /backup/uploads-$(date +%F).tar.gz -C /data .
```

Храните бэкапы вне сервера. Проверяйте восстановление на тестовой базе.

## 8. Чек-лист перед публикацией

- [ ] `SECRET_KEY` и пароль БД заменены, `.env` не в репозитории.
- [ ] HTTPS работает, CORS ограничен нужными доменами.
- [ ] `alembic upgrade head` выполнен.
- [ ] Документы и загрузки на persistent volume.
- [ ] `STUDYSPACE_API_URL` задан, клиенты собраны с абсолютным API URL.
- [ ] Pages включён, landing опубликован, ссылки на релизы заполнены.
- [ ] Windows EXE и signed APK собраны и проверены на устройствах.
- [ ] Настроены бэкапы PostgreSQL и uploads.
