# Веб-интерфейс Antigravity: `web/`

> Одностраничное приложение (SPA на базе React), выполняемое в изолированном Android WebView и взаимодействующее с локальным Go/C++ ядром (`language_server`) через loopback HTTPS и нативный Java-мост (`AndroidBridge`).

---

## 1. Архитектурный обзор (Architecture Overview)

Веб-слой Antigravity представляет собой специализированный UI-фронтенд, упакованный в ассеты приложения и оптимизированный для работы на сенсорных экранах Android (ARM64). Вместо загрузки через классическую схему `file:///android_asset/` (блокирующую современные возможности браузера и работу ConnectRPC), интерфейс монтируется в `WebView` через `loadDataWithBaseURL` на доверенный origin loopback-сервера `https://127.0.0.1:<port>/`.

### Архитектурная диаграмма взаимодействий

```mermaid
sequenceDiagram
    autonumber
    participant Host as Android (Activity/AppLoader)
    participant Injector as AppHtmlInjector
    participant WV as WebView (Chromium)
    participant AssetServer as LocalAssetServer
    participant Core as Core Engine (language_server)
    participant Bridge as AndroidBridge (Java)

    Host->>Injector: inject(index.html, bridge, theme)
    Note over Injector: Внедряет CSP, __APP_CONFIG__, __AG_ENDPOINTS__,<br/>__AG_CSRF__, __AG_NATIVE_BRIDGE_TOKEN__ и startup_ready.js
    Injector-->>Host: Patched HTML
    Host->>WV: loadDataWithBaseURL("https://127.0.0.1:port/", HTML, ...)

    critical Загрузка ассетов и скриптов
        WV->>AssetServer: GET /generated/patches/web_optimizations.js
        AssetServer-->>WV: 200 OK (локальный файл из files/web/)
        WV->>AssetServer: GET /generated/main.js
        AssetServer-->>WV: 200 OK (локальный 9.5MB бандл)
    end

    Note over WV: Выполнение скриптов boot, patches и main.js
    
    opt Вызовы RPC / Ядро
        WV->>Core: POST /exa.language_server_pb.LanguageServerService/...
        Note over WV,Core: Fetch-rewrite перенаправляет вызовы на CoreBase<br/>с заголовком x-codeium-csrf-token
        Core-->>WV: ConnectRPC / SSE Stream Response
    end

    opt Готовность UI и синхронизация темы
        WV->>Bridge: onUiReady(token)
        Bridge->>Host: dismissSplash() (Скрытие сплэш-скрина)
        WV->>Bridge: setThemeByUser(theme)
        Bridge->>Host: Обновление цвета статус-бара и шторки
    end
```

---

## 2. Структура файлов и каталогов

```
web/
├── build.sh                      # Баш-оркестратор сборщика фрагментов и патчера
├── src.manifest                  # Декларативный манифест сборки web/generated/**
├── patch_main.py                 # Патчер upstream main.js (Desktop Mode + монохромное Eza)
├── index.html                    # Корневой HTML-шаблон хоста приложения
├── main.js                       # Исходный (upstream) обфусцированный бандл React UI (~9.9 МБ)
├── jetbox.css                    # Стили специфичных контролов и терминала
├── compiled_tailwind.css         # Базовый скомпилированный бандл Tailwind CSS
├── prism_bundle.js               # Бандл подсветки синтаксиса PrismJS (defer)
├── diff_worker.js                # Web Worker для фонового вычисления строковых диффов
├── audio_processor.js            # AudioWorkletProcessor для потокового аудио 16 kHz
├── antigravity-icon.png          # Иконка приложения
├── google_signin.svg             # Векторный ассет кнопки входа
├── symbols-icons/                # Локальный кэш иконок Material Symbols
├── workers/                      # Модули интеграции с PDF.js
│   ├── pdf.min.mjs               # Библиотека PDF.js core
│   ├── pdf.worker.mjs            # Воркер парсинга PDF
│   └── pdfjs_loader.mjs          # Мост между Closure compiler и ESM PDF.js
├── generated/                    # Каталог артефактов сборки (генерируется build.sh)
│   ├── main.js                   # Пропатченный рабочий бандл приложения
│   ├── bridge.core.js            # Ядро моста, полифиллы и рерайтер fetch
│   ├── boot/                     # Скрипты ранней инициализации (<head>)
│   │   ├── custom-elements-guard.js
│   │   └── theme-bootstrap.js
│   └── patches/                  # Мобильные патчи и адаптеры
│       ├── web_optimizations.js
│       ├── touch_model_menu.js
│       ├── theme_sync.js
│   │   ├── startup_ready.js
│   │   ├── obsidian_prism_android.js
│   │   ├── account_mcp_manager.js
│   │   └── custom_theme_android.js
│   ├── obsidian-prism/           # Прекомпилированные каналы Obsidian Prism v1.0.9 (`ch1`..`ch26` + `manifest.json`)
│   └── custom-theme/             # Скомпилированный движок Custom Theme Mod (`core.js` + ленивые `studio/boot/reveal.js`)
├── src/                          # Модульные исходники фрагментов бандлов
│   ├── boot/                     # Фрагменты раннего старта
│   ├── core/                     # Фрагменты ядра моста (namespace, csrf, fetch, ...)
│   ├── obsidian_prism/dist/      # Собранные каналы Obsidian Prism (из tools/build_obsidian_prism.mjs)
│   ├── custom_theme/dist/        # Собранный Custom Theme Mod (из tools/build_custom_theme.mjs)
│   └── patches/                  # Фрагменты функциональных патчей (`obsidian_prism/`, `account_mcp_manager/`, `custom_theme/`, ...)
└── tests/
    ├── selftest.sh               # Тест сборки и проверки целостности исходников
    ├── test_stream_recovery.js   # Тест восстановления SSE/ConnectRPC стримов
    ├── account_mcp_manager.test.mjs # Интеграционные тесты multi-account и Custom MCP менеджера
    ├── custom_theme_android.test.mjs # Тесты Custom Theme Mod (дефолт OFF, ON/OFF, chunked upload)
    └── obsidian_prism_android.test.mjs # Интеграционные тесты адаптера Obsidian Prism
```

---

## 3. Конвейер сборки бандлов (Bundling Pipeline)

Сборка веб-слоя выполняется утилитой [`build.sh`](build.sh) на основе манифеста [`src.manifest`](src.manifest). Пайплайн спроектирован так, чтобы гарантировать **неизменность апстримного файла `main.js`**: все изменения вносятся исключительно в копию в `web/generated/main.js`.

### Синтаксис `src.manifest`
- `bundle iife <path>` — объявляет бандл с оборачиванием в изолированную IIFE `(function(){ ... })();`. Если исходные фрагменты бандла уже имеют собственное замыкание верхнего уровня, `build.sh` автоматически пропускает повторную обертку, предотвращая появление вложенных `(function(){(function(){...})()})();`.
- `bundle <path>` — объявляет бандл с прямой конкатенацией без замыкания.
- `src/<path>` — добавляет фрагмент кода в текущий открытый бандл.
- Строки `#` и `;` считаются комментариями.

### Генерируемые бандлы

| Бандл (`web/generated/...`) | Режим | Размер | Назначение |
|---|---|---|---|
| **`boot/custom-elements-guard.js`** | IIFE | ~514 B | Предотвращает краш при повторной регистрации Custom Elements в overlay-бандлах. |
| **`boot/theme-bootstrap.js`** | IIFE | ~1.3 KB | Мгновенно применяет `light`/`dark` до первого рендера, предотвращая мигание экрана. |
| **`bridge.core.js`** | IIFE | ~12 KB | Полифилл `window.process`, конфигурация, CSRF, discovery эндпоинтов и перехватчик `fetch`. |
| **`patches/web_optimizations.js`** | IIFE | ~2.2 KB | Ликвидация 300мс задержки тапа, фиксация высоты `--agy-vvh` при открытии IME, GPU-композитинг. |
| **`patches/touch_model_menu.js`** | IIFE | ~6.7 KB | Адаптация hover-меню выбора моделей Base UI под сенсорный ввод. |
| **`patches/theme_sync.js`** | IIFE | ~4.7 KB | MutationObserver за классами `<html>`/`<body>` и передача смены темы в нативный Android. |
| **`patches/startup_ready.js`** | IIFE | ~4.7 KB | Детектор первого полезного рендера DOM и перехватчик JS-ошибок для `AndroidBridge`. |
| **`patches/obsidian_prism_android.js`** | IIFE | ~55 KB | Мобильный адаптер Obsidian Prism v1.0.9 для Android WebView (Core 2.38.0, профиль `performanceMode: performance`, `60 FPS`, `motionLevel: subtle`, статичный CSS glow без WebGL, Context Vial по умолчанию включен с оптимизированным троттлингом rAF/опроса, отложенная idle-загрузка Dock, `homeLayout: classic`, стилизация Dock / bottom-sheet, touch-защита подменю Orchestrator / View Usage, локальные RPC-шимы). |
| **`patches/account_mcp_manager.js`** | IIFE | ~65 KB | Быстрое переключение нескольких Google-аккаунтов (`AccountVault`) с нативным стилем контролов (`tU`/`VI`/`.agy-button`, `--card`/`--secondary`/`--primary`), прозрачной кнопкой в хедере, компактным меню действий `⋮` (`Switch`, `Label`, двухшаговое `Remove`) и строкой `Multi-Account Sign-In` (`Manage`) в Settings → Account, а также менеджер Custom MCP (Local `stdio`, Remote `serverUrl` + `headers`, Raw `mcp_config.json`) с меню `⋮` (`Enable`/`Disable`, `Edit`, `Delete`) и автообновлением через `RefreshMcpServers`. |
| **`patches/custom_theme_android.js`** | IIFE | ~6 KB | Порт `antigravity-custom-theme-mod` для Android WebView: по умолчанию выключен (`OFF`), загружает `./generated/custom-theme/core.js`, маршрутизирует бандл-ассеты и пользовательские медиафайлы через chunked `AndroidBridge` и адаптивный мобильный Studio. |
| **`main.js`** | Raw + Patch | ~13.8 MB | Рабочий бандл React UI (Core 2.38.0), пропатченный скриптом `patch_main.py`. |

### Проверка валидности (Verification)
После сборки `build.sh` запускает статический синтаксический анализатор V8 (`node --check`) для каждого сгенерированного файла. Если Node.js не установлен в окружении, проверка пропускается с информационным предупреждением.

---

## 4. Патчинг основного бандла (`patch_main.py`)

Скрипт [`patch_main.py`](patch_main.py) выполняет динамическую модификацию скомпилированного и обфусцированного бандла `main.js`:

1. **Идемпотентность**: Перед патчингом проверяется наличие маркеров `"Desktop Mode"` / `"ag_desktop_mode"`, `"Ultra Desktop Mode"` / `"ag_ultra_desktop_mode"`, `"Ultra Desktop: Fixed Zoom"` / `"ag_ultra_desktop_fixed_zoom"`, `"Ultra Desktop: Landscape Width"` / `"ag_ultra_desktop_landscape_width"`, `"Fullscreen Mode"` / `"ag_fullscreen_style"`, `"Fullscreen: Top Safe Margin"` / `"ag_fullscreen_top_margin_pct"`, `"Double-Back to Exit"` / `"ag_double_back_exit"`, `"Lock Horizontal"` / `"ag_lock_horizontal"` и `"Keep Screen On"` / `"ag_keep_screen_on"`. Если они присутствуют, повторное применение пропускается.
2. **Удаление апселла в селекторе моделей**: Патчер удаляет блок под `View Usage` (`model-selector-plan-footer` и sticky-баннер `"View plans"`), сохраняя сам пункт `View Usage` полностью работоспособным как в тарифе Ultra.
3. **Внедрение Appearance Toggles & Selectors (Desktop Mode, Ultra Desktop Mode, Ultra Desktop: Fixed Zoom, Ultra Desktop: Landscape Width, Fullscreen Mode, Fullscreen: Top Safe Margin, Double-Back to Exit, Lock Horizontal, Keep Screen On)**:
   - Находится сигнатура хуков компонента Appearance:
     ```python
     hook_pattern = re.compile(r'(var\s+[A-Za-z0-9_$]+=[A-Za-z0-9_$]+!==3,\s*[A-Za-z0-9_$]+=[A-Za-z0-9_$]+!==2,\s*[A-Za-z0-9_$]+=[A-Za-z0-9_$]+=>\s*[A-Za-z0-9_$]+=>\{.*?\};)')
     ```
   - Внедряются React-хуки `useState` и `useCallback` для `Desktop Mode` (`window.Android.isDesktopMode/setDesktopMode` + `ag_desktop_mode`), `Ultra Desktop Mode` (`window.Android.isUltraDesktopMode/setUltraDesktopMode` + `ag_ultra_desktop_mode`), `Ultra Desktop: Fixed Zoom` (`window.Android.isUltraDesktopFixedZoom/setUltraDesktopFixedZoom` + `ag_ultra_desktop_fixed_zoom`), `Ultra Desktop: Landscape Width` (`window.Android.getUltraDesktopLandscapeWidth/setUltraDesktopLandscapeWidth`, опции `1280/1440/1600/1920/2240`, портрет остаётся `1080px`), `Fullscreen Mode` (`window.Android.getFullscreenStyle/setFullscreenStyle`, опции `full` / `nav_hidden` / `off`), `Fullscreen: Top Safe Margin` (`window.Android.getFullscreenTopMarginPct/setFullscreenTopMarginPct`, опции `0/35/50/75/100`% высоты статус-бара, по умолчанию `50`%), `Double-Back to Exit` (`window.Android.isDoubleBackToExit/setDoubleBackToExit` + `ag_double_back_exit`) и `Keep Screen On` (`window.Android.isKeepScreenOn/setKeepScreenOn` + `ag_keep_screen_on`).
   - Находится вызов `createElement` для секции `{label:"Theme"}` и компонент селектора `GU` (`{label:"Font size"}`), сразу за `{label:"Theme"}` инжектируются переключатели и выпадающий список `Ultra Desktop: Landscape Width`.
4. **Монохроматизация логотипа Eza**:
   - Upstream-логотип Antigravity содержит жестко зашитый многоцветный SVG (`mask0_6153_71`).
   - Патчер заменяет тело компонента `var Eza=...` на монохромный плоский SVG, использующий CSS-токены `text-[#9AA0A6]` (тёмная тема) и `text-[#5F6368]` (светлая тема).

---

## 5. Взаимодействие с нативным Android (`AndroidBridge`)

Веб-приложение выполняется в WebView, где объект `Android` (а также псевдоним `window.AndroidBridge`) зарегистрирован через `addJavascriptInterface`.

### Инъекции во время загрузки (`AppHtmlInjector`)
Перед передачей разметки в движок WebView, Java-класс `AppHtmlInjector` внедряет в `<head>`:
- **Strict Content Security Policy (CSP)**: запрет небезопасных внешних фреймов и объектов, ограничение `worker-src 'self' blob:`.
- **Глобальные параметры конфигурации**:
  - `window.__APP_CONFIG__` — JSON-параметры среды (версия, платформа, пути к воркспейсу).
  - `window.__AG_ENDPOINTS__` — адрес core-сервера (`core`, `core_http`, `enginePort`).
  - `window.__AG_CSRF__` — криптографический CSRF-токен для авторизации в `language_server`.
  - `window.__AG_HOST_THEME__` / `window.__AG_RESOLVED_THEME__` — начальная тема хоста (`dark` / `light` / `system`).
  - `window.__AG_NATIVE_BRIDGE_TOKEN__` — криптографический 32-байтный одноразовый токен для авторизации привилегированных вызовов (сброс сплэша, сохранение блобов).
- **Скрипт сигнала готовности**: `<script src="./generated/patches/startup_ready.js"></script>`.

### Интерфейсы моста `window.Android`

| Метод | Сигнатура | Назначение |
|---|---|---|
| `onUiReady` | `(token: string) => void` | Вызывается скриптом `startup_ready.js` при первом реальном рендере DOM для скрытия нативного сплэш-экрана. |
| `onUiError` | `(token: string, message: string) => void` | Передает критические фатальные ошибки JS в нативный логкат и экран ошибки. |
| `setThemeByUser`| `(theme: string) => boolean` | Передает выбранную пользователем тему (`light`/`dark`) для обновления цвета системных баров Android. |
| `onVisualThemeChanged` | `(theme: string) => void` | Сигнализирует о смене активного CSS-оформления. |
| `getTheme` | `() => string` | Возвращает текущую системную тему устройства. |
| `isDesktopMode` | `() => boolean` | Проверяет, включен ли режим десктопного User-Agent / Viewport. |
| `setDesktopMode`| `(enabled: boolean) => void` | Динамически переключает User-Agent и Viewport WebView между мобильным и десктопным режимами и перезагружает UI. |
| `isUltraDesktopMode` | `() => boolean` | Проверяет, включен ли широкий ПК-режим `Ultra Desktop Mode` (`1080px` портрет / `ultra_desktop_landscape_width` ландшафт). |
| `setUltraDesktopMode` | `(enabled: boolean) => void` | Включает или отключает широкий ПК-режим, перезагружая HTML через `AppLoader`. |
| `isUltraDesktopFixedZoom` | `() => boolean` | Проверяет, заблокирован ли масштаб в `Ultra Desktop Mode` (ON по умолчанию — без авто-зума при вводе). |
| `setUltraDesktopFixedZoom` | `(fixed: boolean) => void` | Переключает между фиксированным масштабом (`user-scalable=no`, без авто-зума) и свободным auto/pinch-зумом. |
| `getUltraDesktopLandscapeWidth` | `() => number` | Возвращает ширину вьюпорта для ландшафтного Ultra Desktop (`1280`, `1440`, `1600`, `1920`, `2240`; по умолчанию `1600`). |
| `setUltraDesktopLandscapeWidth` | `(width: number) => void` | Сохраняет выбранную ландшафтную ширину для Ultra Desktop и перезагружает вьюпорт при активном режиме. |
| `isFullscreenMode` | `() => boolean` | Проверяет, включен ли любой из режимов скрытия системных баров (`full` или `nav_hidden`). |
| `setFullscreenMode` | `(enabled: boolean) => void` | Совместимый переключатель полноэкранного режима (`full` / `off`). |
| `getFullscreenStyle` | `() => string` | Возвращает стиль Fullscreen (`full` — полный игровой, `nav_hidden` — верхний статус-бар виден, нижняя навигация скрыта, `off` — выкл.). |
| `setFullscreenStyle` | `(style: string) => void` | Устанавливает стиль Fullscreen (`full` / `nav_hidden` / `off`) и немедленно обновляет окно. |
| `getFullscreenTopMarginPct` | `() => number` | Возвращает верхний отступ в режиме `Full Immersive` (`0`, `35`, `50`, `75`, `100`% высоты статус-бара; по умолчанию `50`). |
| `setFullscreenTopMarginPct` | `(pct: number) => void` | Сохраняет верхний безопасный отступ (в % высоты статус-бара) и сразу обновляет системные отступы окна. |
| `isDoubleBackToExit` | `() => boolean` | Проверяет, включена ли защита от случайного выхода по двойному нажатию/свайпу Назад (`true` по умолчанию). |
| `setDoubleBackToExit` | `(enabled: boolean) => void` | Включает или отключает требование двойного жеста/нажатия Назад для выхода из приложения. |
| `isLockHorizontal` | `() => boolean` | Проверяет, зафиксирована ли горизонтальная ориентация с момента запуска (`false` по умолчанию). |
| `setLockHorizontal` | `(enabled: boolean) => void` | Включает/отключает `SCREEN_ORIENTATION_SENSOR_LANDSCAPE` и применяет ориентацию сразу без перезапуска. |
| `isKeepScreenOn` | `() => boolean` | Проверяет, активен ли флаг удержания экрана включенным (`FLAG_KEEP_SCREEN_ON`). |
| `setKeepScreenOn`| `(enabled: boolean) => void` | Включает или отключает удержание экрана включенным (`FLAG_KEEP_SCREEN_ON`) и сохраняет выбор в настройках. |
| `openDirectoryPicker` | `() => void` | Запускает системный диалог выбора папки (SAF Document Tree) для открытия проекта. |
| `saveBlob` | `(token, base64, filename, mime) => void` | Безопасное сохранение сгенерированных веб-интерфейсом блобов в хранилище `Downloads`. |
| `listSavedAccounts` | `(token: string) => string` | Возвращает безопасный JSON со списком сохранённых Google-аккаунтов (без raw-токенов) и текущим активным профилем. |
| `switchAccount` | `(token, accountId) => string` | Бэкапит текущий токен в `AccountVault`, активирует выбранный аккаунт и выполняет тёплый рестарт ядра. |
| `addNewAccount` | `(token: string) => string` | Сохраняет текущий аккаунт в хранилище, сбрасывает активный токен без отзыва на сервере и перезапускает ядро для входа в новый аккаунт. |
| `removeSavedAccount` | `(token, accountId) => string` | Удаляет неактивный снимок аккаунта из хранилища `agy-accounts`. |
| `updateSavedAccountMeta` | `(token, accountId, label, plan) => string` | Сохраняет пользовательскую метку (`label`) и/или тариф (`plan`) для аккаунта. |
| `readMcpConfig` | `(token: string) => string` | Читает `~/.gemini/config/mcp_config.json` через `McpConfigStore`. |
| `saveMcpConfig` | `(token, rawJson) => string` | Валидирует и атомарно записывает `~/.gemini/config/mcp_config.json`. |
| `listCustomThemeMedia` | `(token: string) => string` | Сканирует `filesDir/custom_theme_media` и встроенный каталог `custom-theme/user_media`, возвращая дедуплицированный JSON-список фото, видео и аудио. |
| `uploadCustomThemeMediaChunk` | `(token, uploadId, chunkIdx, total, fileName, b64) => string` | Принимает Base64-чанки (по 512 КБ) во временный файл и сохраняет дедуплицированный медиафайл в `filesDir/custom_theme_media`. |
| `deleteCustomThemeMedia` | `(token, urlOrName) => string` | Удаляет пользовательский медиафайл (и дубликаты по MD5) только внутри `filesDir/custom_theme_media`. |

---

## 6. Подсистемы веб-слоя

### 6.1. Подсистема тем (Theme Engine)
1. **Ранняя стадия (`theme-bootstrap.js`)**: Выполняется синхронно в `<head>`. Читает `?hostTheme=` или `__AG_HOST_THEME__`. Моментально ставит класс `dark`/`light` на `document.documentElement` и задает `style.colorScheme`. Исключает белый блик при запуске в тёмной теме.
2. **Синхронизация во время работы (`theme_sync.js`)**: 
   - `MutationObserver` слушает изменения атрибута `class` на `<html>` и `<body>`.
   - Слушатель `window.addEventListener('storage')` отслеживает смену темы во вкладках.
   - Слушатель `matchMedia('(prefers-color-scheme: dark)')` реагирует на системное расписание день/ночь.
   - Метод `notify()` обновляет нативные шторки и панели Android.

### 6.2. Мобильные оптимизации (Mobile & Touch Optimizations)
- **`web_optimizations.js`**:
  - `touch-action: manipulation` на кнопках, ссылках, инпутах и пунктах меню (`[role="menuitem*"]`, `[role="option"]`) отключает браузерную 300-миллисекундную задержку двойного тапа.
  - `visualViewport.addEventListener('resize')` динамически пересчитывает переменную `--agy-vvh` в пикселях, предотвращая дергание поля чата при выезде клавиатуры IME.
  - Выборочный `transform: translateZ(0)` форсирует GPU-слои только для ключевых контейнеров скролла (`chat-container`, `.scrollable`), предотвращая исчерпание видеопамяти и зависания RenderThread на чипах ARM Mali.
- **`touch_model_menu.js`**:
  - Выпадающий список выбора моделей Antigravity в библиотеке Base UI открывает меню уровней размышления (Low / Medium / High) исключительно по hover-событию мыши.
  - На сенсорном экране тап приводил к мгновенному выбору модели по умолчанию без раскрытия настроек.
  - Патч перехватывает `pointerdown`/`click` в capture-фазе, блокирует событие и симулирует синтетическую цепочку событий указателя (`pointerover`, `pointerenter`, `pointermove`), после чего посылает `KeyboardEvent('ArrowRight')` с задержками 70мс и 260мс, гарантируя открытие мобильного подменю.

### 6.3. Мост ядра и транспорт (Core Transport & Fetch Rewrite)
- **`bridge.core.js`**:
  - Создает стаб `window.process` (Linux / ARM64 / renderer) со стандартными методами `cwd()` и `nextTick()`.
  - Переопределяет `window.fetch`. Все запросы к ConnectRPC-маркерам (`exa.language_server_pb.`, `exa.host_bridge_pb.`, `/exa.`, `/jetski.`) переписываются на целевой origin ядра `https://127.0.0.1:<enginePort>`.
  - Автоматически инжектирует CSRF-заголовок `x-codeium-csrf-token` и параметр `csrf_token`.
  - Содержит логику ретрая `fetchWithStartupRetry` (до 30 попыток с шагом 120мс), немедленно прекращающую повторы при отмене запроса (`AbortError` / `signal.aborted`), что предотвращает сбои первого запроса, если фронтенд стартовал раньше, чем TLS-сокет ядра завершил биндинг.
  - **`resume-stream-recovery.js`**: отслеживает активные ConnectRPC-стримы (`Stream*`, `Subscribe*`) через `wrapStreamingFetch` и принудительно закрывает их при возврате из фона (`agy:host-resume` и fallback `visibilitychange:visible`), вынуждая клиент переподключиться и получить свежий снимок состояния.

### 6.4. Воркеры и аудиопроцессинг
- **PDF Pipeline (`workers/`)**: изолированная работа с документами в воркере `pdf.worker.mjs` без блокировки главного потока UI.
- **Diff Calculation (`diff_worker.js`)**: вычисление статистики изменений строк (алгоритм Майерса $O(ND)$ с отсечением совпадающих префиксов и суффиксов) вынесено в Web Worker.
- **Voice / Audio Processor (`audio_processor.js`)**: зарегистрирован как `AudioWorkletProcessor` с именем `audio-streaming-processor`. Осуществляет потоковый даунсемплинг аудиопотока микрофона до 16 кГц PCM (`Int16Array`) для отправки в мультимодальные модели.

---

## 7. Результаты аудита: архитектурные костыли и рекомендации

В ходе аудита веб-слоя выявлен ряд архитектурных нюансов, узких мест и костылей:

| Проблема / Костыль | Локация | Описание риска | Рекомендация по исправлению |
|---|---|---|---|
| **Отсутствие авто-сборки веб-слоя в пайплайне APK** | `modules/builder/05_stage_assets.py` | Скрипт `05_stage_assets.py` проверял и собирал `env`, но для `web/` просто копировал существующий `web/generated/`. Если разработчик правил `web/src/**` и не запустил `web/build.sh` вручную, в APK попадал устаревший бандл. | **[Исправлено]** В `05_stage_assets.py` добавлен автоматический вызов `bash web/build.sh` перед стадированием ассетов. |
| **Утечка `src.manifest` в финальный релизный APK** | `modules/builder/05_stage_assets.py` | В списке игнорируемых файлов `web_ignore` отсутствовал `src.manifest`, из-за чего исходный манифест сборщика попадал в ресурсы продакшн-APK. | **[Исправлено]** `"src.manifest"` добавлен в кортеж исключений `web_ignore`. |
| **Хрупкий Regex-патчинг `main.js`** | `web/patch_main.py` | Патчер завязан на точные сигнатуры обфусцированных переменных React (`var C=g!==3,D=g!==2...`) и содержит захардкоженные запасные имена компонентов (`item_comp="v3"`, `switch_comp="dX"`). При смене версии бандла возможен сбой инъекции или `ReferenceError`. | Реализовать верификацию синтаксиса через AST-парсер либо добавить строгие тесты проверки наличия интерфейса в CI. |
| **Избыточная двойная обертка IIFE** | `web/src.manifest`, `src/boot/theme-bootstrap.js` | Исходник `theme-bootstrap.js` уже имеет собственное замыкание `(function(){...})()`, а в манифесте объявлен как `bundle iife`. В итоге генерировался двойной вложенный IIFE. | **[Исправлено]** В `web/build.sh` добавлена проверка `is_already_iife`, предотвращающая повторное оборачивание уже закрытых фрагментов. |
| **Зависимость от `/tmp` на Android** | `web/build.sh` (строка 28) | Вызов `mktemp "${TMPDIR:-/tmp}/..."` падал на Android при отсутствии `$TMPDIR` в окружении, так как каталога `/tmp` в системе нет. | **[Исправлено]** Заменено на переносимый и безопасный путь `${TMPDIR:-${HOME:-.}/.tmp}` с автоматическим созданием каталога. |
| **Захардкоженный fallback CSRF** | `web/src/core/csrf.js` (строка 13) | Если токен не передан через `__AG_CSRF__` и отсутствует в DOM, используется константа `'agy-standalone-token'`. | Генерировать случайный UUID/Hex fallback-токен при инициализации вместо статической константы. |
| **Несогласованность схемы порта в discovery** | `web/src/core/endpoints.js` (строка 50) | При парсинге URL-параметра `?port=` выставляется `ENDPOINTS.core_http = 'http://127.0.0.1:' + port;`, хотя ядро работает исключительно по HTTPS. | Заменить схему на `https://127.0.0.1:` для единообразия с TLS-транспортом. |
| **Эмуляция событий тача через задержки** | `web/src/patches/touch_model_menu/` | Раскрытие меню моделей опирается на последовательность `setTimeout(..., 70)` и `setTimeout(..., 260)`. При сильной загрузке CPU задержки могут не успеть сработать. | Использовать MutationObserver или события смены фокуса для подтверждения открытия подменю. |

---

## 8. Проверка и тестирование (Verification)

Для проверки целостности и собираемости веб-слоя запустите тест самодиагностики:

```bash
bash web/tests/selftest.sh
```

Тест выполняет:
1. Создание изолированной временной копии директории `web/`.
2. Фиксацию контрольной суммы SHA-256 исходного `main.js`.
3. Запуск сборки `web/build.sh` и патчера `patch_main.py`.
4. Проверку, что исходный `main.js` остался неизменным.
5. Проверку генерации всех файлов и валидность путей в `index.html`.
6. Верификацию отсутствия повторных IIFE-оберток в сгенерированных бандлах.
