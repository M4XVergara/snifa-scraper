import * as cheerio from 'cheerio';

export interface ExpedienteMetadata {
  rol: string;
  nombre: string;
  region: string;
  estado: string;
  urlFicha: string;
}

export interface DocumentoExpediente {
  nombre: string;
  tipo: string;
  fecha: string;
  urlDescarga: string;
}

export interface FichaMetadata {
  expediente: string;
  fechaInicio: string;
  fechaTermino: string;
  estado: string;
  unidadFiscalizable: string;
  titular: string;
}

/**
 * Parsea el listado de resultados mapeando los data-labels exactos del HTML real de SNIFA
 */
export function parsearListado(html: string): ExpedienteMetadata[] {
const $ = cheerio.load(html);
const expedientes: ExpedienteMetadata[] = [];

  // Apuntamos a las filas del cuerpo de la tabla identificada: #myTable
$('table#myTable tbody tr').each((_, element) => {
    const row = $(element);

    // Ignorar filas de control o vacías que genera DataTables
    if (row.hasClass('dataTables_empty') || row.find('td').length < 4) {
    return;
    }

    // Extracción limpia usando selectores semánticos basados en tus data-labels
    const rol = row.find('td[data-label="Expediente"]').text().trim();
    const nombre = row.find('td[data-label="Nombre o Razón Social"]').text().replace(/\s+/g, ' ').trim();
    const region = row.find('td[data-label="Región"]').text().trim();
    const estado = row.find('td[data-label="Estado"]').text().trim();
    
    // El enlace de la ficha está dentro de la celda de Detalle
    const linkDetalle = row.find('td[data-label="Detalle"] a').attr('href') || '';

    if (rol && linkDetalle) {
    expedientes.push({
        rol,
        nombre,
        region,
        estado,
        urlFicha: linkDetalle.startsWith('http') ? linkDetalle : `https://snifa.sma.gob.cl${linkDetalle}`
    });
    }
});

return expedientes;
}

/**
 * Parsea la ficha interna del expediente para extraer los PDFs adjuntos
 */
export function parsearFicha(html: string): DocumentoExpediente[] {
const $ = cheerio.load(html);
const documentos: DocumentoExpediente[] = [];

  $('#documentos table tbody tr').each((_, element) => {
    const row = $(element);
    const nombre = row.find('td[data-label="Nombre Documento"]').text().replace(/\s+/g, ' ').trim();
    const tipo = row.find('td[data-label="Tipo Documento"]').text().replace(/\s+/g, ' ').trim();
    const fecha = row.find('td[data-label="Fecha"]').text().replace(/\s+/g, ' ').trim();
    const link = row.find('a[href*="/General/Descargar/"], a[href*="/Download/"], a[href*="/Descargar/"]').first();
    
    if (link.length > 0) {
      const urlRelativa = link.attr('href') || '';

      if (urlRelativa) {
        documentos.push({
          nombre: nombre || link.text().replace(/\s+/g, ' ').trim() || 'Documento_Sancionatorio',
          tipo: tipo || 'Documento',
          fecha: fecha || '',
          urlDescarga: urlRelativa.startsWith('http') ? urlRelativa : `https://snifa.sma.gob.cl${urlRelativa}`
        });
      }
    }
  });

return documentos;
}

/**
 * Extrae metadata relevante de la ficha del expediente.
 */
export function parsearFichaMetadata(html: string): FichaMetadata {
  const $ = cheerio.load(html);
  const panel = $('div.panel-expediente1').first();
  const expediente = panel.find('h3').text().replace(/^Expediente:\s*/i, '').trim();

  let fechaInicio = '';
  let fechaTermino = '';
  let estado = '';

  panel.find('h4').each((_, element) => {
    const text = $(element).text().replace(/\s+/g, ' ').trim();

    if (/Fecha Inicio/i.test(text)) {
      fechaInicio = text.replace(/.*Fecha Inicio\s*[:：]?\s*/i, '').trim();
    }
    if (/Fecha T[ée]rmino/i.test(text)) {
      fechaTermino = text.replace(/.*Fecha T[ée]rmino\s*[:：]?\s*/i, '').trim();
    }
    if (/Estado/i.test(text)) {
      estado = text.replace(/.*Estado\s*[:：]?\s*/i, '').trim();
    }
  });

  let unidadFiscalizable = '';
  let titular = '';

  $('.panel-u-f .box-unidad-fiscalizable').each((_, element) => {
    const heading = $(element).find('h4').text().trim();
    const text = $(element).find('ul li').text().replace(/\s+/g, ' ').trim();

    if (/Unidad fiscalizable/i.test(heading)) {
      unidadFiscalizable = text;
    }
    if (/Titular/i.test(heading)) {
      titular = text;
    }
  });

  return {
    expediente,
    fechaInicio,
    fechaTermino,
    estado,
    unidadFiscalizable,
    titular
  };
}