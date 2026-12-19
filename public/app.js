// app.js
// Lógica de la página: lanza la búsqueda, pinta los resultados agrupados
// por departamento y prepara el aviso para copiar en un correo.

const formulario = document.getElementById('formulario');
const campoPalabras = document.getElementById('palabras');
const botonBuscar = document.getElementById('boton-buscar');
const estado = document.getElementById('estado');
const zonaAviso = document.getElementById('zona-aviso');
const botonCopiar = document.getElementById('boton-copiar');
const copiado = document.getElementById('copiado');
const contenedor = document.getElementById('resultados');

// Último resultado recibido, para construir el aviso.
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

// Pinta los resultados en la página.
function pintar(datos) {
  contenedor.innerHTML = '';
  const conFecha = datos.periodo === 'semana';

  for (const [departamento, lista] of agruparPorDepartamento(datos.resultados)) {
    const bloque = crear('section', '', 'departamento');
    bloque.appendChild(crear('h2', departamento));
    const ul = document.createElement('ul');

    for (const d of lista) {
      const li = document.createElement('li');

      // Título enlazado al documento oficial
      const enlace = crear('a', d.titulo);
      enlace.href = d.url;
      enlace.target = '_blank';
      enlace.rel = 'noopener';
      li.appendChild(enlace);

      // Línea de detalles: fecha (en 7 días), identificador, PDF y palabras encontradas
      const meta = crear('div', '', 'meta');
      const partes = [];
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

// Texto de cabecera que describe qué se ha buscado.
function describirPeriodo(datos) {
  if (datos.periodo === 'semana') {
    return `Últimos 7 días (${fechaES(datos.desde)} – ${fechaES(datos.hasta)})`;
  }
  return `BOE del ${fechaES(datos.fecha)}`;
}

// Función 3: resumen en texto plano, listo para pegar en un correo.
function construirAviso(datos) {
  const lineas = [];
  lineas.push(`Radar BOE · ${describirPeriodo(datos)}`);
  lineas.push(`Palabras clave: ${datos.palabras.join(', ')}`);
  lineas.push('');

  if (datos.resultados.length === 0) {
    lineas.push('No se han publicado disposiciones que contengan estas palabras clave.');
    return lineas.join('\n');
  }

  const n = datos.resultados.length;
  lineas.push(`${n} ${n === 1 ? 'disposición encontrada' : 'disposiciones encontradas'}:`);
  for (const [departamento, lista] of agruparPorDepartamento(datos.resultados)) {
    lineas.push('');
    lineas.push(departamento);
    for (const d of lista) {
      const fecha = datos.periodo === 'semana' ? `[${fechaES(d.fecha)}] ` : '';
      lineas.push(`- ${fecha}${d.titulo}`);
      lineas.push(`  ${d.url}`);
    }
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
async function buscar() {
  const palabras = campoPalabras.value.trim();
  const periodo = formulario.periodo.value;
  if (!palabras) return;

  // Recordamos las palabras en este navegador y en la dirección de la página,
  // para poder guardarla en favoritos y abrirla cada mañana.
  localStorage.setItem('radarboe-palabras', palabras);
  const params = new URLSearchParams({ palabras, periodo });
  history.replaceState(null, '', '?' + params);

  botonBuscar.disabled = true;
  estado.className = '';
  estado.textContent = periodo === 'semana'
    ? 'Consultando los sumarios de los últimos 7 días…'
    : 'Consultando el sumario del BOE…';
  zonaAviso.hidden = true;
  copiado.textContent = '';
  contenedor.innerHTML = '';

  try {
    const respuesta = await fetch('/api/buscar?' + params);
    const datos = await respuesta.json();
    if (!respuesta.ok) throw new Error(datos.error || 'Error desconocido');

    ultimo = datos;
    const n = datos.resultados.length;
    let texto;
    if (datos.periodo === 'hoy' && !datos.fecha) {
      texto = 'No se ha encontrado ningún BOE publicado en los últimos días.';
    } else {
      texto = `${describirPeriodo(datos)}: ${n} de ${datos.total} disposiciones contienen tus palabras clave.`;
      if (datos.periodo === 'hoy' && !datos.esHoy) {
        texto = 'Hoy no hay BOE (o aún no se ha publicado). Se muestra el último. ' + texto;
      }
    }
    estado.textContent = texto;
    pintar(datos);
    zonaAviso.hidden = false;
  } catch (err) {
    estado.className = 'error';
    estado.textContent = err.message;
  } finally {
    botonBuscar.disabled = false;
  }
}

formulario.addEventListener('submit', (e) => {
  e.preventDefault();
  buscar();
});

// Al cambiar de periodo, repetimos la búsqueda si ya hay palabras.
for (const radio of formulario.periodo) {
  radio.addEventListener('change', () => {
    if (campoPalabras.value.trim()) buscar();
  });
}

botonCopiar.addEventListener('click', async () => {
  if (!ultimo) return;
  await copiarTexto(construirAviso(ultimo));
  copiado.textContent = 'Aviso copiado. Pégalo en un correo.';
});

// Al abrir la página: recuperar palabras (de la dirección o del navegador)
// y buscar automáticamente.
(function iniciar() {
  const params = new URLSearchParams(location.search);
  const palabras = params.get('palabras') || localStorage.getItem('radarboe-palabras') || '';
  if (params.get('periodo') === 'semana') formulario.periodo.value = 'semana';
  campoPalabras.value = palabras;
  if (palabras) buscar();
})();
