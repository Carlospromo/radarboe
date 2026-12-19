// boe.js
// Acceso a la API de datos abiertos del BOE y filtrado por palabras clave.
// Documentación de la API: https://www.boe.es/datosabiertos/api/api.php

const URL_SUMARIO = 'https://www.boe.es/datosabiertos/api/boe/sumario/';

// Caché en memoria de los sumarios ya descargados (se pierde al reiniciar,
// no es una base de datos). Clave: 'AAAAMMDD'. Valor: { hora, items }.
const cache = new Map();
const VIDA_CACHE_MS = 30 * 60 * 1000; // 30 minutos para el día de hoy

// La API a veces devuelve un objeto suelto y a veces una lista.
// Esta función lo convierte siempre en lista.
function comoLista(valor) {
  if (valor === undefined || valor === null) return [];
  return Array.isArray(valor) ? valor : [valor];
}

// Quita tildes y pasa a minúsculas para comparar sin distinguir
// "Educación" de "educacion".
function normalizar(texto) {
  return String(texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

// Convierte el texto del formulario ("vivienda, alquiler") en una lista
// limpia de palabras clave, sin vacíos ni repetidas.
function leerPalabras(texto) {
  const lista = String(texto || '')
    .split(/[,;\n]/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0);
  return [...new Set(lista)].slice(0, 30); // límite razonable
}

// Recorre el JSON del sumario y devuelve una lista plana de disposiciones:
// { id, titulo, departamento, seccion, codigoSeccion, url, pdf }
function extraerDisposiciones(sumario) {
  const resultado = [];
  for (const diario of comoLista(sumario.diario)) {
    for (const seccion of comoLista(diario.seccion)) {
      for (const dep of comoLista(seccion.departamento)) {
        // Los items pueden colgar del departamento directamente
        // o de un "epígrafe" dentro del departamento.
        const items = [...comoLista(dep.item)];
        for (const epigrafe of comoLista(dep.epigrafe)) {
          items.push(...comoLista(epigrafe.item));
        }
        for (const item of items) {
          resultado.push({
            id: item.identificador,
            titulo: item.titulo,
            departamento: dep.nombre,
            seccion: seccion.nombre,
            codigoSeccion: seccion.codigo, // '1', '2A', '2B', '3', '4', '5A', '5B'
            url: item.url_html,
            pdf: item.url_pdf && item.url_pdf.texto,
          });
        }
      }
    }
  }
  return resultado;
}

// Descarga el sumario de una fecha ('AAAAMMDD').
// Devuelve la lista de disposiciones, o null si ese día no hay BOE
// (domingos o fechas futuras).
async function obtenerSumario(fecha, esHoy) {
  const guardado = cache.get(fecha);
  // Los días pasados no cambian; el de hoy se refresca cada cierto tiempo.
  if (guardado && (!esHoy || Date.now() - guardado.hora < VIDA_CACHE_MS)) {
    return guardado.items;
  }

  const respuesta = await fetch(URL_SUMARIO + fecha, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });

  let items;
  if (respuesta.status === 404) {
    items = null; // no hay BOE ese día
  } else if (!respuesta.ok) {
    throw new Error('El BOE respondió con el código ' + respuesta.status);
  } else {
    const json = await respuesta.json();
    items = extraerDisposiciones(json.data.sumario);
  }

  // No guardamos "sin BOE" para hoy: puede que aún no se haya publicado.
  if (items !== null || !esHoy) cache.set(fecha, { hora: Date.now(), items });
  return items;
}

// Devuelve las disposiciones cuyo título contiene alguna palabra clave,
// indicando qué palabras ha encontrado en cada una.
function filtrar(disposiciones, palabras) {
  const claves = palabras.map((p) => ({ original: p, norm: normalizar(p) }));
  const coincidencias = [];
  for (const d of disposiciones) {
    const titulo = normalizar(d.titulo);
    const encontradas = claves.filter((c) => titulo.includes(c.norm)).map((c) => c.original);
    if (encontradas.length > 0) coincidencias.push({ ...d, palabras: encontradas });
  }
  return coincidencias;
}

// Fecha de hoy en Madrid (el servidor puede estar en otra zona horaria).
// Devuelve un objeto Date a mediodía UTC de ese día, cómodo para restar días.
function hoyEnMadrid() {
  const texto = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date()); // "2026-12-19"
  return new Date(texto + 'T12:00:00Z');
}

// Date -> 'AAAAMMDD'
function aClave(fecha) {
  return fecha.toISOString().slice(0, 10).replace(/-/g, '');
}

// Date -> '2026-12-19'
function aISO(fecha) {
  return fecha.toISOString().slice(0, 10);
}

function restarDias(fecha, n) {
  return new Date(fecha.getTime() - n * 24 * 60 * 60 * 1000);
}

// Función 1: radar del día.
// Si hoy no hay BOE (por ejemplo, domingo), usa el último publicado.
async function buscarHoy(palabras) {
  const hoy = hoyEnMadrid();
  for (let i = 0; i < 7; i++) {
    const dia = restarDias(hoy, i);
    const items = await obtenerSumario(aClave(dia), i === 0);
    if (items) {
      return {
        fecha: aISO(dia),
        esHoy: i === 0,
        total: items.length,
        resultados: filtrar(items, palabras).map((r) => ({ ...r, fecha: aISO(dia) })),
      };
    }
  }
  return { fecha: null, esHoy: false, total: 0, resultados: [] };
}

// Función 2: últimos 7 días (hoy incluido), del más reciente al más antiguo.
async function buscarSemana(palabras) {
  const hoy = hoyEnMadrid();
  const dias = [];
  for (let i = 0; i < 7; i++) dias.push(restarDias(hoy, i));

  // Descargamos los 7 días a la vez para ir más rápido.
  const sumarios = await Promise.all(dias.map((d, i) => obtenerSumario(aClave(d), i === 0)));

  const resultados = [];
  let total = 0;
  const publicados = [];
  sumarios.forEach((items, i) => {
    if (!items) return;
    const fecha = aISO(dias[i]);
    publicados.push(fecha);
    total += items.length;
    for (const r of filtrar(items, palabras)) resultados.push({ ...r, fecha });
  });
  return { desde: aISO(dias[6]), hasta: aISO(dias[0]), publicados, total, resultados };
}

module.exports = {
  comoLista,
  normalizar,
  leerPalabras,
  extraerDisposiciones,
  filtrar,
  buscarHoy,
  buscarSemana,
};
