# LUF-FIFA19-SYNC

Sincronizador deportivo entre la [Liga Universal de Fútbol (LUF)](https://github.com/profeniclas-lab/LUF-FIFA19) y FIFA 19 para disputar partidos amistosos.

## Versión 0.1 · Importación, transferencias y auditoría

Aplicación web estática, sin backend ni dependencias. Se pueden descargar los archivos generados e importarlos desde Revolution DB Master 19.

### Uso

1. Abrí el archivo index.html en un navegador, o habilitá GitHub Pages (**Settings → Pages → Deploy from a branch → main / root**).
2. Seleccioná los archivos \`playersoriginal.txt\`, \`teamplayerlinks.txt\` y \`teams.txt\` exportados del **mismo Squad**.
3. Importá \`LUF_players_export.tsv\` (o el antiguo \`teamplayerlinks.tsv\` de LUF).
4. Importá **obligatoriamente** \`LUF_teams_export.tsv\` con los IDs de los 651 clubes: evita sobrescribir vínculos de selecciones nacionales.
5. Analizá los cambios y resolvé los conflictos. Cuando la auditoría esté limpia, descargá las tablas TXT.
6. Hacé una copia de seguridad del Squad, importá en DB Master y verificá el juego antes de reemplazar tu Squad habitual.

La aplicación procesa los datos **localmente**; no envía los archivos al repositorio.

### Formatos LUF

\`LUF_players_export.tsv\`: \`playerid\`, \`teamid\`, \`overallrating\`, \`position1\`, \`position2\`. El modo preliminar acepta solamente \`playerid\` y \`teamid\`.

\`LUF_teams_export.tsv\`: \`teamid\`, \`teamname\`, \`overallrating\` (solo es obligatorio \`teamid\`).

- Agentes libres: 111592.
- Posiciones: POR, DFC, LI, LD, MC, MI, MD, MCO, DC.
- Si LUF reemplaza una posición original como SD por DC, el conversor conserva SD como posición complementaria (3 o 4), siempre que haya espacio.
- Exportaciones FIFA: UTF-16 LE con BOM, tabuladas y terminaciones CRLF; mantiene las columnas originales.

### Alcance y límites

**Ya disponible:** importación, cruce por IDs FIFA, transferencias de jugadores identificados sin ambigüedad, cambios de posición, verificación del máximo conservador de 33 por club, protección de selecciones, auditoría y exportación.

**Pendiente:** el motor de atributos/overall, alineaciones y dorsales definitivos, composición del equipo, validación del Squad dentro del juego, ZIP único y respaldos persistentes. Hasta entonces la herramienta no modifica atributos, overall ni líneas de formación de forma automática. Evitá importar en tu Squad principal sin validar en una copia.

**Restricción de seguridad:** si un jugador no tiene exactamente un vínculo identificable dentro de los clubes LUF o agentes libres, el conversor **no inventa** un destino ni elimina datos. Los jugadores faltantes y los clubes con más de 33 se muestran en el informe y bloquean la exportación.

No se publican archivos de jugadores ni recursos con derechos de terceros en este repositorio.
