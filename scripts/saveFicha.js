const fs = require('fs');
const axios = require('axios');
(async () => {
  try {
    const url = 'https://snifa.sma.gob.cl/Sancionatorio/Ficha/4520';
    const res = await axios.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    fs.writeFileSync('downloads/ficha_4520.html', res.data, 'utf8');
    console.log('Guardado downloads/ficha_4520.html');
  } catch (e) {
    console.error(e.response ? e.response.status : e.message);
  }
})();
