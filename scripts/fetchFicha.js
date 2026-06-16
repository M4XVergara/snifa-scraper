const axios = require('axios');
(async () => {
  try {
    const url = 'https://snifa.sma.gob.cl/Sancionatorio/Ficha/4520';
    const res = await axios.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    console.log(res.data.slice(0, 4000));
  } catch (e) {
    console.error(e.response ? e.response.status : e.message);
  }
})();
