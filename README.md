<!-- © 2026 aiaiaiai · aiaiaiai.org -->
<!-- SPDX-License-Identifier: MPL-2.0 -->
# poetry.lol

Node.js 24, SQLite, server-delivered HTML and local fonts. Run npm ci, npm test, npm start.
The server listens on PORT (default 3000). Run node offline.mjs after building for the publisher preview.
Only serve the Node app behind HTTPS. Never expose the checkout, private volume or database.

## Каталог і права

Редакційні дані в catalog.mjs. Публічний пролог із 0x0sky/1703-poem, source/uk-UA/00-prologue.md.
Ім’я автора в каталозі — eksandr. Код під MPL-2.0. Літературний твір зберігає власне авторство.
Зображення зимового потяга створено за допомогою ImageGen.
Рукопис, редакційні уривки й персональні дані не додавати до репозиторію або dist.

## Маршрути

poetry.lol/eksandr/poems/1703 — відкритий пролог. Сторінки від ?page=2 вимагають права читання.
Caddy маршрутизує poetry.lol і *.poetry.lol до одного застосунку зі збереженим Host. Канонічний хост — ks.poetry.lol. Видавництва й псевдоніми визначаються лише в catalog.mjs; застосунок перенаправляє kyiv_syntax.poetry.lol, kyiv-syntax.poetry.lol і kyiv-synantax.poetry.lol на ks.poetry.lol (308, зі збереженням шляху та query). Застосунок також перенаправляє www.poetry.lol на poetry.lol (308). Невідомі піддомени повертають 404.
Налаштуйте wildcard TLS і перевірте підтримку підкреслення на проксі та в клієнтах.
До перевірки залиште PRESS_LIVE=0: /publishers/kyiv-syntax працює й залишається canonical у sitemap головного домену. Після перевірки DNS і wildcard HTTPS окремо застосуйте PRESS_LIVE=1 через контракт розгортання. Це вмикає 308 на https://ks.poetry.lol, canonical і sitemap самого видавництва та прибирає застарілий маршрут із sitemap головного домену. Сесії та оплата лише на poetry.lol.

## Акаунти

Один процес із постійним DB_FILE поза каталогом сайту. Спроби входу живуть у пам’яті десять хвилин.
Зареєструйте окремий публічний OIDC-клієнт 4x-ais із redirect_uri https://poetry.lol/auth/callback
і задайте AIS_CLIENT_ID. Перед запуском перевірте реєстрацію, вхід і повторний вхід із тим самим sub.
Без реєстрації клієнта кнопка входу вимкнена. Лімітуйте запити до auth на проксі, виключіть query з логів.

## Публікація і продаж

1. Після редакційної публікації встановіть published у true та перебудуйте застосунок.
2. MANUSCRIPT_FILE — шлях до приватного JSON-масиву непорожніх рядків із продовженням поеми, по одному на сторінку. Не включайте пролог. Монтуйте окремо лише для читання.
3. PRICE_KOPIYKAS — ціна в копійках. До вибору провайдера server.mjs передає payment=null.
4. Адаптер має реалізувати origin, checkout({id,amount,currency,returnUrl}) та status(id).
Checkout має повторно використовувати замовлення за id. Status звертається до провайдера із сервера, перевіряє отримувача, ідентифікатор, валюту й фактичну суму та повертає {id,amount,currency,state}. Підтримані стани pending, paid, refunded. Надати доступ тільки після остаточного списання. Повернення з оплати саме по собі доступу не дає.
5. Перед підключенням живих платежів потрібні інтеграційні тести обраного провайдера, перевірка повторів, відмов, повернень, зміни ціни й повторної покупки. Поточна версія блокує повторну покупку поверненого замовлення.

## Container release

Build with `docker build -t poetry-lol:local .` and verify using
`bash scripts/smoke-image.sh poetry-lol:local`.
The non-root runtime listens on port 1927, provides /healthz and stores SQLite in /data.
The production image copies only the public prologue and generated public assets.
The manual Publish reader image workflow builds, tests and smokes the exact master revision with read-only permissions. A separate privileged job downloads the immutable same-run image artifact, verifies its checksum and image ID, pushes the SHA tag and attests the digest. It never runs the image or installs dependencies.
It never dispatches an infrastructure deploy.

Deployment placement and public routing belong to aiaiaiai-org/infra. The initial HTTPS
publisher host is ks.poetry.lol; the three legacy aliases redirect permanently.
The wildcard certificate and client compatibility must be verified. Before DNS cutover, leave
PRESS_LIVE unset locally. See the infra candidate for DNS, deployment and rollback.
