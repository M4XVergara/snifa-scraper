import * as fs from 'fs';
import * as path from 'path';
import * as cheerio from 'cheerio';
import { requestWithRetry, delay } from './client';
import { parsearFicha, parsearFichaMetadata } from './parser';

// Endpoint real usado por DataTables para el grid de resultados
const DATA_API_URL = 'https://snifa.sma.gob.cl/Sancionatorio/ObtenerResultadosGrid';
const DOWNLOAD_DIR = path.join(__dirname, '../downloads');
const PAGE_SIZE = 100;

if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR);

interface FallaLog {
  url: string;
  expedienteRol: string;
  error: string;
}

function getCliOption(flag: string): string | undefined {
  const arg = process.argv.find((value) => value.startsWith(flag));
  return arg ? arg.split('=')[1] : undefined;
}

const fallasRegistradas: FallaLog[] = [];

async function descargarPDF(url: string, outputPath: string): Promise<void> {
const stream = await requestWithRetry(url, 'GET', null, 'stream');
const writer = fs.createWriteStream(outputPath);

return new Promise((resolve, reject) => {
    stream.pipe(writer);
    writer.on('finish', resolve);
    writer.on('error', reject);
});
}

async function procesarExpediente(expediente: any) {
  // Acoplamos la URL de la ficha usando el ID interno que devuelve el JSON
const urlFicha = `https://snifa.sma.gob.cl/Sancionatorio/Ficha/${expediente.Id}`;
console.log(`\n🔎 Analizando Expediente: ${expediente.Expediente} (ID: ${expediente.Id})`);

const folderName = `${expediente.Expediente.replace(/[/\\?%*:|"<>]/g, '-')}-${expediente.Region.substring(0, 20)}`;
const expedienteDir = path.join(DOWNLOAD_DIR, folderName);
if (!fs.existsSync(expedienteDir)) fs.mkdirSync(expedienteDir);

  try {
    const htmlFicha = await requestWithRetry(urlFicha, 'GET');
    const fichaMetadata = parsearFichaMetadata(htmlFicha);
    const documentos = parsearFicha(htmlFicha);

  const metadata = {
    sourceRow: expediente,
    ficha: fichaMetadata,
    urlFicha
  };

  fs.writeFileSync(path.join(expedienteDir, 'metadata.json'), JSON.stringify(metadata, null, 2));

  console.log(`📁 Documentos encontrados en ficha: ${documentos.length}`);

  if (documentos.length === 0) {
    console.warn('   ⚠️ No se encontraron documentos PDF en esta ficha.');
  }

  for (const doc of documentos) {
    const docNameParts = [doc.nombre, doc.tipo, doc.fecha].filter(Boolean);
    const safeDocName = docNameParts.join(' - ').replace(/[/\\?%*:|"<>]/g, '-').slice(0, 180);
    const pdfPath = path.join(expedienteDir, `${safeDocName}.pdf`);

    try {
      console.log(`   📥 Descargando: ${doc.nombre} (${doc.tipo}${doc.fecha ? ` - ${doc.fecha}` : ''})`);
      await descargarPDF(doc.urlDescarga, pdfPath);
      await delay(1500);
    } catch (err: any) {
      console.error(`   ❌ Error al descargar documento: ${doc.nombre}`);
      fallasRegistradas.push({ url: doc.urlDescarga, expedienteRol: expediente.Expediente, error: err.message });
    }
  }
} catch (error: any) {
  console.error(`❌ No se pudo procesar la ficha ${expediente.Expediente}: ${error.message}`);
}
}

function extraerTextoHTML(html: string): string {
  return cheerio.load(html).text().replace(/\s+/g, ' ').trim();
}

function normalizarRowData(row: any[]): { Expediente: string; Id: string; Region: string } {
  const expediente = String(row[1] || '').trim();
  const region = extraerTextoHTML(String(row[5] || ''));
  const detalleHTML = String(row[7] || '');
  const fichaMatch = detalleHTML.match(/href=['"]([^'"]+)['"]/) || [];
  const fichaHref = fichaMatch[1] || '';
  const idMatch = fichaHref.match(/\/Sancionatorio\/Ficha\/(\d+)/);
  return {
    Expediente: expediente,
    Id: idMatch ? idMatch[1] : expediente,
    Region: region || 'Desconocida'
  };
}

async function fetchExpedientesPagina(start: number, length: number) {
  const params = new URLSearchParams();
  params.append('draw', '1');
  params.append('start', String(start));
  params.append('length', String(length));
  params.append('nombre', '');
  params.append('categoria', '');
  params.append('expediente', '');
  params.append('ddlRegion', '');
  params.append('ddlComuna', '');
  params.append('sort', '');

  const respuestaJson = await requestWithRetry(DATA_API_URL, 'POST', params.toString(), 'json');
  const rows = Array.isArray(respuestaJson.data)
    ? respuestaJson.data
    : Array.isArray(respuestaJson.aaData)
      ? respuestaJson.aaData
      : [];
  const expedientes = rows.map((row: any[]) => normalizarRowData(row));
  const recordsTotal = Number(respuestaJson.recordsTotal ?? respuestaJson.recordsFiltered ?? expedientes.length);
  const recordsFiltered = Number(respuestaJson.recordsFiltered ?? recordsTotal);

  return { expedientes, recordsTotal, recordsFiltered };
}

async function main() {
  const maxPages = Number(getCliOption('--max-pages') || '0');
  const maxExpedientes = Number(getCliOption('--max-expedientes') || '0');
  const useMaxPages = maxPages > 0;
  const useMaxExpedientes = maxExpedientes > 0;

  console.log('🚀 Iniciando Scraper SNIFA optimizado vía API de Datos...');
  if (useMaxPages) {
    console.log(`⚙️ Límite de páginas habilitado: ${maxPages}`);
  }
  if (useMaxExpedientes) {
    console.log(`⚙️ Límite de expedientes habilitado: ${maxExpedientes}`);
  }

  try {
    console.log('📡 Solicitando registros directo al backend de SNIFA...');
    const primeraPagina = await fetchExpedientesPagina(0, PAGE_SIZE);

    if (primeraPagina.expedientes.length === 0) {
      throw new Error('No se obtuvieron expedientes en la primera página; revisar el flujo o el endpoint.');
    }

    console.log(`📈 Total estimado: ${primeraPagina.recordsFiltered} expedientes.`);
    console.log(`📦 Página 1: ${primeraPagina.expedientes.length} expedientes.`);

    let totalProcesados = 0;
    let paginaActual = 1;
    let start = PAGE_SIZE;

    for (const expediente of primeraPagina.expedientes) {
      if (useMaxExpedientes && totalProcesados >= maxExpedientes) {
        break;
      }

      await procesarExpediente(expediente);
      totalProcesados += 1;
      await delay(1500);
    }

    while (
      start < primeraPagina.recordsFiltered &&
      (!useMaxPages || paginaActual + 1 <= maxPages) &&
      (!useMaxExpedientes || totalProcesados < maxExpedientes)
    ) {
      paginaActual += 1;
      console.log(`📡 Solicitando página adicional: start=${start}, length=${PAGE_SIZE} (página ${paginaActual})`);
      const pagina = await fetchExpedientesPagina(start, PAGE_SIZE);
      console.log(`📦 Página procesada: ${pagina.expedientes.length} expedientes.`);

      for (const expediente of pagina.expedientes) {
        if (useMaxExpedientes && totalProcesados >= maxExpedientes) {
          break;
        }

        await procesarExpediente(expediente);
        totalProcesados += 1;
        await delay(1500);
      }

      start += PAGE_SIZE;
      await delay(2500);
    }

    console.log(`\n✅ Total de expedientes procesados: ${totalProcesados}`);
  } catch (error: any) {
    console.error(`🚨 Fallo crítico en el bucle principal: ${error.message}`);
    if (error.response) {
      console.error(`   ▶ URL: ${DATA_API_URL}`);
      console.error(`   ▶ Status: ${error.response.status}`);
    }
  } finally {
    if (fallasRegistradas.length > 0) {
      fs.writeFileSync(path.join(DOWNLOAD_DIR, 'fallas.json'), JSON.stringify(fallasRegistradas, null, 2));
      console.log(`\n⚠️ Ejecución finalizada con incidencias en 'downloads/fallas.json'`);
    } else {
      console.log('\n🏁 Ejecución completada exitosamente.');
    }
  }
}

main();