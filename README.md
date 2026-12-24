# MultiDiscord

Varias instancias de Discord en una sola ventana de Windows. Cada una tiene su propia cuenta y su sesión guardada.

No es una aplicación oficial de Discord. Carga la web de Discord, no envía mensajes ni automatiza nada. Usa solo cuentas tuyas y respeta las [Condiciones del Servicio](https://discord.com/terms).

## Instalar

Descarga `MultiDiscord-Instalador-X.Y.Z.exe` de la última versión publicada en este repositorio y ábrelo. El programa no está firmado, así que Windows puede mostrar un aviso de SmartScreen.

Las sesiones se guardan en `%APPDATA%\MultiDiscord`, fuera del programa: actualizar o reinstalar no las borra. No compartas esa carpeta.

## Usar

- **★** marca las instancias que se abren al iniciar, de una en una y con la pausa elegida.
- **1, 4, 9, 20** cambia cuántas se ven a la vez.
- Cuando hay una versión nueva se descarga sola y aparece **Reiniciar para actualizar**. Si no se pulsa, se instala al cerrar la app.

## Desarrollo

```bash
npm install
npm start      # abrir la app
npm test       # sesiones separadas y guardadas
npm run dist   # crear el instalador en dist/
```

Cada cambio en `main` se prueba en Windows. Para publicar una versión, cambia `version` en `package.json`, sube el cambio y pulsa **Run workflow** en Actions → Probar y publicar. El repositorio debe ser público para que la app pueda descargar las actualizaciones.
