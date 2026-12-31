# Auditoría Legal y de Ciberseguridad — Publicación en Google Play Store

**Proyecto:** Dropbridge (`v0.1.0`)  
**Fecha de auditoría:** 2026-12-31

Este informe resume los hallazgos técnicos, de seguridad y legales de **Dropbridge** para su publicación en **Google Play Store**, diferenciando claramente lo **corregido en esta revisión (`PASS`)** de los **bloqueadores obligatorios antes de subir el AAB (`BLOCKER`)** y las **mejoras recomendadas (`RECOMMENDED`)**.

---

## 1. Resumen ejecutivo

| Área | Estado | Nota clave |
|---|---|---|
| **Modo Admin / Cheats en UI** | `PASS` | Eliminado por completo de `index.html`, `ui.ts`, `engine.ts`, `types.ts`, `main.ts` y `style.css` (sin botones, sin modal, sin clave de backup). |
| **Control de vibración móvil** | `PASS` | Nuevo `HapticsController` (`src/game/haptics.ts`) con interruptor **Vibración: ON/OFF** en Ajustes persistido en `localStorage` y traducido a 20 idiomas. |
| **Parámetros URL de depuración (`preview*`) y globals** | `PASS` | Todos los parámetros `preview*`, `qaCampaign`, `qaNoAds` y `window.__DROPBRIDGE_QA__` quedaron bloqueados detrás de `import.meta.env.DEV` (ignorados en producción). |
| **Hardening XSS (`innerHTML`)** | `PASS` | Helper `escapeHtml()` aplicado a todas las interpolaciones dinámicas en tienda, skins, biblioteca de cómics y chips de tutorial. |
| **Política de Seguridad de Contenidos (CSP) y Referrer** | `PASS` | Inyección automática de `Content-Security-Policy` estricta en `dist/index.html` solo en `vite build` + `<meta name="referrer" content="no-referrer" />`. |
| **Vulnerabilidades de dependencias (`npm audit`)** | `PASS` | `0` vulnerabilidades (`info: 0, low: 0, moderate: 0, high: 0, critical: 0`). |
| **Aviso legal y privacidad dentro de la app** | `PASS` | Modal `#overlay-legal` accesible desde Ajustes (`Privacidad y legal`) en 20 idiomas + plantilla `docs/PRIVACY_POLICY.md`. |
| **Pagos simulados (IAP demo)** | `BLOCKER` | La tienda usa pago simulado (`Modo demo local`). Google Play **prohíbe** botones de compra falsos o pagos fuera de **Google Play Billing**. |
| **Anuncios simulados (rewarded ads demo)** | `BLOCKER` | Los vídeos bonificados son un temporizador local de 5s. Antes de publicar debes integrar **Google AdMob** (o eliminar/reemplazar los botones) y añadir consentimiento **UMP/CMP** (RGPD/EEE/UK). |
| **Licencia comercial de voces (`edge-tts` neural)** | `BLOCKER` | Las 1.533 locuciones en `public/voice/**` se generaron con el endpoint gratuito de Edge TTS (`msedge`). **No está licenciado para uso comercial en Play Store**: regenerar con Azure AI Speech de pago, Google Cloud TTS, ElevenLabs comercial o actor de voz antes de publicar. |
| **Derechos de cómics generados y marca** | `BLOCKER` | Revisar términos de uso comerciales de las imágenes de `src/assets/**` (61,82 MB) y hacer comprobación de marca registrada de *"Dropbridge"*. |
| **Empaquetado Android (`AAB`) y tamaño del bundle** | `BLOCKER` | Falta envoltorio nativo (Capacitor / TWA) firmado con keystore privado, `targetSdk` vigente de Google Play y política de privacidad alojada en URL HTTPS pública. `dist/` pesa **118,49 MB** (supera el límite base de descarga instantánea sin Play Asset Delivery / CDN). |

---

## 2. Hallazgos de Ciberseguridad

### Corregido (`PASS`)
1. **Eliminación de backdoors de desarrollador:** se eliminaron el botón flotante en partida (`#ingame-admin-btn`), el acceso en Ajustes (`#open-admin-btn`), el panel `#overlay-admin` y todos los métodos de trucos (`adminUnlockAllMaps`, `adminGrantCoins`, `adminLaunch`, `adminRestoreBackup`, `adminSimulatePassiveHour`).
2. **Bloqueo de flags de depuración por URL en producción:** anteriormente `?previewPlanet=...&previewUpgrades=35` o `?previewGalaxy=finale` permitían alterar nivel/progreso en producción. Ahora toda la lectura de parámetros `preview*` y el objeto global `window.__DROPBRIDGE_QA__` solo se ejecutan cuando `import.meta.env.DEV === true`.
3. **Saneamiento de almacenamiento local (`localStorage`):** `loadMeta()` y `loadCampaign()` ya validan tipos, rangos finitos, límites máximos (`MAX_UPGRADE_LEVEL = 500`), skins válidas y capítulos válidos. Se añade limpieza silenciosa de `lastbridge_admin_backup_v1` en `resetProgress()`.
4. **Mitigación de XSS:** se añadió `escapeHtml()` en `src/game/ui.ts` para sanear cualquier texto interpolado en `innerHTML`.
5. **CSP de producción y Referrer-Policy:** `vite.config.ts` inyecta en `dist/index.html` (`apply: 'build'`):
   ```text
   default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'
   ```
   y `index.html` incluye `<meta name="referrer" content="no-referrer" />`.
6. **Cero `eval`, `new Function`, `XMLHttpRequest` ni SDKs de rastreo** en `src/`.
7. **Dependencias limpias:** `npm audit` reporta **0 vulnerabilidades** (única dependencia de runtime: `three`).

### Pendiente / Recomendado antes de producción
- **Economía en servidor / anti-tamper (`RECOMMENDED`):** al guardarse monedas y compras en `localStorage`, un usuario con acceso root o DevTools puede editar sus monedas locales. Si integras **compras con dinero real (IAP)**, **verifica recibos y guarda el inventario de pago en un backend** (Play Billing Developer API + servidor propio o Play Integrity).
- **Empaquetar fuentes localmente (`RECOMMENDED`):** eliminar la petición externa a `fonts.googleapis.com` y `fonts.gstatic.com` empaquetando *Chakra Petch* e *Inter* en `public/fonts/`, lo que permite endurecer `style-src` y `font-src` a `'self'` y cumplir RGPD sin llamadas externas al arrancar.
- **No subir ficheros de depuración locales (`RECOMMENDED`):** `telemetry.local.jsonl` y `campaign-qa.local.jsonl` ya están en `.gitignore`; mantenerlos fuera del repositorio y del `AAB`.

---

## 3. Hallazgos Legales y de Google Play Console

### Activos y Licencias
- **Motor 3D (`three`):** licencia **MIT** — apto para uso comercial. (`PASS`)
- **Modelos 3D (`public/models/*.glb`, Quaternius):** licencia **CC0 1.0 Universal** — apto para uso comercial sin atribución obligatoria (atribuido igualmente en `#overlay-legal`). (`PASS`)
- **Efectos de sonido (`public/sfx/*.mp3`, Mixkit):** comprobar individualmente antes del lanzamiento que ninguno de los 33 archivos provenga de una categoría restringida (solo Mixkit Free Sound Effects License, que permite uso comercial en apps/juegos). (`RECOMMENDED`)
- **Tipografías (`Chakra Petch`, `Inter`):** licencia **SIL OFL 1.1** — aptas para uso comercial y empaquetado local. (`PASS`)
- **Voces narradas (`public/voice/**`, 49,04 MB):** **REEMPLAZAR (`BLOCKER`)** — regenerar con un proveedor TTS con licencia comercial (ej. Azure Speech SDK de pago, Google Cloud TTS o ElevenLabs plan comercial) y conservar factura/contrato de licencia.
- **Ilustraciones de cómic (`src/assets/**`, 61,82 MB):** **REVISAR (`BLOCKER`)** — confirmar derechos comerciales del generador utilizado y revisar que no incluyan marcas ni personajes protegidos de terceros.

### Requisitos de Google Play Console antes de enviar a revisión
1. **Política de Privacidad pública HTTPS:** publicar `docs/PRIVACY_POLICY.md` (con datos reales de titular y correo) y enlazarla tanto en Play Console como dentro del juego.
2. **Formulario Data Safety:** reflejar con exactitud si no recoges datos (build offline) o los SDKs reales cuando añadas AdMob / Play Billing.
3. **Clasificación por edades (IARC):** responder honestamente sobre violencia sci-fi animada (disparos, explosiones), compras integradas y anuncios.
4. **Google Play Billing / AdMob reales:** eliminar el texto *"Modo demo local"* y conectar SDKs oficiales (`@capacitor-community/admob` + Google Play Billing Library, con UMP para EEE/UK y opción de consentimiento).
5. **Distribución del paquete (`dist/` = 118,49 MB):**
   - `src/assets` = 61,82 MB (comprimir JPGs a calidad 78–82 o WebP → bajará ~60–70%).
   - `public/voice` = 49,04 MB (descargar bajo demanda por idioma desde CDN o **Play Asset Delivery** en lugar de empaquetar los 21 idiomas en la descarga inicial).
   - Objetivo: mantener la descarga inicial del **AAB muy por debajo de 150 MB** (ideal < 40 MB) para evitar abandonos y avisos de Play Console.
6. **Android Nativo (Capacitor / TWA):**
   - `targetSdkVersion` acorde al requisito vigente de Google Play.
   - `android:allowBackup="false"` si manejas tokens/compras, y sin permisos innecesarios (`VIBRATE` es permiso normal y permitido; no pedir cámara, micrófono ni ubicación).
   - Firmar el **AAB** con Play App Signing y guardar el keystore fuera del repositorio.
   - Probar en **Internal Testing** con Pre-Launch Report de Google Play antes de pasar a Producción.
