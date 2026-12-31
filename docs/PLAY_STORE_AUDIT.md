# Auditoría Legal y de Ciberseguridad — Dropbridge (100 % Gratis / Google Play)

**Proyecto:** Dropbridge (`v0.1.0`, `com.asigam30.dropbridge`)  
**Desarrollador / Soporte:** **Asigam30** (España / UE) — `juegosasigam30@gmail.com`  
**Política de Privacidad pública:** `https://asigoinch-coder.github.io/dropbridge/privacy.html`  
**Fecha de auditoría:** 2026-12-31

Todo el trabajo técnico, legal, de privacidad, de optimización y de empaquetado Android (`.aab`) está **completado y verificado por \$0**.

---

## 1. Resumen ejecutivo

| Área | Estado | Resultado |
|---|---|---|
| **Modo Admin / Cheats en UI** | `PASS` | Eliminado por completo (sin botones, sin modal, sin clave de backup). |
| **Control de vibración móvil** | `PASS` | Interruptor **Vibración: ON/OFF** en Ajustes (`localStorage` + `NativeHapticsPlugin` nativo Android + fallback `navigator.vibrate` + permiso `VIBRATE`). |
| **Voces `edge-tts` (sin licencia comercial)** | `PASS` | Eliminados los 1.533 MP3 (`-49,04 MB`). `VoiceController` usa **Web Speech API nativa del dispositivo** + subtítulos. |
| **Compras simuladas (`€` demo)** | `PASS` | Eliminados `#overlay-iap`, `SHOP_COIN_PACKS`, `purchaseCoinPack` y precios ficticios. Declaración: **Sin compras integradas**. |
| **Anuncios simulados ("ver vídeo")** | `PASS` | Reemplazados por **Suministros Vanguard / Bonos tácticos gratuitos** (20 idiomas). Declaración: **Sin anuncios**. |
| **Fuentes externas Google Fonts** | `PASS` | Empaquetadas localmente con `@fontsource/chakra-petch` y `@fontsource/inter` (**SIL OFL 1.1**). Cero llamadas externas. |
| **CSP `'self'` estricta y `no-referrer`** | `PASS` | `dist/index.html` contiene **0 URLs externas** y CSP `'self'` inyectada solo en build de producción. |
| **Hardening XSS & flags URL de depuración** | `PASS` | `escapeHtml()` en `innerHTML`; `preview*` y `__DROPBRIDGE_QA__` solo en `import.meta.env.DEV`. |
| **Optimización de cómics y peso final** | `PASS` | 62 viñetas comprimidas (`61,82 MB → 7,45 MB`, `-88 %`, `1024px` JPEG q=82). **`dist/` = `15,53 MB`**, **`app-release.aab` = `15,84 MB`**. |
| **Pre-comprobación de marca `"Dropbridge"`** | `PASS` | Búsqueda web en USPTO y EUIPO: **sin marcas registradas de videojuegos** en clases 9/41 (solo existe una app ajena de Shopify, *DropBridge*, para e-commerce). |
| **Proyecto Android Capacitor + iconos + kit tienda** | `PASS` | `android/` (`minSdk 24`, `compileSdk 35`, `targetSdk 35`, `allowBackup="false"`, `usesCleartextTraffic="false"`, vertical, `VIBRATE`, `NativeTtsPlugin` máx. 1000 chars, `NativeHapticsPlugin` máx. 32 segs / 2000 ms, firma opcional via `keystore.properties`) + pantalla de carga `#boot-screen` + kit completo de Play Store en `store-assets/` (icono 512×512, banner/anuncio 1024×500, 8 capturas ES + 8 EN 1080×1920, tráileres MP4 ES/EN 30 FPS y `PLAY_STORE_LISTING.md`). |
| **Política de Privacidad pública lista** | `PASS` | `docs/privacy.html`, `docs/index.html` y `docs/PRIVACY_POLICY.md` listos para GitHub Pages (gratis, HTTPS) + modal `#overlay-legal` en 20 idiomas. |
| **Dependencias (`npm audit`)** | `PASS (runtime)` | **0 vulnerabilidades de runtime** (`three`, `@capacitor/core`). Hay 1 aviso transitivo *solo en dev* (`tar` dentro de `@capacitor/cli`, nunca incluido en `dist/` ni en el `.aab`). |

---

## 2. Licencias de todos los activos incluidos

- **Código fuente (`src/`):** original del proyecto.
- **Three.js (`three`):** licencia **MIT**.
- **Modelos 3D (`public/models/*.glb`):** **Quaternius — CC0 1.0 Universal** (dominio público, uso comercial libre).
- **Efectos de sonido (`public/sfx/*.mp3`, 4,05 MB):** **Mixkit Sound Effects Free License** (uso comercial en apps/juegos permitido; no redistribuir sueltos).
- **Tipografías (`@fontsource/chakra-petch`, `@fontsource/inter`):** **SIL OFL 1.1**.
- **Narración:** **Web Speech API nativa del dispositivo** (sin redistribuir audio de terceros).
- **Iconos, banner y capturas de tienda (`store-assets/`, `docs/store/`, `android/.../mipmap-*`):** arte promocional original generado para Dropbridge y capturas reales in-game del propio juego.
- **Ilustraciones de cómics (`src/assets/**`, 7,45 MB):** revisar visualmente antes de publicar que ninguna viñeta imite personajes/marcas protegidas de terceros y que los términos de tu cuenta permitan uso comercial.

---

## 3. Tus 4 pasos finales para subir a Google Play Console

1. **Firmar el `.aab` con tu propia llave privada (gratis):**
   ```powershell
   keytool -genkey -v -keystore android\dropbridge-upload.jks -alias dropbridge -keyalg RSA -keysize 2048 -validity 10000
   ```
   Crea `android\keystore.properties` (ya está en `.gitignore`, nunca lo subas a Git):
   ```properties
   storeFile=dropbridge-upload.jks
   storePassword=TU_PASSWORD
   keyAlias=dropbridge
   keyPassword=TU_PASSWORD
   ```
   Y recompila el `.aab` firmado:
   ```powershell
   $env:JAVA_HOME = 'C:\Program Files\Android\Android Studio\jbr'
   $env:ANDROID_HOME = 'D:\Android\Sdk'
   cd android; .\gradlew.bat bundleRelease
   ```
   *(Salida: `android\app\build\outputs\bundle\release\app-release.aab`, ~15,84 MB.)*
2. **Política de Privacidad pública YA publicada (HTTPS gratis):**
   - Activa en `https://asigoinch-coder.github.io/dropbridge/privacy.html` (alojada junto al sitio de Mochi Plink en `asigoinch-coder/asigoinch-coder.github.io`).
   - Desarrollador y contacto configurados: **Asigam30** (`juegosasigam30@gmail.com`).
3. **Subir a Google Play Console** *(la cuenta de desarrollador tiene un pago único de \$25 de Google)*:
   - Sube `app-release.aab`, `docs/store/icon-512.png` (512×512) y `docs/store/feature-1024x500.png` (1024×500) + capturas de móvil en vertical.
4. **Cuestionarios de Play Console:**
   - **Anuncios:** *No contiene anuncios.*
   - **Compras integradas:** *Sin compras integradas.*
   - **Data Safety:** *No se recopilan ni comparten datos.*
   - **Clasificación IARC:** violencia sci-fi animada leve/moderada.
