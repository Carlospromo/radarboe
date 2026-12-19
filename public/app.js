// app.js
// Lógica de la página: lanza la búsqueda, filtra por secciones del BOE,
// pinta los resultados agrupados por departamento y prepara el aviso
// para copiar en un correo.

const formulario = document.getElementById('formulario');
const campoPalabras = document.getElementById('palabras');
const cajaSecciones = document.getElementById('secciones');
const botonBuscar = document.getElementById('boton-buscar');
const estado = document.getElementById('estado');
const franja = document.getElementById('franja');
const botonCopiar = document.getElementById('boton-copiar');
const copiado = document.getElementById('copiado');
const contenedor = document.getElementById('resultados');
const migasPeriodo = document.getElementById('migas-periodo');

// Escribe un valor en una celda de la franja de datos.
function ponerDato(id, valor) {
  document.getElementById(id).textContent = valor;
}

// Secciones del sumario del BOE. "codigo" es el que da la API.
// Por defecto se muestran las que suelen interesar a un gabinete de
// comunicación; los anuncios, licitaciones, oposiciones y justicia, no.
const SECCIONES = [
  { codigo: '1', nombre: 'Normas', defecto: true },               // I. Disposiciones generales
  { codigo: '2A', nombre: 'Nombramientos', defecto: true },       // II.A Nombramientos y ceses
  { codigo: '2B', nombre: 'Oposiciones', defecto: false },        // II.B Oposiciones y concursos
  { codigo: '3', nombre: 'Otras disposiciones', defecto: true },  // III. Convenios, ayudas…
  { codigo: '4', nombre: 'Justicia', defecto: false },            // IV. Administración de Justicia
  { codigo: '5A', nombre: 'Licitaciones', defecto: false },       // V.A Contratación pública
  { codigo: '5B', nombre: 'Anuncios', defecto: false },           // V.B Otros anuncios oficiales
];

// Nombre corto de una sección a partir de su código.
function nombreSeccion(codigo) {
  const s = SECCIONES.find((x) => x.codigo === codigo);
  return s ? s.nombre : codigo;
}

// Último resultado recibido del servidor (sin filtrar por sección).
let ultimo = null;

// '2026-12-19' -> '19/12/2026'
function fechaES(iso) {
  const [a, m, d] = iso.split('-');
  return `${d}/${m}/${a}`;
}

// Agrupa las disposiciones por departamento, respetando el orden de aparición.
function agruparPorDepartamento(lista) {
  const grupos = new Map();
  for (const d of lista) {
    if (!grupos.has(d.departamento)) grupos.set(d.departamento, []);
    grupos.get(d.departamento).push(d);
  }
  return grupos;
}

// Crea un elemento HTML con texto (textContent evita inyectar HTML).
function crear(etiqueta, texto, clase) {
  const el = document.createElement(etiqueta);
  if (texto) el.textContent = texto;
  if (clase) el.className = clase;
  return el;
}

// ---------- Casillas de secciones ----------

// Crea una casilla por sección, marcando las que se indiquen.
function crearCasillas(marcadas) {
  for (const s of SECCIONES) {
    const label = document.createElement('label');
    const casilla = document.createElement('input');
    casilla.type = 'checkbox';
    casilla.name = 'seccion';
    casilla.value = s.codigo;
    casilla.checked = marcadas.includes(s.codigo);
    label.appendChild(casilla);
    label.appendChild(document.createTextNode(' ' + s.nombre));
    cajaSecciones.appendChild(label);
  }
}

// Códigos de las secciones marcadas, p. ej. ['1', '2A', '3'].
function seccionesElegidas() {
  return [...cajaSecciones.querySelectorAll('input:checked')].map((c) => c.value);
}

// Guarda la elección (palabras, periodo y secciones) en este navegador y en
// la dirección de la página, para poder guardarla en favoritos.
function recordarEleccion() {
  const palabras = campoPalabras.value.trim();
  const secciones = seccionesElegidas().join(',');
  localStorage.setItem('radarboe-palabras', palabras);
  localStorage.setItem('radarboe-secciones', secciones);
  const params = new URLSearchParams({ palabras, periodo: formulario.periodo.value, secciones });
  history.replaceState(null, '', '?' + params);
}

// ---------- Resultados ----------

// Pinta los resultados (ya filtrados) en la página.
function pintar(lista, conFecha) {
  contenedor.innerHTML = '';

  for (const [departamento, grupo] of agruparPorDepartamento(lista)) {
    const bloque = crear('section', '', 'departamento');
    bloque.appendChild(crear('h2', departamento));
    const ul = document.createElement('ul');

    for (const d of grupo) {
      const li = document.createElement('li');

      // Título enlazado al documento oficial
      const enlace = crear('a', d.titulo);
      enlace.href = d.url;
      enlace.target = '_blank';
      enlace.rel = 'noopener';
      li.appendChild(enlace);

      // Línea de detalles: sección, fecha (en 7 días), identificador, PDF y palabras
      const meta = crear('div', '', 'meta');
      meta.appendChild(crear('span', nombreSeccion(d.codigoSeccion), 'etiqueta-seccion'));
      const partes = [''];
      if (conFecha) partes.push(fechaES(d.fecha));
      partes.push(d.id);
      meta.appendChild(document.createTextNode(partes.join(' · ') + ' · '));
      if (d.pdf) {
        const pdf = crear('a', 'PDF');
        pdf.href = d.pdf;
        pdf.target = '_blank';
        pdf.rel = 'noopener';
        meta.appendChild(pdf);
        meta.appendChild(document.createTextNode(' · '));
      }
      meta.appendChild(document.createTextNode('Coincide: ' + d.palabras.join(', ')));
      li.appendChild(meta);

      ul.appendChild(li);
    }
    bloque.appendChild(ul);
    contenedor.appendChild(bloque);
  }
}

// Texto que describe qué periodo se ha buscado.
function describirPeriodo(datos) {
  if (datos.periodo === 'semana') {
    return `Últimos 7 días (${fechaES(datos.desde)} – ${fechaES(datos.hasta)})`;
  }
  return `BOE del ${fechaES(datos.fecha)}`;
}

// Separa los resultados en visibles (secciones marcadas) y ocultos.
function aplicarFiltro(datos) {
  const elegidas = seccionesElegidas();
  const visibles = datos.resultados.filter((d) => elegidas.includes(d.codigoSeccion));
  const ocultos = datos.resultados.length - visibles.length;
  return { visibles, ocultos, elegidas };
}

// Muestra el último resultado aplicando el filtro de secciones.
// Se llama tras cada búsqueda y cada vez que se marca o desmarca una casilla
// (sin volver a consultar el BOE).
function mostrar() {
  if (!ultimo) return;
  const datos = ultimo;
  const { visibles, ocultos, elegidas } = aplicarFiltro(datos);

  // Mensaje solo cuando hay algo que avisar; las cifras van en la franja.
  let texto = '';
  if (datos.periodo === 'hoy' && !datos.fecha) {
    texto = 'No se ha encontrado ningún BOE publicado en los últimos días.';
  } else if (elegidas.length === 0) {
    texto = 'Marca al menos una sección para ver resultados.';
  } else if (visibles.length === 0) {
    texto = 'No hay disposiciones con tus palabras clave en las secciones elegidas.';
  }
  if (datos.periodo === 'hoy' && datos.fecha && !datos.esHoy) {
    texto = `Hoy no hay BOE (o aún no se ha publicado). Se muestra el del ${fechaES(datos.fecha)}. ` + texto;
  }
  estado.className = '';
  estado.textContent = texto;

  // Franja de datos
  ponerDato('dato-periodo', datos.periodo === 'semana'
    ? `${fechaES(datos.desde).slice(0, 5)} – ${fechaES(datos.hasta).slice(0, 5)}`
    : (datos.fecha ? fechaES(datos.fecha) : '—'));
  ponerDato('dato-visibles', visibles.length);
  ponerDato('dato-ocultos', ocultos);
  ponerDato('dato-total', datos.total.toLocaleString('es-ES'));
  franja.hidden = false;

  pintar(visibles, datos.periodo === 'semana');
  copiado.textContent = '';
}

// Función 3: resumen en texto plano, listo para pegar en un correo.
function construirAviso(datos) {
  const { visibles, ocultos, elegidas } = aplicarFiltro(datos);
  const lineas = [];
  lineas.push(`Radar BOE · ${describirPeriodo(datos)}`);
  lineas.push(`Palabras clave: ${datos.palabras.join(', ')}`);
  lineas.push(`Secciones: ${elegidas.map(nombreSeccion).join(', ') || 'ninguna'}`);
  lineas.push('');

  if (visibles.length === 0) {
    lineas.push('No se han publicado disposiciones que contengan estas palabras clave en las secciones elegidas.');
  } else {
    const n = visibles.length;
    lineas.push(`${n} ${n === 1 ? 'disposición encontrada' : 'disposiciones encontradas'}:`);
    for (const [departamento, grupo] of agruparPorDepartamento(visibles)) {
      lineas.push('');
      lineas.push(departamento);
      for (const d of grupo) {
        const fecha = datos.periodo === 'semana' ? `${fechaES(d.fecha)}, ` : '';
        lineas.push(`- [${fecha}${nombreSeccion(d.codigoSeccion)}] ${d.titulo}`);
        lineas.push(`  ${d.url}`);
      }
    }
  }

  if (ocultos > 0) {
    lineas.push('');
    lineas.push(`(Hay ${ocultos} coincidencias más en otras secciones del BOE no incluidas en este aviso.)`);
  }
  return lineas.join('\n');
}

// Copia al portapapeles; si el navegador no lo permite, usa un método antiguo.
async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
}

// Lanza la búsqueda contra nuestro servidor.
// El servidor devuelve todas las secciones; el filtro se aplica aquí.
// Si "bajar" es true, al terminar la página baja hasta los resultados
// (útil en el móvil, donde el formulario ocupa toda la pantalla).
async function buscar(bajar) {
  const palabras = campoPalabras.value.trim();
  const periodo = formulario.periodo.value;
  if (!palabras) return;
  recordarEleccion();

  botonBuscar.disabled = true;
  estado.className = '';
  estado.textContent = periodo === 'semana'
    ? 'Consultando los sumarios de los últimos 7 días…'
    : 'Consultando el sumario del BOE…';
  franja.hidden = true;
  migasPeriodo.textContent = periodo === 'semana' ? 'Últimos 7 días' : 'Radar del día';
  copiado.textContent = '';
  contenedor.innerHTML = '';
  ultimo = null;

  try {
    const respuesta = await fetch('/api/buscar?' + new URLSearchParams({ palabras, periodo }));
    const datos = await respuesta.json();
    if (!respuesta.ok) throw new Error(datos.error || 'Error desconocido');
    ultimo = datos;
    mostrar();
    if (bajar) franja.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    estado.className = 'error';
    estado.textContent = err.message;
  } finally {
    botonBuscar.disabled = false;
  }
}

// ---------- Eventos ----------

formulario.addEventListener('submit', (e) => {
  e.preventDefault();
  buscar(true);
});

// Al cambiar de periodo, repetimos la búsqueda si ya hay palabras.
for (const radio of formulario.periodo) {
  radio.addEventListener('change', () => {
    if (campoPalabras.value.trim()) buscar(true);
  });
}

// Al marcar o desmarcar una sección, solo se vuelve a filtrar (es inmediato).
cajaSecciones.addEventListener('change', () => {
  recordarEleccion();
  mostrar();
});

botonCopiar.addEventListener('click', async () => {
  if (!ultimo) return;
  await copiarTexto(construirAviso(ultimo));
  copiado.textContent = 'Aviso copiado. Pégalo en un correo.';
});

// Al abrir la página: recuperar la elección (de la dirección o del navegador)
// y buscar automáticamente.
(function iniciar() {
  const params = new URLSearchParams(location.search);
  const palabras = params.get('palabras') || localStorage.getItem('radarboe-palabras') || '';

  // Secciones: de la dirección, si no del navegador, si no las de por defecto.
  // (Una cadena vacía es válida: significa "ninguna marcada".)
  let secciones = params.get('secciones');
  if (secciones === null) secciones = localStorage.getItem('radarboe-secciones');
  const marcadas = secciones === null
    ? SECCIONES.filter((s) => s.defecto).map((s) => s.codigo)
    : secciones.split(',');
  crearCasillas(marcadas);

  if (params.get('periodo') === 'semana') {
    formulario.periodo.value = 'semana';
    migasPeriodo.textContent = 'Últimos 7 días';
  }
  campoPalabras.value = palabras;
  if (palabras) buscar();
})();
