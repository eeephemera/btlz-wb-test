# Краткая инструкция по настройке Google Service Account

## Шаг 1: Создание проекта (если проекта еще нет)

1. Перейдите в [Google Cloud Console](https://console.cloud.google.com/)
2. Нажмите на выпадающий список проектов в верхней панели
3. Нажмите **New Project** (Новый проект)
4. Введите название проекта (например, `btlz-wb-test-main`)
5. Нажмите **Create** (Создать)
6. Дождитесь создания проекта и выберите его

## Шаг 2: Создание Service Account (если аккаунта еще нет)

1. В Google Cloud Console перейдите в **IAM & Admin** > **Service Accounts** (Учётные записи служб)
2. Нажмите **Create Service Account** (Создать учётную запись службы)
3. Введите имя сервисного аккаунта (например, `zakir`)
4. Нажмите **Create and Continue**
5. Пропустите шаг "Grant this service account access to project" (можно оставить пустым)
6. Нажмите **Done**

**Как найти email сервисного аккаунта:**
- Email указан в поле **Идентификатор** (или **Электронная почта**) в разделе **Сведения аккаунта**
- Или в формате: `имя-аккаунта@проект-id.iam.gserviceaccount.com`
- Например: `zakir-52@btlz-wb-test-main.iam.gserviceaccount.com`

## Шаг 3: Включение Google Sheets API

1. В Google Cloud Console перейдите в **APIs & Services** > **Library**
2. Найдите **Google Sheets API**
3. Нажмите **Enable** (Включить)

## Шаг 4: Создание ключа

1. Перейдите в **IAM & Admin** > **Service Accounts** (Учётные записи служб)
2. Найдите ваш сервисный аккаунт в списке
3. Нажмите на email аккаунта (или на имя аккаунта)
4. Перейдите на вкладку **Keys** (Ключи)
5. Нажмите **Add Key** (Добавить ключ) > **Create new key** (Создать новый ключ)
6. Выберите формат **JSON**
7. Нажмите **Create** (Создать)
8. JSON файл будет автоматически загружен на ваш компьютер

## Шаг 5: Извлечение данных

Откройте скачанный JSON файл. Он выглядит примерно так:

```json
{
  "type": "service_account",
  "project_id": "btlz-wb-test-main",
  "private_key_id": "...",
  "private_key": "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC...\n-----END PRIVATE KEY-----\n",
  "client_email": "zakir-52@btlz-wb-test-main.iam.gserviceaccount.com",
  ...
}
```

Скопируйте:
- `client_email` → в переменную `GOOGLE_SERVICE_ACCOUNT_EMAIL`
- `private_key` → в переменную `GOOGLE_PRIVATE_KEY` (весь ключ, включая BEGIN и END)

## Шаг 6: Настройка .env

Создайте файл `.env` на основе `example.env` и добавьте:

```env
GOOGLE_SERVICE_ACCOUNT_EMAIL=zakir-52@btlz-wb-test-main.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQC...\n-----END PRIVATE KEY-----\n"
```

⚠️ **Важно**: 
- `GOOGLE_PRIVATE_KEY` должен быть в кавычках
- `\n` должны остаться как `\n` (не заменяйте на реальные переносы строк)

## Шаг 7: Предоставление доступа к таблицам

1. Откройте вашу Google Таблицу
2. Нажмите кнопку **Поделиться** (Share)
3. Введите email: `zakir-52@btlz-wb-test-main.iam.gserviceaccount.com`
4. Дайте права **Редактор** (Editor)
5. Нажмите **Отправить**

⚠️ Повторите для каждой таблицы, которую хотите синхронизировать.

## Шаг 8: Получение ID таблицы

ID таблицы находится в URL:
```
https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit
```

Например, если URL:
```
https://docs.google.com/spreadsheets/d/1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms/edit
```

То ID: `1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms`

## Шаг 9: Добавление ID в БД

Отредактируйте файл `src/postgres/seeds/spreadsheets.js`:

```javascript
export async function seed(knex) {
    await knex("spreadsheets")
        .insert([
            { spreadsheet_id: "ваш_id_таблицы_1" },
            { spreadsheet_id: "ваш_id_таблицы_2" }
        ])
        .onConflict(["spreadsheet_id"])
        .ignore();
}
```

## Готово!

Теперь можно запускать приложение:
```bash
docker compose up --build
```

