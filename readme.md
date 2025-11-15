# Сервис синхронизации тарифов Wildberries

Сервис для автоматического получения тарифов из API Wildberries и синхронизации их в Google Таблицы.

## Описание

Приложение выполняет две основные задачи:

1. **Регулярное получение тарифов из WB API** - каждый час получает данные о тарифах для коробов с endpoint `https://common-api.wildberries.ru/api/v1/tariffs/box` и сохраняет их в PostgreSQL
2. **Синхронизация в Google Таблицы** - каждые 5 минут обновляет данные в указанных Google Таблицах на листе `stocks_coefs`

Данные накапливаются в БД для каждого дня. Информация, получаемая ежечасно в течение одного дня, обновляет уже имеющиеся данные на этот день. Данные в Google Таблицах отсортированы по возрастанию коэффициента.

## Требования

- Docker и Docker Compose
- Токен WB API (получается на hh.ru после подтверждения готовности)
- Google Service Account с доступом к Google Sheets API

## Быстрый старт

1. **Клонируйте репозиторий** (если еще не клонирован)

2. **Создайте файл `.env`** на основе `example.env`:
   ```bash
   cp example.env .env
   ```

3. **Настройте переменные окружения в `.env`**:
   ```env
   POSTGRES_PORT=5432
   POSTGRES_DB=postgres
   POSTGRES_USER=postgres
   POSTGRES_PASSWORD=postgres
   APP_PORT=5000
   
   # Токен WB API (получить на hh.ru)
   WB_TOKEN=your_wb_token_here
   
   # Google Service Account credentials
   GOOGLE_SERVICE_ACCOUNT_EMAIL=your-service-account@project.iam.gserviceaccount.com
   GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
   ```

4. **Настройте Google Service Account**:
   
   **Шаг 1: Создайте проект в Google Cloud Console (если проекта еще нет)**
   - Перейдите в [Google Cloud Console](https://console.cloud.google.com/)
   - Нажмите на выпадающий список проектов в верхней панели
   - Нажмите "New Project" (Новый проект)
   - Введите название проекта (например, `btlz-wb-test-main`)
   - Нажмите "Create" (Создать)
   - Дождитесь создания проекта и выберите его
   
   **Шаг 2: Создайте Service Account (если аккаунта еще нет)**
   - Перейдите в "IAM & Admin" > "Service Accounts" (Учётные записи служб)
   - Нажмите "Create Service Account" (Создать учётную запись службы)
   - Введите имя сервисного аккаунта (например, `zakir`)
   - Нажмите "Create and Continue"
   - Пропустите шаг "Grant this service account access to project" (можно оставить пустым)
   - Нажмите "Done"
   - Email сервисного аккаунта будет в формате: `имя-аккаунта@проект-id.iam.gserviceaccount.com`
   - Например: `zakir-52@btlz-wb-test-main.iam.gserviceaccount.com`
   
   **Шаг 3: Включите Google Sheets API**
   - В Google Cloud Console перейдите в "APIs & Services" > "Library"
   - Найдите "Google Sheets API"
   - Нажмите "Enable" (Включить)
   
   **Шаг 4: Создайте ключ для Service Account**
   - Перейдите в "IAM & Admin" > "Service Accounts" (Учётные записи служб)
   - Найдите ваш сервисный аккаунт в списке
   - Нажмите на email аккаунта (или на имя аккаунта)
   - Перейдите на вкладку "Keys" (Ключи)
   - Нажмите "Add Key" (Добавить ключ) > "Create new key" (Создать новый ключ)
   - Выберите формат "JSON"
   - Нажмите "Create" (Создать)
   - JSON файл будет автоматически загружен на ваш компьютер
   
   **Как найти email сервисного аккаунта:**
   - Email указан в поле "Идентификатор" (или "Электронная почта") в разделе "Сведения аккаунта"
   - Или в формате: `имя-аккаунта@проект-id.iam.gserviceaccount.com`
   - Также можно найти в JSON файле как поле `client_email`
   
   **Шаг 5: Извлеките данные из JSON файла**
   
   JSON файл имеет следующую структуру:
   ```json
   {
     "type": "service_account",
     "project_id": "btlz-wb-test-main",
     "private_key_id": "...",
     "private_key": "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC...\n-----END PRIVATE KEY-----\n",
     "client_email": "zakir-52@btlz-wb-test-main.iam.gserviceaccount.com",
     "client_id": "...",
     "auth_uri": "https://accounts.google.com/o/oauth2/auth",
     "token_uri": "https://oauth2.googleapis.com/token",
     ...
   }
   ```
   
   - Найдите поле `client_email` - это значение для `GOOGLE_SERVICE_ACCOUNT_EMAIL`
   - Найдите поле `private_key` - это значение для `GOOGLE_PRIVATE_KEY`
   - ⚠️ **Важно**: Скопируйте `private_key` полностью, включая `-----BEGIN PRIVATE KEY-----` и `-----END PRIVATE KEY-----`
   - В JSON файле `\n` уже экранированы, но при копировании в .env они должны остаться как `\n`
   
   **Шаг 6: Настройте .env файл**
   ```env
   GOOGLE_SERVICE_ACCOUNT_EMAIL=zakir-52@btlz-wb-test-main.iam.gserviceaccount.com
   GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC...\n-----END PRIVATE KEY-----\n"
   ```
   ⚠️ **Важно**: `GOOGLE_PRIVATE_KEY` должен быть в кавычках и содержать `\n` для переносов строк
   
   **Шаг 7: Предоставьте доступ к Google Таблицам**
   - Создайте или откройте Google Таблицу, которую хотите синхронизировать
   - Нажмите кнопку "Поделиться" (Share)
   - Введите email вашего сервисного аккаунта (например, `zakir-52@btlz-wb-test-main.iam.gserviceaccount.com`)
   - Дайте права "Редактор" (Editor)
   - Нажмите "Отправить"
   - ⚠️ **Важно**: Сделайте это для каждой таблицы, которую хотите синхронизировать

5. **Получите ID Google Таблиц**:
   
   - Откройте вашу Google Таблицу
   - ID таблицы находится в URL: `https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit`
   - Например, если URL: `https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit`
   - То ID таблицы: `1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms`

6. **Добавьте ID Google Таблиц в базу данных**:
   
   **Вариант 1: Через seed файл (рекомендуется)**
   
   Отредактируйте файл `src/postgres/seeds/spreadsheets.js` перед запуском:
   ```javascript
   export async function seed(knex) {
       await knex("spreadsheets")
           .insert([
               { spreadsheet_id: "1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms" },
               { spreadsheet_id: "другой_id_таблицы" }
           ])
           .onConflict(["spreadsheet_id"])
           .ignore();
   }
   ```
   
   **Вариант 2: Через SQL (после запуска)**
   
   После первого запуска приложения подключитесь к БД:
   ```bash
   docker compose exec postgres psql -U postgres -d postgres
   ```
   
   И выполните:
   ```sql
   INSERT INTO spreadsheets (spreadsheet_id) VALUES ('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms');
   INSERT INTO spreadsheets (spreadsheet_id) VALUES ('другой_id_таблицы');
   ```

7. **Запустите приложение**:
   ```bash
   docker compose up --build
   ```

   Приложение автоматически:
   - Создаст и запустит контейнер PostgreSQL
   - Выполнит миграции базы данных
   - Запустит сервисы синхронизации

## Структура проекта

```
.
├── compose.yaml              # Docker Compose конфигурация
├── Dockerfile               # Docker образ приложения
├── example.env              # Пример файла с переменными окружения
├── package.json             # Зависимости проекта
├── tsconfig.json            # TypeScript конфигурация
├── readme.md                # Этот файл
└── src/
    ├── app.ts               # Точка входа приложения
    ├── config/
    │   ├── env/
    │   │   └── env.ts       # Конфигурация переменных окружения
    │   └── knex/
    │       └── knexfile.ts  # Конфигурация Knex
    ├── postgres/
    │   ├── knex.ts          # Knex экземпляр и утилиты
    │   ├── migrations/      # Миграции базы данных
    │   │   ├── 20250227184908_spreadsheets.js
    │   │   └── 20250228000000_create_tariffs.js
    │   └── seeds/           # Сиды базы данных
    │       └── spreadsheets.js
    └── services/
        ├── wb-api.ts        # Сервис для работы с WB API
        └── google-sheets.ts # Сервис для синхронизации Google Sheets
```

## База данных

### Таблицы

#### `spreadsheets`
Хранит ID Google Таблиц для синхронизации.

- `spreadsheet_id` (string, primary key) - ID Google Таблицы

#### `tariffs`
Хранит данные о тарифах, полученные из WB API.

- `id` (integer, primary key) - Уникальный идентификатор
- `date` (date) - Дата тарифа
- `coefficient` (decimal) - Коэффициент тарифа
- `region` (string, nullable) - Регион
- `box_type` (string, nullable) - Тип короба
- `raw_data` (jsonb) - Полные данные из API
- `created_at` (timestamp) - Время создания записи
- `updated_at` (timestamp) - Время обновления записи

### Миграции

Миграции выполняются автоматически при запуске приложения. Для ручного выполнения:

```bash
# В режиме разработки
npm run knex:dev migrate latest

# В продакшене (после сборки)
npm run knex migrate latest
```

## Работа приложения

### Расписание задач

- **Получение тарифов из WB API**: Каждый час (начиная с момента запуска)
- **Синхронизация Google Sheets**: Каждые 5 минут (начиная через 30 секунд после запуска)

### Логирование

Приложение использует `log4js` для логирования. Все события записываются в консоль с уровнями:
- `info` - информационные сообщения
- `warn` - предупреждения
- `error` - ошибки

### Google Таблицы

Приложение обновляет лист `stocks_coefs` в каждой указанной Google Таблице. Если лист не существует, он будет создан автоматически.

Структура данных в таблице:
- **Заголовки**: Date | Coefficient | Region | Box Type
- **Данные**: Отсортированы по возрастанию коэффициента

## Проверка работы

### Проверка логов

```bash
docker compose logs -f app
```

Вы должны увидеть сообщения:
- `Database initialization completed`
- `Tariff scheduler started (runs every hour)`
- `Google Sheets sync scheduler started (runs every 5 minutes)`
- Периодические сообщения о получении тарифов и синхронизации

### Проверка базы данных

Подключитесь к PostgreSQL:

```bash
docker compose exec postgres psql -U postgres -d postgres
```

Проверьте данные:

```sql
-- Проверить количество записей тарифов
SELECT COUNT(*) FROM tariffs;

-- Проверить последние тарифы
SELECT * FROM tariffs ORDER BY created_at DESC LIMIT 10;

-- Проверить зарегистрированные таблицы
SELECT * FROM spreadsheets;
```

### Проверка Google Таблиц

Откройте ваши Google Таблицы и проверьте:
- Наличие листа `stocks_coefs`
- Наличие данных с заголовками
- Сортировку по возрастанию коэффициента

## Разработка

### Локальная разработка

1. Установите зависимости:
   ```bash
   npm install
   ```

2. Запустите PostgreSQL:
   ```bash
   docker compose up -d postgres
   ```

3. Выполните миграции:
   ```bash
   npm run knex:dev migrate latest
   npm run knex:dev seed run
   ```

4. Запустите приложение в режиме разработки:
   ```bash
   npm run dev
   ```

### Сборка

```bash
npm run build
```

### Проверка типов

```bash
npm run tsc:check
```

## Переменные окружения

| Переменная | Описание | Обязательная |
|-----------|----------|--------------|
| `POSTGRES_HOST` | Хост PostgreSQL | Нет (по умолчанию: localhost/postgres) |
| `POSTGRES_PORT` | Порт PostgreSQL | Да |
| `POSTGRES_DB` | Имя базы данных | Да |
| `POSTGRES_USER` | Пользователь БД | Да |
| `POSTGRES_PASSWORD` | Пароль БД | Да |
| `APP_PORT` | Порт приложения | Нет |
| `NODE_ENV` | Окружение (development/production) | Нет |
| `WB_TOKEN` | Токен для WB API | Да |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Email сервисного аккаунта Google | Да |
| `GOOGLE_PRIVATE_KEY` | Приватный ключ сервисного аккаунта | Да |

## Устранение неполадок

### Ошибка подключения к БД

- Убедитесь, что контейнер PostgreSQL запущен: `docker compose ps`
- Проверьте переменные окружения в `.env`
- Проверьте логи: `docker compose logs postgres`

### Ошибка получения данных из WB API

- Проверьте, что `WB_TOKEN` установлен и валиден
- Проверьте доступность API: `curl -H "Authorization: Bearer YOUR_TOKEN" https://common-api.wildberries.ru/api/v1/tariffs/box`
- Проверьте логи: `docker compose logs app`

### Ошибка синхронизации Google Sheets

- **"Google Sheets API is not enabled"**: Включите Google Sheets API в Google Cloud Console
- **"The caller does not have permission"**: 
  - Убедитесь, что вы поделились таблицей с email сервисного аккаунта
  - Проверьте, что сервисный аккаунт имеет права "Редактор" (Editor)
- **"Invalid credentials"**: 
  - Проверьте формат `GOOGLE_PRIVATE_KEY` (должен быть в кавычках и содержать `\n`)
  - Убедитесь, что скопировали весь ключ, включая `-----BEGIN PRIVATE KEY-----` и `-----END PRIVATE KEY-----`
  - Проверьте, что `GOOGLE_SERVICE_ACCOUNT_EMAIL` соответствует email из JSON файла
- **"Spreadsheet not found"**: Проверьте правильность ID таблицы в БД
- Проверьте логи: `docker compose logs app | grep -i "google\|sheet"`

### Таблицы не обновляются

- Проверьте, что ID таблиц добавлены в БД: `SELECT * FROM spreadsheets;`
- Убедитесь, что есть данные в таблице `tariffs` за сегодня
- Проверьте логи на наличие ошибок

## Остановка приложения

```bash
docker compose down
```

Для полной очистки (включая данные БД):

```bash
docker compose down --volumes
```

## Лицензия

ISC
