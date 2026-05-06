# CRM Forge Remote backend

Серверная часть CRM-плагина для Atlassian Jira Cloud, реализованная как **Forge Remote backend**. Сопровождает ВКР по направлению 09.03.04 «Программная инженерия» (Университет ИТМО, 2026).

Архитектурные особенности:

- **Schema-per-Tenant** изоляция данных — каждому Jira-инстансу выделяется отдельная схема PostgreSQL.
- **Dynamic DDL** — пользователь определяет собственные типы сущностей (директории) и поля во время работы; они транслируются в реальные `CREATE TABLE` / `ALTER TABLE` PostgreSQL.
- **Трёхслойная архитектура** Controller → Service → Data Access Layer, расширяемая через единый интерфейс модулей.
- **Безопасность** — централизованный whitelist-санитайзер идентификаторов, bind-параметры PostgreSQL для значений, валидация Forge Invocation Token на каждом запросе.

## Технологический стек

Node.js 20 LTS, TypeScript 5 (strict mode), Express 4, PostgreSQL 15+, Zod, pg, pino, Jest 29, k6.

## Быстрый старт

```bash
# Поднять PostgreSQL
docker-compose up -d

# Установить зависимости
npm install

# Сконфигурировать окружение
cp .env.example .env
# отредактировать .env — задать DB_USER, DB_PASSWORD и при необходимости JIRA_ACCESS_TOKEN

# Применить миграции глобальной схемы
npm run migrate

# Запустить сервер в режиме разработки
npm run dev
```

Сервер слушает порт `PORT` из `.env` (по умолчанию 3000). Health-check: `GET /api/v1/health/`.

## Структура репозитория

```
.
├── src/
│   ├── app.ts                    инициализация Express и регистрация модулей
│   ├── config/                   конфигурация из переменных окружения
│   ├── middleware/               FIT-аутентификация, валидация, логирование
│   ├── modules/                  бизнес-модули
│   │   ├── catalog/              управление структурой данных
│   │   ├── crm/                  CRUD над записями, комментарии, связи, миграция
│   │   ├── tenant/               инициализация схем тенантов
│   │   ├── resolve/              резолвинг ссылок на сущности
│   │   ├── health/               проверка доступности
│   │   └── debug/                отладочные эндпоинты
│   ├── platform/                 слой доступа к данным (DAL)
│   │   ├── tenant/               TenantManager, sql-sanitizer, пул соединений
│   │   ├── catalog/              SchemaBuilder, QueryBuilder, RegistryManager
│   │   ├── relations/            RelationManager
│   │   └── jira/                 клиент Jira REST API
│   └── utils/                    Result pattern, error codes, helpers
│
├── tests/
│   ├── unit/                     модульные тесты компонентов без СУБД
│   ├── integration/              интеграционные тесты с реальным PostgreSQL
│   └── benchmark/                сценарии k6 для сравнительного нагрузочного тестирования
│
├── migrations/                   SQL-миграции глобальной схемы public
├── scripts/                      вспомогательные скрипты (запуск миграций и т. п.)
├── debug-dashboard/              React-дашборд для ручного тестирования API
└── docker-compose.yml            PostgreSQL 15 для локальной разработки
```

## Тестирование

```bash
# Модульные тесты (без внешних зависимостей)
npm test

# Интеграционные тесты (запускают Docker-контейнер с PostgreSQL)
npm run test:integration
```

Интеграционные тесты подтверждают корректность изоляции тенантов на реальной СУБД: каждый сценарий создаёт минимум две тестовые схемы и проверяет, что данные одного тенанта недоступны из контекста другого.

## Сравнительное нагрузочное тестирование

Сценарии k6 расположены в `tests/benchmark/`. Бенчмарк сопоставляет новую систему с двумя предшествующими Connect-реализациями (cloud-catalog на MongoDB и cloud-crm на PostgreSQL+Sequelize) на семи типовых пользовательских операциях. Запуск:

```bash
cd tests/benchmark
./run-all.sh
```

Результаты сохраняются в JSON-файлах вместе с подробными процентильными метриками латентности и пропускной способности.

## API

Полный перечень из 32 эндпоинтов сгруппирован по подсистемам: `catalog`, `crm/records`, `crm/comments`, `crm/links`, `crm/jira-links`, `crm/migration`, `tenant`, `platform/resolve`, `health`. Базовый префикс — `/api/v1/`. Эндпоинты группы `tenant` дополнительно требуют валидного Forge Invocation Token и автоматически переключают `search_path` на схему текущего тенанта.

Подробное описание программного интерфейса приведено в Приложении Б соответствующей ВКР.
