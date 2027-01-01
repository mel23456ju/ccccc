var fetch = require('node-fetch');
var fs = require('fs');
var path = require('path');

var LOG_FILE = path.join('/tmp', 'cc1-funnel.jsonl');
var EVENTS = global.__CC1_FUNNEL = global.__CC1_FUNNEL || [];
var MAX = 5000;
var loaded = global.__CC1_FUNNEL_LOADED || false;

function loadFromDisk() {
  if (loaded) return;
  try {
    if (fs.existsSync(LOG_FILE)) {
      var lines = fs.readFileSync(LOG_FILE, 'utf8').trim().split('\n').filter(Boolean);
      var disk = lines.map(function(l) { try { return JSON.parse(l); } catch(e) { return null; } }).filter(Boolean);
      if (disk.length > 0 && EVENTS.length === 0) {
        for (var i = 0; i < disk.length && EVENTS.length < MAX; i++) {
          EVENTS.push(disk[i]);
        }
      }
    }
  } catch(e) {}
  global.__CC1_FUNNEL_LOADED = true;
  loaded = true;
}

function save(entry) {
  try { fs.appendFileSync(LOG_FILE, JSON.stringify(entry) + '\n'); } catch(e) {}
}

module.exports = async function handler(req, res) {
  loadFromDisk();

  if (req.method === 'POST') {
    var body = req.body || {};
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch(e) { body = {}; } }
    var evt = {
      ts: new Date().toISOString(),
      event: body.event || '',
      caso: body.caso || '',
      value: body.value || 0,
      uid: body.uid || '',
      ua: req.headers['user-agent'] || '',
      ref: body.ref || '',
      utm_source: body.utm_source || '',
      utm_campaign: body.utm_campaign || '',
      utm_medium: body.utm_medium || '',
      ip: (req.headers['x-forwarded-for'] || req.headers['x-real-ip'] || '').split(',')[0].trim()
    };
    EVENTS.push(evt);
    if (EVENTS.length > MAX) EVENTS.splice(0, EVENTS.length - MAX);
    save(evt);
    console.log('[CC1-FUNNEL]', JSON.stringify(evt));
    return res.status(200).json({ ok: true });
  }

  var now = new Date();
  var todayStr = now.toISOString().slice(0, 10);
  var period = req.query.period || 'today';

  var filtered = EVENTS;
  if (period === 'today') {
    filtered = EVENTS.filter(function(e) { return e.ts && e.ts.slice(0, 10) === todayStr; });
  } else if (period === '7d') {
    var d7 = new Date(now - 7 * 86400000).toISOString();
    filtered = EVENTS.filter(function(e) { return e.ts >= d7; });
  }

  var steps = ['page_view', 'modal_open', 'value_select', 'step2_view', 'pix_click', 'pix_gerado', 'payment'];
  var labels = ['Visitou pagina', 'Abriu modal', 'Selecionou valor', 'Step 2 (confirmar)', 'Clicou Gerar PIX', 'PIX gerado', 'Pagou'];
  var colors = ['#58a6ff', '#3fb950', '#d29922', '#f0883e', '#f778ba', '#a371f7', '#3fb950'];

  var ALL_CASES = ['nicolas', 'felipe', 'guilherme', 'fernanda', 'vitoria', 'florisbela', 'giliane', 'kauan'];
  var counts = {};
  var byCaso = {};
  for (var s = 0; s < steps.length; s++) counts[steps[s]] = 0;
  for (var ac = 0; ac < ALL_CASES.length; ac++) {
    byCaso[ALL_CASES[ac]] = {};
    for (var as2 = 0; as2 < steps.length; as2++) byCaso[ALL_CASES[ac]][steps[as2]] = 0;
  }

  for (var i = 0; i < filtered.length; i++) {
    var e = filtered[i];
    if (counts[e.event] !== undefined) counts[e.event]++;
    if (e.caso) {
      if (!byCaso[e.caso]) {
        byCaso[e.caso] = {};
        for (var ss = 0; ss < steps.length; ss++) byCaso[e.caso][steps[ss]] = 0;
      }
      if (byCaso[e.caso][e.event] !== undefined) byCaso[e.caso][e.event]++;
    }
  }

  var maxCount = 1;
  for (var s2 = 0; s2 < steps.length; s2++) {
    if (counts[steps[s2]] > maxCount) maxCount = counts[steps[s2]];
  }

  if (req.query.format === 'json') {
    return res.status(200).json({ total_events: filtered.length, funnel: counts, by_caso: byCaso, period: period });
  }

  var html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
  html += '<title>CC1 Funil</title>';
  html += '<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:-apple-system,sans-serif;background:#0d1117;color:#c9d1d9;padding:16px}';
  html += 'h1{color:#58a6ff;margin-bottom:4px;font-size:1.4rem}';
  html += '.sub{color:#8b949e;margin-bottom:16px;font-size:.85rem}';
  html += '.filters{display:flex;gap:8px;margin-bottom:20px}.filters a{padding:6px 16px;border-radius:20px;background:#21262d;color:#c9d1d9;text-decoration:none;font-size:.85rem;border:1px solid #30363d}';
  html += '.filters a.active{background:#1f6feb;border-color:#1f6feb;color:#fff}';
  html += '.funnel{max-width:600px;margin:0 auto 30px}';
  html += '.step{margin-bottom:8px;display:flex;align-items:center;gap:12px}';
  html += '.step-label{width:140px;text-align:right;font-size:.8rem;color:#8b949e}';
  html += '.step-bar-bg{flex:1;background:#21262d;border-radius:6px;height:36px;position:relative;overflow:hidden}';
  html += '.step-bar{height:100%;border-radius:6px;display:flex;align-items:center;padding-left:12px;font-weight:bold;font-size:.85rem;color:#fff;min-width:40px;transition:width .3s}';
  html += '.step-count{width:50px;font-size:.9rem;font-weight:bold;text-align:center}';
  html += '.step-pct{width:45px;font-size:.75rem;color:#8b949e;text-align:center}';
  html += '.casos{max-width:700px;margin:0 auto}';
  html += '.caso-title{font-size:1rem;color:#58a6ff;margin:16px 0 8px;text-transform:capitalize}';
  html += '.caso-row{display:flex;gap:6px;font-size:.75rem;margin-bottom:4px;align-items:center}';
  html += '.caso-label{width:120px;text-align:right;color:#8b949e}';
  html += '.caso-bar-bg{flex:1;background:#21262d;border-radius:4px;height:22px;position:relative;overflow:hidden}';
  html += '.caso-bar{height:100%;border-radius:4px;display:flex;align-items:center;padding-left:8px;font-size:.7rem;color:#fff;min-width:24px}';
  html += '.refresh{position:fixed;bottom:16px;right:16px;padding:10px 20px;background:#1f6feb;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:bold}';
  html += '</style></head><body>';
  html += '<h1>CC1 Funil de Conversao</h1>';
  html += '<div class="sub">Total: ' + filtered.length + ' eventos | Periodo: ' + period + '</div>';
  html += '<div class="filters">';
  html += '<a href="/api/funnel?period=today"' + (period === 'today' ? ' class="active"' : '') + '>Hoje</a>';
  html += '<a href="/api/funnel?period=7d"' + (period === '7d' ? ' class="active"' : '') + '>7 dias</a>';
  html += '<a href="/api/funnel?period=all"' + (period === 'all' ? ' class="active"' : '') + '>Todos</a>';
  html += '<a href="/api/funnel?format=json">JSON</a>';
  html += '</div>';

  html += '<div id="live">';
  html += '<div class="funnel">';
  for (var s3 = 0; s3 < steps.length; s3++) {
    var cnt = counts[steps[s3]];
    var pct = maxCount > 0 ? Math.round(cnt / maxCount * 100) : 0;
    var convPct = counts[steps[0]] > 0 ? Math.round(cnt / counts[steps[0]] * 100) : 0;
    var barW = Math.max(pct, 5);
    html += '<div class="step">';
    html += '<div class="step-label">' + labels[s3] + '</div>';
    html += '<div class="step-bar-bg"><div class="step-bar" style="width:' + barW + '%;background:' + colors[s3] + '">' + cnt + '</div></div>';
    html += '<div class="step-pct">' + convPct + '%</div>';
    html += '</div>';
  }
  html += '</div>';

  html += '<h2 style="color:#58a6ff;font-size:1.1rem;margin-bottom:12px;text-align:center">Por caso</h2>';
  html += '<div class="casos">';
  for (var c = 0; c < ALL_CASES.length; c++) {
    var ck2 = ALL_CASES[c];
    var cd = byCaso[ck2];
    var cmax = 1;
    for (var s4 = 0; s4 < steps.length; s4++) { if (cd[steps[s4]] > cmax) cmax = cd[steps[s4]]; }
    html += '<div class="caso-title">' + ck2 + '</div>';
    for (var s5 = 0; s5 < steps.length; s5++) {
      var cc = cd[steps[s5]];
      var cbw = Math.max(Math.round(cc / cmax * 100), 5);
      html += '<div class="caso-row"><div class="caso-label">' + labels[s5] + '</div><div class="caso-bar-bg"><div class="caso-bar" style="width:' + cbw + '%;background:' + colors[s5] + '">' + cc + '</div></div></div>';
    }
  }
  html += '</div>';
  html += '</div>';

  html += '<script>';
  html += 'var STEPS=["page_view","modal_open","value_select","step2_view","pix_click","pix_gerado","payment"];';
  html += 'var LABELS=["Visitou pagina","Abriu modal","Selecionou valor","Step 2 (confirmar)","Clicou Gerar PIX","PIX gerado","Pagou"];';
  html += 'var COLORS=["#58a6ff","#3fb950","#d29922","#f0883e","#f778ba","#a371f7","#3fb950"];';
  html += 'function refresh(){fetch("/api/funnel?format=json&period=' + period + '").then(function(r){return r.json()}).then(function(d){';
  html += 'var f=d.funnel,mx=1;STEPS.forEach(function(s){if(f[s]>mx)mx=f[s]});';
  html += 'var h="<div class=\\"sub\\">Total: "+d.total_events+" eventos | Periodo: '+period+' | Auto-refresh ativo</div>";';
  html += 'h+="<div class=\\"funnel\\">";';
  html += 'for(var i=0;i<STEPS.length;i++){var c=f[STEPS[i]]||0,pct=mx>0?Math.round(c/mx*100):0,conv=f.page_view>0?Math.round(c/f.page_view*100):0,bw=Math.max(pct,5);';
  html += 'h+="<div class=\\"step\\"><div class=\\"step-label\\">"+LABELS[i]+"</div><div class=\\"step-bar-bg\\"><div class=\\"step-bar\\" style=\\"width:"+bw+"%;background:"+COLORS[i]+"\\">"+c+"</div></div><div class=\\"step-pct\\">"+conv+"%</div></div>"}';
  html += 'h+="</div>";';
  html += 'var ALL=["nicolas","felipe","guilherme","fernanda","vitoria","florisbela","giliane","kauan"];';
  html += 'var bc=d.by_caso||{};ALL.forEach(function(k){if(!bc[k]){bc[k]={};STEPS.forEach(function(s){bc[k][s]=0})}});';
  html += 'var ck=ALL;if(ck.length){h+="<h2 style=\\"color:#58a6ff;font-size:1.1rem;margin-bottom:12px;text-align:center\\">Por caso</h2><div class=\\"casos\\">";';
  html += 'ck.forEach(function(k){var cd=d.by_caso[k],cmx=1;STEPS.forEach(function(s){if(cd[s]>cmx)cmx=cd[s]});h+="<div class=\\"caso-title\\">"+k+"</div>";';
  html += 'for(var i=0;i<STEPS.length;i++){var cc=cd[STEPS[i]]||0;var cbw=Math.max(Math.round(cc/cmx*100),5);h+="<div class=\\"caso-row\\"><div class=\\"caso-label\\">"+LABELS[i]+"</div><div class=\\"caso-bar-bg\\"><div class=\\"caso-bar\\" style=\\"width:"+cbw+"%;background:"+COLORS[i]+"\\">"+cc+"</div></div></div>"}});h+="</div>"}';
  html += 'document.getElementById("live").innerHTML=h;';
  html += '}).catch(function(){})}';
  html += 'setInterval(refresh,10000);';
  html += '</script>';
  html += '<button class="refresh" onclick="refresh()">Atualizar</button>';
  html += '</body></html>';
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(html);
};
