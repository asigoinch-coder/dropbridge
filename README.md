# Dropbridge

Juego arcade táctico 3D para navegador móvil y escritorio inspirado en los anuncios de runner de escuadrones sobre autopista, convertido en un juego completo con conquista galáctica por planetas, duelos contra jefes, asedios por oleadas y defensas de capital.

## Campaña y mecánicas
- **Conquista galáctica de 4 planetas**: libera **Valkar-IV**, **Kryos-9**, **Pyros-Prime** y **Nexo Zero**, cada uno con su globo 3D interactivo, 12 zonas progresivas (`Nv.1` a `Nv.5` Bastión Final) y sectores contiguos desbloqueables.
- **Biomas 3D diferenciados por planeta**: cielos, carreteras, barriles, enemigos, jefes, ciudadelas y trampas específicas (`swingingAxe` + `cryoField` en Kryos-9, cráteres de lava `lavaPit` + `lavaVent` en Pyros-Prime, y `spinningLaser` + `plasmaArc` en Nexo Zero), manteniendo el diseño base del escuadrón del jugador para futuras skins.
- **Tramo runner táctico**: arrastra con el ratón/dedo o usa `⬅️` `➡️` / `A` `D` para esquivar trampas, elegir puertas matemáticas (`+`, `-`, `×`, `÷`, pudiendo disparar a las rojas negativas para convertirlas en positivas) y romper barriles con armas (`Rifle de Pulso`, `Doble Pulso`, `Escopeta Iónica`, `Moto Interceptora`, `Cañón Rotativo` y `Láser de Plasma`).
- **Duelos contra Jefes Mech y Asedios a Ciudadelas**: las ciudades normales culminan en combate contra el jefe de sector; las capitales de distrito transicionan al asedio táctico con generación de energía para desplegar unidades (`Marine`, `Escopetero`, `Moto` y `Artillero`).
- **Defensa invertida de zona**: tras conquistar una región debes repeler el contraataque enemigo defendiendo tu propia fortaleza.
- **Progresión y mejoras persistentes**: mejora `+1 Marine`, `+Daño` y `+Cadencia` con monedas ganadas o recompensas de vídeo opcionales guardadas en `localStorage`.

## Stack técnico
- TypeScript + Vite + Three.js (`GLTFLoader`, `SkeletonUtils`, `UnrealBloomPass`)
- Modelos 3D animados (`.glb`) bajo licencia **CC0 1.0 Universal** (Quaternius) en `public/models/`
- Audio procedural con Web Audio API
- Progreso de campaña y mejoras persistentes en `localStorage`

## Ejecutar en local
> En Windows PowerShell con ejecución de scripts restringida, usar `npm.cmd` / `npx.cmd`:

```powershell
npm.cmd install
npm.cmd run dev
```

Compilar y comprobar tipos:
```powershell
npx.cmd tsc --noEmit
npm.cmd run build
```

## Repositorio GitHub
- Rama principal local: `main`
- Remoto configurado: `https://github.com/asigoinch-coder/dropbridge.git`
