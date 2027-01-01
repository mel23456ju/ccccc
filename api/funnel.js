var fetch = require('node-fetch');

var GH_TOKEN = process.env.GH_TOKEN;
var GH_REPO = 'mel23456ju/ccccc';
var GH_FILE = 'data/funnel.json';
var GH_API = 'https://api.github.com/repos/' + GH_REPO + '/contents/' + GH_FILE;
var GH_HEADERS = { 'Authorization': 'token ' + GH_TOKEN, 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'CC1-Funnel' };

var ALL_CASES = ['nicolas', 'felipe', 'guilherme', 'fernanda', 'vitoria', 'florisbela', 'giliane', 'kauan'];
var STEPS = ['page_view', 'modal_open', 'value_select', 'step2_view', 'pix_click', 'pix_gerado', 'payment'];

function emptyData() {
  var d = { counts: {}, by_caso: {}, updated: new Date().toISOString() };
  for (var i = 0; i < STEPS.length; i++) d.counts[STEPS[i]] = 0;
  for (var c = 0; c < ALL_CASES.length; c++) {
    d.by_caso[ALL_CASES[c]] = {};
    for (var j = 0; j < STEPS.length; j++) d.by_caso[ALL_CASES[c]][STEPS[j]] = 0;
  }
  return d;
}

async function readGH() {
  try {
    var r = await fetch(GH_API, { headers: GH_HEADERS });
    if (r.status === 404) return { data: emptyData(), sha: null };
    var j = await r.json();
    var content = Buffer.from(j.content, 'base64').toString('utf8');
    return { data: JSON.parse(content), sha: j.sha };
  } catch(e) {
    return { data: emptyData(), sha: null };
  }
}

async function writeGH(data, sha) {
  var body = { message: 'update funnel data', content: Buffer.from(JSON.stringify(data, null, 2)).toString('base64') };
  if (sha) body.sha = sha;
  body.committer = { name: 'CC1 Bot', email: 'bot@cc1.app' };
  var r = await fetch(GH_API, { method: 'PUT', headers: Object.assign({ 'Content-Type': 'application/json' }, GH_HEADERS), body: JSON.stringify(body) });
  return r.ok;
}

module.exports = async function handler(req, res) {
  if (req.method === 'POST') {
    var body = req.body || {};
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch(e) { body = {}; } }
    var evt = body.event || '';
    var caso = body.caso || '';
    if (!evt) return res.status(200).json({ ok: false });

    for (var attempt = 0; attempt < 2; attempt++) {
      try {
        var gh = await readGH();
        var d = gh.data;
        if (!d.counts) d = emptyData();
        if (d.counts[evt] !== undefined) d.counts[evt]++;
        if (caso) {
          if (!d.by_caso[caso]) {
            d.by_caso[caso] = {};
            for (var s = 0; s < STEPS.length; s++) d.by_caso[caso][STEPS[s]] = 0;
          }
          if (d.by_caso[caso][evt] !== undefined) d.by_caso[caso][evt]++;
        }
        d.updated = new Date().toISOString();
        var ok = await writeGH(d, gh.sha);
        if (ok) {
          console.log('[CC1-FUNNEL]', evt, caso);
          return res.status(200).json({ ok: true });
        }
      } catch(e) {}
    }
    return res.status(200).json({ ok: true });
  }

  var gh = await readGH();
  var d = gh.data;
  if (!d.counts) d = emptyData();
  for (var ac = 0; ac < ALL_CASES.length; ac++) {
    if (!d.by_caso[ALL_CASES[ac]]) {
      d.by_caso[ALL_CASES[ac]] = {};
      for (var as2 = 0; as2 < STEPS.length; as2++) d.by_caso[ALL_CASES[ac]][STEPS[as2]] = 0;
    }
  }

  var counts = d.counts;
  var byCaso = d.by_caso;

  var labels = ['Visitou pagina', 'Abriu modal', 'Selecionou valor', 'Step 2 (confirmar)', 'Clicou Gerar PIX', 'PIX gerado', 'Pagou'];
  var colors = ['#58a6ff', '#3fb950', '#d29922', '#f0883e', '#f778ba', '#a371f7', '#3fb950'];

  if (req.query.format === 'json') {
    return res.status(200).json({ funnel: counts, by_caso: byCaso, updated: d.updated });
  }

  var maxCount = 1;
  for (var s2 = 0; s2 < STEPS.length; s2++) {
    if ((counts[STEPS[s2]] || 0) > maxCount) maxCount = counts[STEPS[s2]];
  }

  var html = '<!DOCTYPE html><html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">';
  html += '<title>CC1 Funil</title>';
  html += '<style>*{margin:0;padding:0;box-sizing:border-box}body{font-family:-apple-system,sans-serif;background:#0d1117;color:#c9d1d9;padding:16px}';
  html += 'h1{color:#58a6ff;margin-bottom:4px;font-size:1.4rem}';
  html += '.sub{color:#8b949e;margin-bottom:16px;font-size:.85rem}';
  html += '.funnel{max-width:600px;margin:0 auto 30px}';
  html += '.step{margin-bottom:8px;display:flex;align-items:center;gap:12px}';
  html += '.step-label{width:140px;text-align:right;font-size:.8rem;color:#8b949e}';
  html += '.step-bar-bg{flex:1;background:#21262d;border-radius:6px;height:36px;position:relative;overflow:hidden}';
  html += '.step-bar{height:100%;border-radius:6px;display:flex;align-items:center;padding-left:12px;font-weight:bold;font-size:.85rem;color:#fff;min-width:40px;transition:width .3s}';
  html += '.step-pct{width:45px;font-size:.75rem;color:#8b949e;text-align:center}';
  html += '.casos{max-width:700px;margin:0 auto}';
  html += '.caso-title{font-size:1rem;color:#58a6ff;margin:16px 0 8px;text-transform:capitalize}';
  html += '.caso-row{display:flex;gap:6px;font-size:.75rem;margin-bottom:4px;align-items:center}';
  html += '.caso-label{width:120px;text-align:right;color:#8b949e}';
  html += '.caso-bar-bg{flex:1;background:#21262d;border-radius:4px;height:22px;position:relative;overflow:hidden}';
  html += '.caso-bar{height:100%;border-radius:4px;display:flex;align-items:center;padding-left:8px;font-size:.7rem;color:#fff;min-width:24px}';
  html += '.refresh{position:fixed;bottom:16px;right:16px;padding:10px 20px;background:#1f6feb;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:bold}';
  html += '.updated{position:fixed;bottom:16px;left:16px;font-size:.7rem;color:#8b949e}';
  html += '</style></head><body>';
  html += '<h1>CC1 Funil de Conversao</h1>';
  html += '<div id="live">';
  html += '<div class="sub">Atualizado: ' + (d.updated || '-') + '</div>';

  html += '<div class="funnel">';
  for (var s3 = 0; s3 < STEPS.length; s3++) {
    var cnt = counts[STEPS[s3]] || 0;
    var pct = maxCount > 0 ? Math.round(cnt / maxCount * 100) : 0;
    var convPct = (counts.page_view || 0) > 0 ? Math.round(cnt / counts.page_view * 100) : 0;
    var barW = Math.max(pct, 5);
    html += '<div class="step"><div class="step-label">' + labels[s3] + '</div><div class="step-bar-bg"><div class="step-bar" style="width:' + barW + '%;background:' + colors[s3] + '">' + cnt + '</div></div><div class="step-pct">' + convPct + '%</div></div>';
  }
  html += '</div>';

  html += '<h2 style="color:#58a6ff;font-size:1.1rem;margin-bottom:12px;text-align:center">Por caso</h2>';
  html += '<div class="casos">';
  for (var c = 0; c < ALL_CASES.length; c++) {
    var ck2 = ALL_CASES[c];
    var cd = byCaso[ck2] || {};
    var cmax = 1;
    for (var s4 = 0; s4 < STEPS.length; s4++) { if ((cd[STEPS[s4]] || 0) > cmax) cmax = cd[STEPS[s4]]; }
    html += '<div class="caso-title">' + ck2 + '</div>';
    for (var s5 = 0; s5 < STEPS.length; s5++) {
      var cc = cd[STEPS[s5]] || 0;
      var cbw = Math.max(Math.round(cc / cmax * 100), 5);
      html += '<div class="caso-row"><div class="caso-label">' + labels[s5] + '</div><div class="caso-bar-bg"><div class="caso-bar" style="width:' + cbw + '%;background:' + colors[s5] + '">' + cc + '</div></div></div>';
    }
  }
  html += '</div>';
  html += '</div>';

  html += '<script>';
  html += 'var STEPS=' + JSON.stringify(STEPS) + ';';
  html += 'var LABELS=' + JSON.stringify(labels) + ';';
  html += 'var COLORS=' + JSON.stringify(colors) + ';';
  html += 'var ALL=' + JSON.stringify(ALL_CASES) + ';';
  html += 'function refresh(){fetch("/api/funnel?format=json").then(function(r){return r.json()}).then(function(d){';
  html += 'var f=d.funnel||{},mx=1;STEPS.forEach(function(s){if((f[s]||0)>mx)mx=f[s]});';
  html += 'var h="<div class=\\"sub\\">Atualizado: "+(d.updated||"-")+"</div>";';
  html += 'h+="<div class=\\"funnel\\">";';
  html += 'for(var i=0;i<STEPS.length;i++){var c=f[STEPS[i]]||0,pct=mx>0?Math.round(c/mx*100):0,conv=(f.page_view||0)>0?Math.round(c/f.page_view*100):0,bw=Math.max(pct,5);';
  html += 'h+="<div class=\\"step\\"><div class=\\"step-label\\">"+LABELS[i]+"</div><div class=\\"step-bar-bg\\"><div class=\\"step-bar\\" style=\\"width:"+bw+"%;background:"+COLORS[i]+"\\">"+c+"</div></div><div class=\\"step-pct\\">"+conv+"%</div></div>"}';
  html += 'h+="</div>";';
  html += 'var bc=d.by_caso||{};ALL.forEach(function(k){if(!bc[k]){bc[k]={};STEPS.forEach(function(s){bc[k][s]=0})}});';
  html += 'h+="<h2 style=\\"color:#58a6ff;font-size:1.1rem;margin-bottom:12px;text-align:center\\">Por caso</h2><div class=\\"casos\\">";';
  html += 'ALL.forEach(function(k){var cd=bc[k]||{},cmx=1;STEPS.forEach(function(s){if((cd[s]||0)>cmx)cmx=cd[s]});h+="<div class=\\"caso-title\\">"+k+"</div>";';
  html += 'for(var i=0;i<STEPS.length;i++){var cc=cd[STEPS[i]]||0;var cbw=Math.max(Math.round(cc/cmx*100),5);h+="<div class=\\"caso-row\\"><div class=\\"caso-label\\">"+LABELS[i]+"</div><div class=\\"caso-bar-bg\\"><div class=\\"caso-bar\\" style=\\"width:"+cbw+"%;background:"+COLORS[i]+"\\">"+cc+"</div></div></div>"}});h+="</div>";';
  html += 'document.getElementById("live").innerHTML=h;';
  html += '}).catch(function(){})}';
  html += 'setInterval(refresh,10000);';
  html += '</script>';
  html += '<button class="refresh" onclick="refresh()">Atualizar</button>';
  html += '</body></html>';
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(html);
};
