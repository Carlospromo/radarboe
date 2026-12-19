// server.js
// Servidor web mínimo, sin dependencias externas.
// - Sirve la página (carpeta "public").
// - Expone /api/buscar?palabras=...&periodo=hoy|semana, que consulta el BOE.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { leerPalabras, buscarHoy, buscarSemana } = require('./boe');

const PUERTO = process.env.PORT || 3000; // Railway define PORT
const CARPETA_PUBLICA = path.join(__dirname, 'public');

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

// Envía una respuesta JSON.
function enviarJSON(res, codigo, datos) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(datos));
}

// Atiende la búsqueda en el BOE.
async function atenderBusqueda(url, res) {
  const palabras = leerPalabras(url.searchParams.get('palabras'));
  const periodo = url.searchParams.get('periodo') === 'semana' ? 'semana' : 'hoy';

  if (palabras.length === 0) {
    return enviarJSON(res, 400, { error: 'Escribe al menos una palabra clave.' });
  }

  try {
    const datos = periodo === 'semana' ? await buscarSemana(palabras) : await buscarHoy(palabras);
    enviarJSON(res, 200, { periodo, palabras, ...datos });
  } catch (err) {
    console.error('Error consultando el BOE:', err.message);
    enviarJSON(res, 502, { error: 'No se ha podido consultar el BOE. Inténtalo de nuevo en unos minutos.' });
  }
}

// Sirve un fichero estático de la carpeta "public".
function servirFichero(url, res) {
  const ruta = url.pathname === '/' ? '/index.html' : url.pathname;
  const fichero = path.join(CARPETA_PUBLICA, path.normalize(ruta));

  // Seguridad: no permitir salir de la carpeta pública (../../).
  if (!fichero.startsWith(CARPETA_PUBLICA + path.sep)) {
    res.writeHead(403);
    return res.end('Prohibido');
  }

  fs.readFile(fichero, (err, contenido) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('No encontrado');
    }
    const tipo = TIPOS[path.extname(fichero)] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': tipo });
    res.end(contenido);
  });
}

const servidor = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (req.method !== 'GET') {
    res.writeHead(405);
    return res.end();
  }
  if (url.pathname === '/api/buscar') return atenderBusqueda(url, res);
  if (url.pathname === '/salud') return enviarJSON(res, 200, { ok: true }); // para Railway
  servirFichero(url, res);
});

servidor.listen(PUERTO, () => {
  console.log(`Radar BOE escuchando en http://localhost:${PUERTO}`);
});
