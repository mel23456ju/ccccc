var fetch = require('node-fetch');

var BASE = 'https://ajudaaibrasil.com/';

module.exports = async function(req, res) {
  var p = req.query.p;
  if (!p || !/^hls\//.test(p)) {
    res.status(400).json({ error: 'invalid path' });
    return;
  }

  try {
    var url = BASE + p;
    var resp = await fetch(url);
    if (!resp.ok) {
      res.status(resp.status).end();
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    if (p.endsWith('.m3u8')) {
      var text = await resp.text();
      text = text.replace(/^(kaua[^\n]+\.(?:m3u8|ts))/gm, function(match) {
        return '/api/vsl-proxy?p=hls/kaua/' + match;
      });
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.send(text);
    } else if (p.endsWith('.ts')) {
      var buf = await resp.buffer();
      res.setHeader('Content-Type', 'video/mp2t');
      res.send(buf);
    } else {
      res.status(400).end();
    }
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
};
