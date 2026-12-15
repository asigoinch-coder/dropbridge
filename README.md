# Last Bridge

Juego arcade 3D para navegador móvil y escritorio inspirado en los clásicos anuncios de corredor/shooter sobre autopista, pero **jugable de verdad** con mecánicas completas.

## Mecánicas incluidas
- **Movimiento horizontal fluido**: arrastra con el dedo/ratón o usa las flechas `⬅️` `➡️` / `A` `D`.
- **Autodisparo continuo**: ráfagas que escalan según el tamaño de tu escuadrón y el arma equipada.
- **Barriles numerados destructibles**: rómpelos para desbloquear mejoras (**Moto Turbo**, **Escopeta**, **Doble Cañón**, **Minigun**, **Láser Plasma**) o refuerzos de escuadrón.
- **Puertas matemáticas (`+`, `-`, `×`, `÷`)**: elige el mejor camino; ¡las puertas rojas negativas marcadas pueden dispararse para convertirlas en azules positivas!
- **Oleadas y Jefe Final**: esquiva o elimina a los soldados enemigos rojos y derrota al jefe al final de cada nivel.

## Stack técnico
- TypeScript + Vite + Three.js (`GLTFLoader`, `SkeletonUtils`, `UnrealBloomPass`)
- Modelos 3D animados (`.glb`) bajo licencia **CC0 1.0 Universal** (Quaternius) en `public/models/`
- Audio procedural con Web Audio API (sin dependencias externas)
- Progreso y mejoras guardados en `localStorage`

## Ejecutar en local
> En Windows PowerShell con ejecución de scripts restringida, usar `npm.cmd`:

```powershell
npm.cmd install
npm.cmd run dev
```

Compilar para producción:
```powershell
npm.cmd run build
```

## Estado de repositorio
Este proyecto está inicializado en local (`git`). Aún pendiente vincular a un repositorio remoto de GitHub cuando el usuario indique la URL.
