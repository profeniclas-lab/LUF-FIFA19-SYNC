# LUF-FIFA19-SYNC 0.2

Conversor local para disputar en FIFA 19 (amistosos) las temporadas de Liga Universal de Fútbol. No modifica el juego ni el repositorio LUF, no envía las bases de datos a GitHub y no construye archivos Squad binarios.

## Primer uso
1. Hacé una copia del Squad que ya funciona. En Revolution DB Master 19 exportá sus tablas **players**, **teamplayerlinks** y **teams** a TXT. La versión homologada contiene 26.000, 27.000 y 814 filas respectivamente, incluyendo rellenos. Se validan los encabezados y rangos enteros con los metadatos XML proporcionados.
2. En LUF exportá **LUF_players_export.tsv** (`playerid, teamid, overallrating, position1, position2`, separados por tabuladores) y **LUF_teams_export.tsv** (`teamid, teamname, overallrating`). El export antiguo de dos columnas y el listado de clubes con `id_club_fifa` también se aceptan.
3. Seleccioná los archivos y analizá. Podés guardar la base original y la referencia de atributos en IndexedDB, de forma local en tu navegador. Si importás una nueva base FIFA, conservá la referencia estable de los mismos jugadores, salvo que realmente quieras empezar otra.
4. Si hay clubes con más de 33 futbolistas, por defecto se bloquea la exportación. Si autorizás explícitamente liberar excedentes, se eligen los de menor overall (solo jugadores identificados por LUF, conservando al último portero). El informe registra todas las diferencias. No se inventan refuerzos.
5. Descargá el ZIP, extraé IMPORTAR e importá cada tabla en su tabla correspondiente del editor. Conservá los nombres y el resto de las tablas del Squad. Los préstamos deben estar vacíos para evitar incoherencias. Guardá como un Squad nuevo y probalo dentro de FIFA, primero en amistoso.
6. Solo después de comprobar ese Squad, pulsá **Guardar resultado tras probar en FIFA**. La próxima vez únicamente necesitás las dos exportaciones LUF. Hacé respaldos ZIP de la base y la referencia; el almacenamiento local puede perderse si borrás datos del navegador.

## Reglas
- Los vínculos de selecciones y otros equipos ajenos al listado de LUF permanecen intactos. Los jugadores libres usan teamid 111592. No se crean ni eliminan filas, ni se cambian IDs o campos de identidad.
- Posiciones LUF: POR, DFC, LI, LD, MC, MI, MD, MCO, DC. Mantiene posición FIFA desplazada en la tercera plaza y otras posiciones originales si caben. Si LUF no da secundaria, conserva la segunda original cuando es distinta y válida.
- El motor usa ponderaciones de FIFA 19 por posición, valores 1–99 y modifier de −5 a +5. Ajusta desde la referencia fija; si la base personalizada no coincide con la fórmula, calibra el modifier dentro del rango y registra los casos. El overall LUF se redondea al entero más próximo. Si cambia la posición principal, recalcula atributos para conservar el overall aunque la opción de importación de overall esté desactivada. Los jugadores sin cambios de overall ni posición principal mantienen sus atributos actuales.
- Reconstruye el once con las mismas plazas originales mediante asignación óptima, reordena suplentes, elimina dorsales duplicados y valida roles. Se exige un mínimo de 18 futbolistas y portero por club y un máximo de 33. No altera tácticas, presupuestos, contratos, edad, potencial, apariencias ni préstamos.
- Overall de club opcional: promedio entero inferior de los 16 mejores jugadores. Es una estimación, no una fórmula de EA confirmada. Los ratings de ataque, medio y defensa se conservan. El overall de LUF de clubes sirve como comparación, no como sustitución directa.
- UTF-16 LE con BOM, CRLF, misma estructura y orden de filas. Auditoría de jugadores, clubes y advertencias. Los ZIP no se comprimen, para evitar dependencias.

## Pruebas
`node rating-engine.test.cjs`: 300 casos sintéticos del motor.

`node real-test.cjs players.txt teamplayerlinks.txt teams.txt LUF_antiguo.tsv clubes.tsv`: auditoría sobre los archivos privados del proyecto (no incluidos). También simula cambios de overall y posiciones a partir de los jugadores de prueba. El test de excedentes supone la exportación histórica con clubes de 34–35 futbolistas. 
La operación está validada estructuralmente con esas exportaciones, no dentro de FIFA 19. La exportación ampliada real de LUF todavía debe comprobarse.
