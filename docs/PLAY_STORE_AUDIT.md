# Auditoría Legal y de Ciberseguridad — Dropbridge (100 % Gratis / Google Play)

**Proyecto:** Dropbridge (`v0.1.0`)  
**Fecha de auditoría:** 2026-12-31

Todos los problemas legales, de licencias y de privacidad **que se pueden resolver en código gratis (\$0)** han sido solucionados.

---

## 1. Resumen ejecutivo

| Área | Estado | Resultado |
|---|---|---|
| **Modo Admin / Cheats en UI** | `PASS` | Eliminado por completo (sin botones, sin modal, sin clave de backup). |
| **Control de vibración móvil** | `PASS` | Interruptor **Vibración: ON/OFF** en Ajustes (`localStorage` + `navigator.vibrate`). |
| **Voces `edge-tts` (sin licencia comercial)** | `PASS` | Eliminados los 1.533 MP3 (`-49,04 MB`). `VoiceController` usa ahora la **Web Speech API nativa del dispositivo** (gratis y legal) con subtítulos en pantalla. |
| **Compras simuladas (`€` demo)** | `PASS` | Eliminados `#overlay-iap`, `SHOP_COIN_PACKS`, `purchaseCoinPack` y todos los precios ficticios. En Play Console podrás marcar **Sin compras integradas**. |
| **Anuncios simulados ("ver vídeo")** | `PASS` | Reemplazados por **Suministros Vanguard / Bonos tácticos gratuitos** del propio juego (20 idiomas). En Play Console podrás marcar **Sin anuncios**. |
| **Fuentes externas Google Fonts** | `PASS` | Empaquetadas en local con `@fontsource/chakra-petch` y `@fontsource/inter` (**SIL OFL 1.1**). Cero llamadas externas al arrancar. |
| **CSP de producción (`'self'` estricto)** | `PASS` | `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; ...` + `no-referrer` (cero URLs externas en `dist/index.html`). |
| **Hardening XSS & flags URL de depuración** | `PASS` | `escapeHtml()` en `innerHTML`; `preview*` y `__DROPBRIDGE_QA__` solo en `import.meta.env.DEV`. |
| **Dependencias (`npm audit`)** | `PASS` | `0` vulnerabilidades (`three`, `@fontsource/chakra-petch`, `@fontsource/inter`). |
| **Aviso legal y Política de Privacidad** | `PASS` | Modal `#overlay-legal` en 20 idiomas + `docs/PRIVACY_POLICY.md` (100 % offline, listo para GitHub Pages gratis). |

---

## 2. Licencias de todos los activos incluidos

- **Código fuente (`src/`):** original del proyecto.
- **Three.js (`three`):** licencia **MIT** (uso comercial permitido).
- **Modelos 3D (`public/models/*.glb`):** **Quaternius — CC0 1.0 Universal** (dominio público, uso comercial libre).
- **Efectos de sonido (`public/sfx/*.mp3`, 4,05 MB):** **Mixkit Sound Effects Free License** (uso comercial en apps/juegos permitido; no redistribuir sueltos).
- **Tipografías (`@fontsource/chakra-petch`, `@fontsource/inter`):** licencia **SIL OFL 1.1** (uso comercial y empaquetado local libre).
- **Narración:** motor nativo de síntesis de voz del sistema operativo (**Web Speech API**, sin redistribuir audio de terceros).
- **Ilustraciones de cómics (`src/assets/**`, 61,82 MB):** revisar manualmente antes de publicar que ninguna viñeta imite marcas/personajes protegidos de terceros y que los términos de la cuenta usada para generarlas permitan uso comercial.

---

## 3. Pasos gratuitos restantes solo para subir a Google Play Console

1. **Publicar `docs/PRIVACY_POLICY.md` en HTTPS (gratis):** activar **GitHub Pages** sobre el repositorio (sustituyendo `[NOMBRE DEL DESARROLLADOR]` y `[CORREO DE CONTACTO]`).
2. **Comprobar marca `"Dropbridge"` (gratis):** búsqueda manual rápida en Google Play Store, EUIPO (TMview) y USPTO antes de crear la ficha.
3. **Empaquetar como `.aab` Android (gratis):** usar **Capacitor** (`@capacitor/core` + `@capacitor/android`) firmado con keystore propio guardado fuera de Git. El tamaño de `dist/` bajó de **118,49 MB** a **~69 MB** al quitar `public/voice/**` (por debajo del límite base de 150 MB de Google Play; comprimir los JPG a WebP bajaría aún más a ~20–25 MB).
4. **Rellenar cuestionarios de Play Console:**
   - **Anuncios:** *No contiene anuncios.*
   - **Compras integradas:** *Sin compras integradas.*
   - **Data Safety:** *No se recopilan ni comparten datos.*
   - **Clasificación IARC:** violencia sci-fi animada leve/moderada.
   *(Nota: la cuenta de desarrollador de Google Play en sí tiene un pago único de \$25 impuesto por Google, no por herramientas del juego.)*
