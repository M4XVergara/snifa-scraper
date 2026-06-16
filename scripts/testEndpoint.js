const axios = require('axios');
(async () => {
  try {
    const url = 'https://snifa.sma.gob.cl/Sancionatorio/ObtenerResultadosGrid';
    const payload = new URLSearchParams();
    payload.append('draw', '1');
    payload.append('start', '0');
    payload.append('length', '100');
    payload.append('nombre', '');
    payload.append('categoria', '');
    payload.append('expediente', '');
    payload.append('ddlRegion', '');
    payload.append('ddlComuna', '');
    payload.append('sort', '');

    const res = await axios.post(url, payload.toString(), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });
    console.log('status', res.status);
    console.log('keys', Object.keys(res.data));
    console.log(JSON.stringify(res.data, null, 2).substring(0, 1200));
  } catch (e) {
    console.error('ERR', e.response ? `${e.response.status} ${e.response.statusText}` : e.message);
    if (e.response) {
      console.error(typeof e.response.data === 'string' ? e.response.data.substring(0, 1000) : JSON.stringify(e.response.data).substring(0, 1000));
    }
  }
})();
