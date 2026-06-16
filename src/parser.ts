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