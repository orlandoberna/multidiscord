# MultiDiscord

Varias instancias de Discord en una sola ventana de Windows. Cada una tiene su propia cuenta y su sesión guardada.

No es una aplicación oficial de Discord. Carga la web de Discord, no envía mensajes ni automatiza nada. Usa solo cuentas tuyas y respeta las [Condiciones del Servicio](https://discord.com/terms).

## Instalar

Descarga `MultiDiscord-Instalador-X.Y.Z.exe` de la última versión publicada en este repositorio y ábrelo. El programa no está firmado, así que Windows puede mostrar un aviso de SmartScreen.

Las sesiones se guardan en `%APPDATA%\MultiDiscord`, fuera del programa: actualizar o reinstalar no las borra. No compartas esa carpeta.

## Usar

- **★** marca las instancias que se abren al iniciar, de una en una y con la pausa elegida.
- **1, 4, 9, 20** cambia cuántas se ven a la vez.
- Para actualizar, cierra la app y abre el instalador nuevo encima. Las sesiones se conservan.

## Desarrollo

```bash
npm install
npm start      # abrir la app
npm test       # sesiones separadas y guardadas
npm run dist   # crear el instalador en dist/
```

Cada cambio en `main` se prueba en Windows. Para publicar una versión, cambia `version` en `package.json`, sube el cambio y pulsa **Run workflow** en Actions → Probar y publicar. Con el repositorio privado, el instalador se descarga a mano desde Releases con la sesión de GitHub iniciada.

Las actualizaciones automáticas están programadas en `main.js` pero apagadas: necesitan un repositorio público en `build.publish` de `package.json`, y adjuntar también `latest.yml` y el `.blockmap` a cada versión. No se debe incluir un token de GitHub en la app para leer un repositorio privado.
