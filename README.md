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
2. Ejecutá `Iniciar-Vox.cmd`. Aceptá el desbloqueo y la autorización del firewall.
3. Pegá en la app la clave que muestra la ventana, en **Conectar con Windows**.

El ayudante escucha solo en `127.0.0.1` y exige la clave de la sesión; no expone un control
del sistema sin autenticación.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
