# Voice Control Companion

quiero hacer una app para computadora que por el microfono me pueda pausar subir bajar el volumen y cosas asi cuando estoy viendo una pelicula/serie o cuando yo este jugando a un juego que no me haga falta salir sino que con la voz con algunos comandos pueda bajar el volumen o pausar lo que este haciendo, lo pense como una idea cuando estas lejos del teclado tipo ya estas acostado y no te queres parar y no tenes control y que tambien tenga diferentes lenguajes que con los distintos lenguajes tengas sus comandos

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/6800146f-c925-44f9-bf74-e1dec0616cd1).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Ayudante para Windows

La página controla su propio audio de prueba. Para subir o bajar el volumen real de la
computadora, silenciar/reactivar y pausar o reanudar música y películas, usá el ayudante
local de la carpeta `windows/`:

1. Descargá y extraé el ZIP `vox-windows.zip` (o copiá la carpeta `windows/`).
2. Ejecutá `Iniciar-Vox.cmd`. El ayudante solo escucha en esta computadora: no abras puertos del firewall.
3. Pegá en la app la clave que muestra la ventana, en **Conectar con Windows**.

El ayudante escucha solo en `127.0.0.1` y exige la clave de la sesión; no expone un control
del sistema sin autenticación.

## Actualizaciones

Vox muestra arriba del panel una pregunta para actualizar, con la versión y un resumen
de los cambios. Se puede aceptar o elegir **Más tarde**; **Buscar actualizaciones**
permite volver a comprobarlas. También se comprueban cada minuto con la página visible
y al volver a ella. No se modifica Windows por el solo hecho de recibir el aviso.

- **Página:** aceptar recarga la página. Se conservan los ajustes guardados, pero el
  micrófono queda desactivado y hay que volver a activarlo.
- **Windows:** desde la versión 0.2.0, aceptar descarga desde el origen de producción
  fijo del proyecto, verifica SHA-256 y las cuatro entradas permitidas del ZIP, guarda
  una copia para restaurar los archivos si falla el reemplazo y reinicia el ayudante
  conservando la clave de esta conexión. Un reinicio manual sigue generando otra clave.
- **Ayudante antiguo:** requiere descargar y extraer el ZIP nuevo una vez; el aviso
  explica cómo hacerlo en lugar de prometer una actualización automática que no soporta.

Las nuevas versiones llegan al público al **publicar los cambios en Lovable**. Guardar
un commit en GitHub no publica una versión. Los archivos de actualización son públicos
y contienen solo el programa distribuido; nunca claves, grabaciones o datos personales.

Para preparar una versión, cambiar la versión y las notas de la parte afectada en
`src/lib/releases.ts`. Si cambia Windows, actualizar también `$VoxWindowsVersion` en
`windows/vox-updates.ps1` y ejecutar `python3 scripts/package-windows.py`; genera el ZIP
y su respuesta de actualización con SHA-256. Mantener solo el resumen de la versión
actual, no un historial que crece dentro del código.

Comprobaciones: `bun run test --maxWorkers=2` y, en Windows con PowerShell,
`powershell -NoProfile -File windows/test-updates.ps1` (prueba de archivos y transporte
simulado; el control multimedia y el reinicio real requieren una computadora Windows).

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
