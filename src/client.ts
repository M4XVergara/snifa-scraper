import axios, { AxiosError } from 'axios';

const MAX_RETRIES = 5;
const INITIAL_DELAY = 2000; // 2 segundos base

export async function delay(ms: number): Promise<void> {
return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function requestWithRetry(
url: string, 
method: 'GET' | 'POST' = 'GET', 
data: any = null, 
responseType: 'text' | 'stream' | 'json' = 'text'
): Promise<any> {
let attempts = 0;

while (attempts < MAX_RETRIES) {
    try {
    const response = await axios({
        url,
        method,
        data,
        responseType,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'application/json,text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          // Importante para que el servidor entienda el envío del formulario POST
          ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {})
        }
    });
    return response.data;
    } catch (error) {
attempts++;
const axiosError = error as AxiosError;

if (axiosError.response?.status === 429 || (axiosError.response?.status && axiosError.response.status >= 500)) {
        // Fórmula de Backoff Exponencial + Jitter aleatorio
        const backoffTime = INITIAL_DELAY * Math.pow(2, attempts) + Math.random() * 1000;
        console.warn(`[⚠️ Alerta] Código ${axiosError.response?.status} en ${url}. Reintento ${attempts}/${MAX_RETRIES} en ${Math.round(backoffTime)}ms`);
        await delay(backoffTime);
    } else {
        // Errores HTTP 404, 403, etc., se lanzan inmediatamente por ser no-recuperables
        throw error;
    }
    }
}
throw new Error(`Máximos reintentos alcanzados de forma consecutiva para: ${url}`);
}