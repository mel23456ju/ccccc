var fetch = require('node-fetch');

var GH_TOKEN = process.env.GH_TOKEN;
var GH_REPO = 'mel23456ju/cc1-data';
var GH_FILE = 'logs.json';
var GH_API = 'https://api.github.com/repos/' + GH_REPO + '/contents/' + GH_FILE;
var GH_HEADERS = { 'Authorization': 'token ' + GH_TOKEN, 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'CC1-Logs' };
var MAX_LOGS = 500;

async function readGH() {
  try {
    var r = await fetch(GH_API, { headers: GH_HEADERS });
    if (r.status === 404) return { data: [], sha: null };
    var j = await r.json();
    var content = Buffer.from(j.content, 'base64').toString('utf8');
    return { data: JSON.parse(content), sha: j.sha };
  } catch(e) {
    return { data: [], sha: null };
  }
}

async function writeGH(data, sha) {
  var body = { message: 'update logs', content: Buffer.from(JSON.stringify(data)).toString('base64') };
  if (sha) body.sha = sha;
  body.committer = { name: 'CC1 Bot', email: 'bot@cc1.app' };
  var r = await fetch(GH_API, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, GH_HEADERS), body: JSON.stringify(body) });
  return r.ok;
}

module.exports = async function handler(req, res) {
  if (req.method === 'POST') {
    var body = req.body || {};
    if (body.action === 'add' && body.entry) {
      body.entry.timestamp = new Date().toISOString();
      console.log('[CC1-LOG]', JSON.stringify(body.entry));
      for (var attempt = 0; attempt < 2; attempt++) {
        try {
          var gh = await readGH();
          var logs = gh.data;
          if (!Array.isArray(logs)) logs = [];
          logs.unshift(body.entry);
          if (logs.length > MAX_LOGS) logs.length = MAX_LOGS;
          var ok = await writeGH(logs, gh.sha);
          if (ok) return res.status(200).json({ ok: true, total: logs.length });
        } catch(e) {}
      }
      return res.status(200).json({ ok: true });
    }
    if (body.action === 'clear') {
      try {
        var gh = await readGH();
        await writeGH([], gh.sha);
      } catch(e) {}
      return res.status(200).json({ ok: true, cleared: true });
    }
    return res.status(400).json({ error: 'action invalida' });
  }

  var gh = await readGH();
  var LOGS = gh.data;
  if (!Array.isArray(LOGS)) LOGS = [];

  var filter = (req.query.filter || '').toLowerCase();
  var limit = parseInt(req.query.limit) || 50;
  var type = req.query.type || '';

  var filtered = LOGS;
  if (type) {
    filtered = filtered.filter(function(l) { return l.type === type; });
  }
  if (filter) {
    filtered = filtered.filter(function(l) {
      return JSON.stringify(l).toLowerCase().indexOf(filter) !== -1;
    });
  }
  filtered = filtered.slice(0, limit);

  if (req.query.format === 'json') {
    return res.status(200).json({ logs: filtered, total: LOGS.length, showing: filtered.length });
  }

  var html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
  html += '<title>CC1 Logs</title>';
  html += '<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:monospace;background:#0d1117;color:#c9d1d9;padding:16px}';
  html += 'h1{color:#58a6ff;margin-bottom:8px;font-size:1.3rem}';
  html += '.stats{color:#8b949e;margin-bottom:16px;font-size:.85rem}';
  html += '.filters{display:flex;gap:8px;margin-bottom:16px;flex-wrap:wrap}';
  html += '.filters a{padding:4px 12px;border-radius:16px;background:#21262d;color:#c9d1d9;text-decoration:none;font-size:.8rem;border:1px solid #30363d}';
  html += '.filters a.active,.filters a:hover{background:#1f6feb;border-color:#1f6feb;color:#fff}';
  html += '.log{border:1px solid #21262d;border-radius:8px;padding:12px;margin-bottom:8px;font-size:.8rem;line-height:1.5}';
  html += '.log .time{color:#8b949e}.log .type{font-weight:bold;padding:2px 8px;border-radius:4px;font-size:.75rem}';
  html += '.type-pix_gerado{background:#1a4731;color:#3fb950}.type-tiktok_sent{background:#0c2d6b;color:#58a6ff}';
  html += '.type-tiktok_ok{background:#1a4731;color:#3fb950}.type-tiktok_error{background:#5a1e23;color:#f85149}';
  html += '.type-webhook{background:#3d2e00;color:#d29922}.type-payment{background:#1a4731;color:#3fb950}';
  html += '.type-error{background:#5a1e23;color:#f85149}';
  html += '.detail{color:#8b949e;margin-top:4px;word-break:break-all}';
  html += '.empty{text-align:center;padding:40px;color:#8b949e}';
  html += '.refresh{position:fixed;bottom:16px;right:16px;padding:10px 20px;background:#1f6feb;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:bold}';
  html += '</style></head><body>';
  html += '<h1>CC1 Logs</h1>';
  html += '<div class="stats">Total: ' + LOGS.length + ' logs | Mostrando: ' + filtered.length + ' | Persistente: GitHub</div>';
  html += '<div class="filters">';
  html += '<a href="/api/logs"' + (!type ? ' class="active"' : '') + '>Todos</a>';
  html += '<a href="/api/logs?type=pix_gerado"' + (type === 'pix_gerado' ? ' class="active"' : '') + '>PIX Gerado</a>';
  html += '<a href="/api/logs?type=tiktok_sent"' + (type === 'tiktok_sent' ? ' class="active"' : '') + '>TikTok Enviado</a>';
  html += '<a href="/api/logs?type=tiktok_ok"' + (type === 'tiktok_ok' ? ' class="active"' : '') + '>TikTok OK</a>';
  html += '<a href="/api/logs?type=tiktok_error"' + (type === 'tiktok_error' ? ' class="active"' : '') + '>TikTok Erro</a>';
  html += '<a href="/api/logs?type=webhook"' + (type === 'webhook' ? ' class="active"' : '') + '>Webhook</a>';
  html += '<a href="/api/logs?type=payment"' + (type === 'payment' ? ' class="active"' : '') + '>Pagamento</a>';
  html += '<a href="/api/logs?format=json">JSON</a>';
  html += '</div>';

  if (filtered.length === 0) {
    html += '<div class="empty">Nenhum log encontrado.</div>';
  }

  for (var i = 0; i < filtered.length; i++) {
    var l = filtered[i];
    var typeClass = 'type-' + (l.type || 'info');
    html += '<div class="log">';
    html += '<span class="time">' + (l.timestamp || '?') + '</span> ';
    html += '<span class="type ' + typeClass + '">' + (l.type || 'info').toUpperCase() + '</span> ';
    html += '<strong>' + (l.event || l.message || '') + '</strong>';
    if (l.correlationID) html += ' | ID: ' + l.correlationID;
    if (l.amount) html += ' | R$' + l.amount;
    if (l.caso) html += ' | Caso: ' + l.caso;
    if (l.detail) html += '<div class="detail">' + l.detail + '</div>';
    html += '</div>';
  }

  html += '<button class="refresh" onclick="location.reload()">Atualizar</button>';
  html += '</body></html>';

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(html);
};
