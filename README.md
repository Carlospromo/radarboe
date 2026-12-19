# Radar BOE

Herramienta web para el gabinete de comunicación: cada mañana dice si el
Boletín Oficial del Estado publica algo que nos afecta.

## Qué hace

1. **Radar del día**: busca las palabras clave en el título de las disposiciones
   del sumario de hoy y las muestra agrupadas por departamento, con enlace al
   documento oficial (y al PDF). Si hoy no hay BOE (domingo, o aún no se ha
   publicado), muestra el último publicado y lo indica.
2. **Últimos 7 días**: la misma búsqueda sobre la semana, con la fecha de cada disposición.
3. **Aviso**: el botón «Copiar aviso para correo» copia un resumen en texto
   (títulos y enlaces, agrupados por departamento) listo para pegar en un correo.

4. **Filtro por secciones**: casillas para elegir qué secciones del BOE mirar.
   Por defecto se muestran *Normas* (I), *Nombramientos* (II.A) y *Otras
   disposiciones* (III); quedan fuera *Oposiciones* (II.B), *Justicia* (IV),
   *Licitaciones* (V.A) y *Anuncios* (V.B), que suelen ser ruido. El filtro es
   inmediato y la página avisa de cuántas coincidencias quedan en secciones no
   marcadas, para que nada pase desapercibido. El aviso para correo indica la
   sección de cada disposición.

La búsqueda no distingue mayúsculas ni tildes («subvencion» encuentra «subvención»)
y busca el texto dentro del título («vivienda» también encuentra «viviendas»).

Las palabras clave y las secciones se recuerdan en el navegador y quedan en la dirección de la
página, así que se puede guardar en favoritos, por ejemplo:
`https://tu-app.up.railway.app/?palabras=vivienda,alquiler&secciones=1,2A,3`

## Qué no hace

No hay usuarios, ni base de datos, ni envío de correos. Los sumarios se guardan
solo en memoria durante un rato para no repetir consultas al BOE.

## Cómo funciona

- `server.js`: servidor web mínimo (Node.js, sin dependencias externas).
- `boe.js`: consulta la [API de datos abiertos del BOE](https://www.boe.es/datosabiertos/api/api.php)
  (`/datosabiertos/api/boe/sumario/AAAAMMDD`) y filtra por palabras clave.
- `public/`: la página (HTML, CSS y JavaScript), pensada para el móvil.
- `test/`: pruebas del filtrado con un sumario real guardado.

## Uso en local

Requiere Node.js 20 o superior.

```bash
npm start
```

Abre http://localhost:3000. Para pasar las pruebas: `npm test`.

## Despliegue en Railway

1. En Railway: *New Project → Deploy from GitHub repo* y elige este repositorio.
2. Railway detecta Node.js y ejecuta `npm start`. No hace falta configurar
   variables: el puerto lo pone Railway en `PORT`.
3. En *Settings → Networking* pulsa *Generate Domain* para tener la dirección pública.
4. Opcional: en *Settings → Healthcheck* pon la ruta `/salud`.

Cada `push` a la rama conectada vuelve a desplegar la aplicación.
