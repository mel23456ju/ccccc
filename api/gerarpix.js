var fetch = require('node-fetch');
var logsModule = require('./logs');
var addLog = logsModule.addLog;

var TT_PIXELS = [
  { id: 'DCMD50RC77UFOEGKQMO0', token: '4624e233e297a92ff2012fa61eef9508aa7761ab' },
  { id: 'DC9PMVRC77UF4ENNDMP0', token: 'cbebd1fce11fd3948a8d9957efeabb691c93340f' }
];
async function sendTTEvent(evt, eid, val, cid, cname, ip, ua) {
  var results = [];
  for (var p = 0; p < TT_PIXELS.length; p++) {
    var pixel = TT_PIXELS[p];
    var payload = { event_source: 'web', event_source_id: pixel.id, data: [{ event: evt, event_time: Math.floor(Date.now() / 1000), event_id: eid + '_p' + p, user: { ip: ip || '', user_agent: ua || '' }, properties: { content_type: 'product', contents: [{ content_id: cid, content_name: cname }], value: val, currency: 'BRL' } }] };

    addLog({ type: 'tiktok_sent', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'Enviando para TikTok Events API pixel=' + pixel.id });

    var success = false;
    for (var attempt = 1; attempt <= 3; attempt++) {
      try {
        var r = await fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'Access-Token': pixel.token },
          body: JSON.stringify(payload)
        });
        var j = await r.json();
        console.log('TT ' + evt + ' pixel=' + pixel.id + ':', j.code, j.message);
        if (j.code === 0) {
          addLog({ type: 'tiktok_ok', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'TikTok OK pixel=' + pixel.id + ' (tentativa ' + attempt + '): code=' + j.code });
          success = true;
          break;
        }
        addLog({ type: 'tiktok_error', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'TikTok ERRO pixel=' + pixel.id + ' (tentativa ' + attempt + '): code=' + j.code + ' msg=' + j.message });
        if (attempt < 3) await new Promise(function(ok) { setTimeout(ok, 1000 * attempt); });
      } catch(e) {
        console.log('TT err pixel=' + pixel.id + ':', e.message);
        addLog({ type: 'tiktok_error', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'TikTok EXCEPTION pixel=' + pixel.id + ' (tentativa ' + attempt + '): ' + e.message });
        if (attempt < 3) await new Promise(function(ok) { setTimeout(ok, 1000 * attempt); });
      }
    }
    results.push({ pixel: pixel.id, success: success });
  }
  return results;
}

var CASES = {
  nicolas: 'Nicolas', felipe: 'Felipe', guilherme: 'Guilherme',
  fernanda: 'Fernanda', vitoria: 'Vitoria', florisbela: 'Florisbela',
  giliane: 'Giliane', kauan: 'Kauan'
};

var CASE_NUM = {
  nicolas: 1, felipe: 2, guilherme: 3, fernanda: 4,
  vitoria: 5, florisbela: 6, giliane: 7, kauan: 8
};

var NOMES = [
  'Carlos Silva', 'Ana Souza', 'Pedro Santos', 'Maria Oliveira',
  'Lucas Pereira', 'Julia Costa', 'Rafael Lima', 'Beatriz Almeida',
  'Gabriel Rodrigues', 'Larissa Ferreira', 'Thiago Martins', 'Camila Ribeiro',
  'Bruno Carvalho', 'Amanda Gomes', 'Diego Nascimento', 'Patricia Araujo',
  'Rodrigo Barbosa', 'Vanessa Rocha', 'Marcos Dias', 'Fernanda Moreira',
  'Andre Cardoso', 'Renata Mendes', 'Leandro Teixeira', 'Cristiane Vieira',
  'Eduardo Cavalcanti', 'Simone Monteiro', 'Fabio Correia', 'Daniela Nunes',
  'Gustavo Pinto', 'Alessandra Campos', 'Ricardo Rezende', 'Tatiana Freitas',
  'Henrique Lopes', 'Priscila Moura', 'Matheus Ramos', 'Sabrina Castro',
  'Felipe Duarte', 'Carolina Melo', 'Vinicius Azevedo', 'Natalia Fonseca'
];
function nomeAleatorio() {
  return NOMES[Math.floor(Math.random() * NOMES.length)];
}

module.exports = async function handler(req, res) {
  var caso = (req.query.caso || '').toLowerCase();
  var label = CASES[caso];
  if (!label) {
    addLog({ type: 'error', event: 'caso_invalido', detail: 'Caso recebido: ' + (req.query.caso || 'vazio') });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(400).send('<!DOCTYPE html><html><body><h2>Caso invalido</h2></body></html>');
  }

  var amount = parseFloat(req.query.amount) || 0;

  if (amount < 1 || amount > 10000) {
    addLog({ type: 'error', event: 'valor_invalido', caso: caso, amount: amount, detail: 'Valor fora do range: ' + amount });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(400).send('<!DOCTYPE html><html><body><h2>Valor invalido</h2><p><a href="/' + caso + '">Voltar</a></p></body></html>');
  }

  var appId = process.env.WOOVI_APPID;
  if (!appId) {
    addLog({ type: 'error', event: 'sem_appid', caso: caso, amount: amount, detail: 'WOOVI_APPID nao configurado na Vercel' });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(500).send('<!DOCTYPE html><html><body><h2>Servidor nao configurado</h2><p><a href="/' + caso + '">Voltar</a></p></body></html>');
  }

  var amountCents = Math.round(amount * 100);
  var corrId = 'tx_' + Date.now() + '_' + Math.random().toString(36).substr(2, 8);
  var nome = nomeAleatorio();
  var clientIp = (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  var clientUA = req.headers['user-agent'] || '';

  try {
    var response = await fetch('https://api.woovi.com/api/v1/charge', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': appId
      },
      body: JSON.stringify({
        value: amountCents,
        correlationID: corrId,
        comment: nome,
        additionalInfo: [
          { key: 'Pagador', value: nome },
          { key: 'ip', value: clientIp || 'unknown' },
          { key: 'ua', value: clientUA || 'unknown' },
          { key: 'caso', value: caso || 'donation' },
          { key: 'utm_source', value: req.query.utm_source || req.query.src || 'direct' }
        ].concat(
          (req.query.utm_campaign ? [{ key: 'utm_campaign', value: req.query.utm_campaign }] : []),
          (req.query.utm_medium ? [{ key: 'utm_medium', value: req.query.utm_medium }] : []),
          (req.query.utm_content ? [{ key: 'utm_content', value: req.query.utm_content }] : []),
          (req.query.utm_term ? [{ key: 'utm_term', value: req.query.utm_term }] : [])
        ),
        callbackUrl: 'https://futuroconstruir.online/api/check-status'
      })
    });

    var data = await response.json();

    if (!response.ok || !data.charge || !data.charge.brCode) {
      var errMsg = (data.errors && data.errors[0] && data.errors[0].message) || 'Tente novamente';
      var debugBody = JSON.stringify(data).substring(0, 500);
      console.log('WOOVI ERROR: status=' + response.status + ' body=' + debugBody);
      addLog({ type: 'error', event: 'pix_erro_woovi', correlationID: corrId, caso: caso, amount: amount, detail: 'Woovi respondeu erro: ' + errMsg + ' | status=' + response.status + ' | body=' + debugBody });
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(500).send('<!DOCTYPE html><html><body><h2>Erro ao gerar PIX</h2><p>' + errMsg + '</p><p><a href="/' + caso + '">Voltar</a></p></body></html>');
    }

    var pixCode = data.charge.brCode;
    var qrUrl = data.charge.qrCodeImage || ('https://quickchart.io/qr?size=300&text=' + encodeURIComponent(pixCode));
    var chargeId = data.charge.identifier || corrId;

    addLog({ type: 'pix_gerado', event: 'PIX criado com sucesso', correlationID: corrId, caso: caso, amount: amount, detail: 'chargeId=' + chargeId + ' | nome=' + nome + ' | ip=' + clientIp });

    await sendTTEvent('InitiateCheckout', 'checkout_' + chargeId, amount, caso, 'Doacao ' + label, clientIp, clientUA);

    var artigo = (caso === 'nicolas' || caso === 'felipe' || caso === 'guilherme' || caso === 'kauan') ? 'o ' : 'a ';
    var valorFmt = amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    var html = '<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0, minimum-scale=1.0">\n<title>Quase la! — Coracao Solidario</title>\n<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700;800;900&display=swap" rel="stylesheet">\n<style>\n:root{--verde-bg:#1B7A3D;--verde-escuro:#145C2E;--verde-claro:#28a745;--amarelo:#F5A623;--fundo:#F5F5F0;--branco:#fff;--txt:#1A1A1A;--txt2:#6B7280;--borda:#E5E7EB;--raio:16px;--font:\'Manrope\',sans-serif}\n*,*::before,*::after{margin:0;padding:0;box-sizing:border-box}\nhtml{overflow-x:hidden}\nbody{font-family:var(--font);background:var(--fundo);color:var(--txt);min-height:100vh;-webkit-font-smoothing:antialiased;line-height:1.6}\nbutton{cursor:pointer;border:none;background:none;font-family:inherit}\nimg{max-width:100%;height:auto;display:block}\n.header{width:100%;background:linear-gradient(135deg,var(--verde-bg) 0%,var(--verde-escuro) 100%);color:#fff;padding:2rem 1.5rem 3rem;display:flex;flex-direction:column;align-items:center;text-align:center;position:relative}\n.header-logo{width:48px;height:48px;margin-bottom:.8rem;border-radius:50%;background:rgba(255,255,255,.15);display:flex;align-items:center;justify-content:center}\n.header-logo img{width:32px;height:32px;border-radius:0}\n.badge-valor{display:inline-flex;align-items:center;gap:8px;background:rgba(255,255,255,.15);border:1px solid rgba(255,255,255,.25);border-radius:50px;padding:6px 20px;margin-bottom:1rem;font-size:.85rem;font-weight:600}\n.badge-valor .dot{width:8px;height:8px;border-radius:50%;background:var(--amarelo)}\n.badge-valor strong{font-size:1.05rem;font-weight:800}\n.header h1{font-size:1.6rem;font-weight:900;line-height:1.15;margin-bottom:0}\n.header h1 span{color:var(--amarelo)}\n.content{max-width:440px;width:92%;margin:-1.5rem auto 2rem;position:relative;z-index:2}\n.card{background:var(--branco);border-radius:var(--raio);box-shadow:0 1px 3px rgba(0,0,0,.08);padding:1.5rem;margin-bottom:1rem}\n.card-header{display:flex;align-items:center;gap:10px;margin-bottom:1rem}\n.card-icon{width:28px;height:28px;border-radius:8px;background:#F0FDF4;display:flex;align-items:center;justify-content:center;font-size:.9rem;flex-shrink:0}\n.card-title{font-size:1rem;font-weight:800;color:var(--txt)}\n.pix-label{font-size:.7rem;font-weight:700;color:var(--txt2);text-transform:uppercase;letter-spacing:.04em;margin-bottom:4px}\n.pix-code{background:var(--fundo);border:1.5px solid var(--borda);border-radius:10px;padding:12px 14px;font-family:monospace;font-size:.72rem;color:var(--txt);word-break:break-all;line-height:1.5;margin-bottom:1rem;max-height:60px;overflow:hidden;text-overflow:ellipsis}\n.copy-btn{width:100%;display:flex;align-items:center;justify-content:center;gap:8px;padding:14px;border-radius:12px;background:var(--amarelo);color:var(--txt);font-weight:800;font-size:.9rem;text-transform:uppercase;letter-spacing:.02em;transition:all .2s;box-shadow:0 2px 8px rgba(245,166,35,.3)}\n.copy-btn:hover{filter:brightness(1.05);transform:translateY(-1px)}\n.copy-btn.copied{background:var(--verde-claro);color:#fff}\n.copy-btn svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2.5}\n.toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%) translateY(80px);background:var(--verde-claro);color:#fff;padding:12px 28px;border-radius:50px;font-weight:700;font-size:.88rem;box-shadow:0 4px 20px rgba(40,167,69,.35);opacity:0;transition:all .35s ease;z-index:999;pointer-events:none;display:flex;align-items:center;gap:8px}\n.toast.show{transform:translateX(-50%) translateY(0);opacity:1}\n.step-list{list-style:none}\n.step-item{display:flex;align-items:flex-start;gap:12px;padding:10px 0}\n.step-item+.step-item{border-top:1px solid var(--borda)}\n.step-num{width:28px;height:28px;border-radius:50%;background:var(--verde-escuro);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:.75rem;flex-shrink:0;margin-top:2px}\n.step-text{font-size:.88rem;color:var(--txt2);line-height:1.5}\n.step-text strong{color:var(--txt);font-weight:700}\n.qr-sub{font-size:.85rem;color:var(--txt2);text-align:center;margin-bottom:1rem}\n.qr-box{background:var(--fundo);border:1.5px solid var(--borda);border-radius:14px;padding:1.2rem;display:flex;align-items:center;justify-content:center}\n.qr-box img{border-radius:8px;width:260px;height:260px}\n.footer-bar{max-width:440px;width:92%;margin:0 auto 2rem;background:var(--verde-escuro);border-radius:var(--raio);padding:1rem 1.2rem;display:flex;align-items:center;justify-content:space-between;color:#fff}\n.footer-left{display:flex;align-items:center;gap:10px}\n.footer-shield{width:32px;height:32px;border-radius:50%;background:rgba(255,255,255,.15);display:flex;align-items:center;justify-content:center;font-size:1rem}\n.footer-txt{font-size:.85rem;font-weight:700;line-height:1.3}\n.footer-txt small{font-size:.7rem;font-weight:500;opacity:.8;display:block}\n.footer-timer{background:rgba(255,255,255,.15);border:1px solid rgba(255,255,255,.2);border-radius:50px;padding:5px 14px;font-size:.78rem;font-weight:700;display:flex;align-items:center;gap:5px}\n.aguarde-row{display:flex;align-items:center;justify-content:center;gap:8px;font-size:.82rem;color:var(--txt2);padding:6px 0}\n.aguarde-spinner{width:16px;height:16px;border:2.5px solid var(--borda);border-top-color:var(--verde-bg);border-radius:50%;animation:spin .7s linear infinite}\n@keyframes spin{to{transform:rotate(360deg)}}\n.pago-box{background:#d4edda;border:2px solid var(--verde-claro);border-radius:14px;padding:1.5rem;margin-top:1rem;display:none;text-align:center}\n.pago-box h2{color:var(--verde-claro);font-size:1.1rem;margin-bottom:.5rem}\n@media(max-width:400px){.card{padding:1.2rem}.footer-bar{padding:.8rem 1rem}}\n</style>\n<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e+""]=+new Date,ttq._o=ttq._o||{},ttq._o[e+""]=n||{};n=document.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};ttq.load("DCMD50RC77UFOEGKQMO0");ttq.load("DC9PMVRC77UF4ENNDMP0");ttq.page()}(window,document,"ttq");</script>\n</head>\n<body>\n\n<div class="header">\n  <div class="header-logo"><img src="/nicolas/imagens/logo.webp" alt="Coracao Solidario"></div>\n  <div class="badge-valor"><span class="dot"></span>DOACAO DE <strong>' + valorFmt + '</strong></div>\n  <h1>Quase <span>la!</span></h1>\n</div>\n\n<div class="content">\n\n  <div class="card">\n    <div class="card-header"><div class="card-icon">&#128203;</div><div class="card-title">Copie o codigo Pix</div></div>\n    <div style="border:1.5px solid var(--borda);border-radius:12px;padding:14px;margin-bottom:1rem">\n      <div class="pix-label">Pix Copia e Cola</div>\n      <div style="font-family:monospace;font-size:.72rem;color:var(--txt);word-break:break-all;max-height:44px;overflow:hidden;text-overflow:ellipsis;line-height:1.5">' + pixCode + '</div>\n    </div>\n    <input type="hidden" id="copia_cola" value="' + pixCode + '">\n    <button id="copyBtn" class="copy-btn" onclick="copiarTexto()"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span class="copy-text">COPIAR CODIGO PIX</span></button>\n  </div>\n\n  <div class="card">\n    <div class="card-header"><div class="card-icon">&#128172;</div><div class="card-title">Finalize no seu banco</div></div>\n    <ul class="step-list">\n      <li class="step-item"><span class="step-num">1</span><div class="step-text">Abra o app ou site do seu <strong>banco</strong></div></li>\n      <li class="step-item"><span class="step-num">2</span><div class="step-text">Va em <strong>Pix → Pagar → Colar chave</strong> e cole o codigo copiado</div></li>\n      <li class="step-item"><span class="step-num">3</span><div class="step-text">Confirme o recebedor <strong>Coracao Solidario</strong> e finalize a transferencia</div></li>\n    </ul>\n  </div>\n\n  <div class="card">\n    <div class="card-header"><div class="card-icon">&#9638;</div><div class="card-title">Ou escaneie o QR Code</div></div>\n    <div class="qr-sub">Use a camera do celular para escanear e pagar diretamente</div>\n    <div class="qr-box"><img src="' + qrUrl + '" alt="QR Code PIX" width="260" height="260"></div>\n  </div>\n\n  <div id="aguardeRow" class="aguarde-row"><div class="aguarde-spinner"></div> Aguardando pagamento...</div>\n  <div id="pagoBox" class="pago-box"><h2>&#10004; Pagamento confirmado!</h2><p>Obrigado pela sua generosidade.</p></div>\n\n</div>\n\n<div class="footer-bar">\n  <div class="footer-left"><div class="footer-shield">&#128274;</div><div class="footer-txt">Pagamento 100% seguro<small>Verificado pela plataforma Coracao Solidario</small></div></div>\n  <div class="footer-timer" id="timerText">&#9201; <span id="timerVal">15:00</span></div>\n</div>\n\n<div id="toast" class="toast">&#10004; Codigo copiado! Agora cole no seu banco.</div>\n\n<script>\nvar corrId="' + corrId + '";\nfunction copiarTexto(){\n  var texto=document.getElementById("copia_cola").value;\n  var btn=document.getElementById("copyBtn");\n  var label=btn.querySelector(".copy-text");\n  var toast=document.getElementById("toast");\n  if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(texto).then(function(){mostrarCopiado(btn,label,toast)}).catch(function(){fallbackCopy(texto,btn,label,toast)})}else{fallbackCopy(texto,btn,label,toast)}\n}\nfunction fallbackCopy(texto,btn,label,toast){var ta=document.createElement("textarea");ta.value=texto;ta.style.position="fixed";ta.style.left="-999999px";document.body.appendChild(ta);ta.focus();ta.select();try{document.execCommand("copy");mostrarCopiado(btn,label,toast)}catch(e){}document.body.removeChild(ta)}\nfunction mostrarCopiado(btn,label,toast){btn.classList.add("copied");label.textContent="CODIGO COPIADO COM SUCESSO!";toast.classList.add("show");setTimeout(function(){btn.classList.remove("copied");label.textContent="COPIAR CODIGO PIX";toast.classList.remove("show")},3000)}\n\nvar remaining=15*60;\nvar timerValEl=document.getElementById("timerVal");\nvar timerInterval=setInterval(function(){\n  remaining--;\n  if(remaining<=0){timerValEl.textContent="Expirado";clearInterval(timerInterval);clearInterval(pollInterval);return}\n  var min=Math.floor(remaining/60);var sec=remaining%60;\n  timerValEl.textContent=(min<10?"0":"")+min+":"+(sec<10?"0":"")+sec;\n},1000);\n\nvar pollInterval=setInterval(function(){\n  fetch("/api/check-status?id="+corrId).then(function(r){return r.json()}).then(function(d){\n    if(d.status==="COMPLETED"){\n      clearInterval(pollInterval);clearInterval(timerInterval);\n      document.getElementById("aguardeRow").style.display="none";\n      document.getElementById("pagoBox").style.display="block";\n      ttq.track("CompletePayment",{content_type:"product",content_id:"' + caso + '",content_name:"Doacao ' + label + '",value:' + amount + ',currency:"BRL"},{event_id:"pay_"+corrId});\n    }\n  }).catch(function(){});\n},5000);\n\nttq.track("InitiateCheckout",{content_type:"product",content_id:"' + caso + '",content_name:"Doacao ' + label + '",value:' + amount + ',currency:"BRL"},{event_id:"checkout_' + chargeId + '"});\n</script>\n</body>\n</html>';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(html);

  } catch (err) {
    addLog({ type: 'error', event: 'exception_gerarpix', correlationID: corrId, caso: caso, amount: amount, detail: 'Erro: ' + err.message });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(500).send('<!DOCTYPE html><html><body><h2>Erro interno</h2><p>Nao foi possivel gerar o PIX. <a href="/' + caso + '">Tente novamente</a></p></body></html>');
  }
};
