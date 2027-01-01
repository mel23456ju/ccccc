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

    var html = '<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0, minimum-scale=1.0">\n<title>Quase la! — Coracao Solidario</title>\n<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700;800;900&display=swap" rel="stylesheet">\n<style>\n:root{--azul:#1a3260;--azul-escuro:#0f1f3d;--azul-luz:#eef2f7;--amarelo:#F58220;--verde:#28a745;--verde-hover:#218838;--verde-sombra:#1e7e34;--vermelho:#FF3B30;--fundo:#FDFBF7;--branco:#fff;--txt:#111814;--txt2:#4F5E55;--borda:#E0E5E2;--raio:10px;--font:\'Manrope\',sans-serif}\n*,*::before,*::after{margin:0;padding:0;box-sizing:border-box}\nhtml{overflow-x:hidden}\nbody{font-family:var(--font);background:var(--fundo);color:var(--txt);min-height:100vh;display:flex;flex-direction:column;align-items:center;-webkit-font-smoothing:antialiased;line-height:1.6}\nh1,h2{font-weight:800;letter-spacing:-.02em;line-height:1.1}\nbutton{cursor:pointer;border:none;background:none;font-family:inherit}\nimg{max-width:100%;height:auto;display:block}\n.page-top{width:100%;background:radial-gradient(ellipse 120% 80% at 50% -20%,var(--azul) 0%,var(--azul-escuro) 100%);color:#fff;padding:2.5rem 1.5rem 3.6rem;display:flex;flex-direction:column;align-items:center;text-align:center;position:relative;overflow:hidden}\n.page-top::before{content:\'\';position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.08) 1.2px,transparent 1.2px);background-size:26px 26px;mask-image:linear-gradient(to bottom,black,transparent 80%);-webkit-mask-image:linear-gradient(to bottom,black,transparent 80%);pointer-events:none}\n.top-onda{position:absolute;left:0;right:0;bottom:-1px;line-height:0;pointer-events:none}\n.top-onda svg{width:100%;height:38px;display:block}\n.valor-badge{display:inline-flex;align-items:center;gap:9px;background:#fff;border-radius:50px;padding:7px 22px 7px 14px;margin-bottom:1.3rem}\n.valor-badge .ico{font-size:1.3rem}\n.valor-badge .valtxt{font-weight:800;font-size:1.15rem;color:var(--azul-escuro)}\n.page-top h1{font-size:1.5rem;margin-bottom:.7rem;line-height:1.15}\n.page-top p{font-size:.95rem;opacity:.88;max-width:420px}\n.card{background:#fff;border-radius:16px;box-shadow:0 4px 24px rgba(0,0,0,.07);max-width:440px;width:92%;margin:-2.2rem auto 2rem;padding:2rem 1.6rem;text-align:center;position:relative;z-index:2}\n.card h2{font-size:1.1rem;color:var(--azul-escuro);margin-bottom:.2rem}\n.card .sub{font-size:.85rem;color:var(--txt2);margin-bottom:1.4rem}\n.qr-box{background:var(--azul-luz);border-radius:14px;padding:1.3rem;display:inline-block;margin-bottom:1.2rem}\n.qr-box img{border-radius:8px}\n.copy-row{display:flex;align-items:center;gap:8px;margin-bottom:1.1rem}\n.copy-row input{flex:1;font-family:monospace;font-size:.72rem;padding:10px 12px;border:1.5px solid var(--borda);border-radius:8px;color:var(--txt);background:var(--azul-luz);text-overflow:ellipsis;overflow:hidden;white-space:nowrap}\n.copy-btn{display:flex;align-items:center;gap:6px;padding:10px 18px;border-radius:8px;background:var(--azul);color:#fff;font-weight:700;font-size:.82rem;white-space:nowrap;transition:background .2s}\n.copy-btn:hover{background:var(--azul-escuro)}\n.copy-btn.copied{background:var(--verde)}\n.copy-btn svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2}\n.timer-row{display:flex;align-items:center;justify-content:center;gap:7px;font-size:.85rem;color:var(--txt2);margin-bottom:.7rem}\n.timer-row svg{width:16px;height:16px;stroke:var(--txt2);fill:none;stroke-width:2}\n.aguarde-row{display:flex;align-items:center;justify-content:center;gap:8px;font-size:.82rem;color:var(--txt2);padding:10px 0}\n.aguarde-spinner{width:18px;height:18px;border:2.5px solid var(--borda);border-top-color:var(--azul);border-radius:50%;animation:spin .7s linear infinite}\n@keyframes spin{to{transform:rotate(360deg)}}\n.instrucoes-card{background:#fff;border-radius:16px;box-shadow:0 4px 24px rgba(0,0,0,.07);max-width:440px;width:92%;margin:0 auto 1.5rem;padding:0;position:relative;z-index:2;overflow:hidden}\n.instrucoes-header{display:flex;align-items:center;gap:10px;padding:1.2rem 1.6rem;border-bottom:1px solid var(--borda)}\n.instrucoes-header .ih-icon{width:32px;height:32px;border-radius:8px;background:#eef7f0;display:flex;align-items:center;justify-content:center;font-size:1.1rem;flex-shrink:0}\n.instrucoes-header .ih-title{font-size:1.05rem;font-weight:800;color:#1B7A3D}\n.passo-item{display:flex;align-items:flex-start;gap:14px;padding:1rem 1.6rem}\n.passo-item+.passo-item{border-top:1px solid var(--borda)}\n.passo-num{width:30px;height:30px;border-radius:50%;background:#1B7A3D;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:.8rem;flex-shrink:0;margin-top:2px}\n.passo-content{}\n.passo-label{font-size:.68rem;font-weight:700;color:#1B7A3D;text-transform:uppercase;letter-spacing:.04em;margin-bottom:2px}\n.passo-text{font-size:.88rem;color:var(--txt2);line-height:1.5}\n.passo-text strong{color:var(--txt);font-weight:700}\n.toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%) translateY(80px);background:var(--verde);color:#fff;padding:12px 28px;border-radius:50px;font-weight:700;font-size:.88rem;box-shadow:0 4px 20px rgba(40,167,69,.35);opacity:0;transition:all .35s ease;z-index:999;pointer-events:none}\n.toast.show{transform:translateX(-50%) translateY(0);opacity:1}\n.beneficiary-box{background:var(--azul-luz);border-radius:10px;padding:12px 16px;display:flex;align-items:center;gap:10px;margin-top:1rem;text-align:left}\n.beneficiary-box .b-icon{font-size:1.3rem}\n.beneficiary-box .b-label{font-size:.72rem;color:var(--txt2);line-height:1.3}\n.beneficiary-box .b-name{font-size:.82rem;font-weight:700;color:var(--azul-escuro)}\n.voltar-btn{display:inline-flex;align-items:center;gap:6px;margin-top:1.2rem;padding:12px 28px;border-radius:10px;background:var(--verde);color:#fff;font-weight:700;font-size:.9rem;text-decoration:none;transition:background .2s}\n.voltar-btn:hover{background:var(--verde-hover)}\n.pago-box{background:#d4edda;border:2px solid var(--verde);border-radius:14px;padding:1.5rem;margin-top:1rem;display:none}\n.pago-box h2{color:var(--verde);margin-bottom:.5rem}\n@media(max-width:400px){.card{padding:1.4rem 1rem}.copy-row{flex-direction:column}.copy-btn{width:100%;justify-content:center}}\n</style>\n<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e+""]=+new Date,ttq._o=ttq._o||{},ttq._o[e+""]=n||{};n=document.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};ttq.load("DCMD50RC77UFOEGKQMO0");ttq.load("DC9PMVRC77UF4ENNDMP0");ttq.page()}(window,document,"ttq");</script>\n</head>\n<body>\n\n<section class="page-top">\n  <div class="valor-badge"><span class="ico">&#128154;</span><span class="valtxt">' + valorFmt + '</span></div>\n  <h1>Falta pouco para ajudar ' + artigo + label + '!</h1>\n  <p>Escaneie o QR Code ou copie o codigo para concluir sua doacao via PIX.</p>\n  <div class="top-onda"><svg viewBox="0 0 1440 54" preserveAspectRatio="none"><path d="M0 22L60 24C120 26 240 30 360 34C480 38 600 42 720 40C840 38 960 30 1080 26C1200 22 1320 22 1380 22L1440 22V54H0Z" fill="var(--fundo)"/></svg></div>\n</section>\n\n<div class="card">\n  <h2>Copie o codigo PIX</h2>\n  <p class="sub">Cole no app do seu banco na opcao PIX Copia e Cola</p>\n  <div class="copy-row">\n    <input type="hidden" id="copia_cola" value="' + pixCode + '">\n    <input type="text" readonly value="' + pixCode + '" onclick="this.select()" style="flex:1;font-family:monospace;font-size:.72rem;padding:10px 12px;border:1.5px solid #E0E5E2;border-radius:8px;color:#111814;background:#eef2f7;text-overflow:ellipsis;overflow:hidden;white-space:nowrap">\n    <button id="copyBtn" class="copy-btn" onclick="copiarTexto()"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span class="copy-text">COPIAR CODIGO PIX</span></button>\n  </div>\n  <div class="timer-row" style="margin-top:1.2rem"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><span id="timerText">Expira em <b>15:00</b></span></div>\n  <div id="aguardeRow" class="aguarde-row"><div class="aguarde-spinner"></div> Aguardando pagamento...</div>\n  <div id="pagoBox" class="pago-box"><h2>&#10004; Pagamento confirmado!</h2><p>Obrigado pela sua generosidade.</p></div>\n  <div class="beneficiary-box"><span class="b-icon">&#128737;</span><div><div class="b-label">Beneficiario</div><div class="b-name">Coracao Solidario</div></div></div>\n  <a href="/' + caso + '" class="voltar-btn">&#10004; Ja realizei o pagamento</a>\n</div>\n\n<div class="instrucoes-card">\n  <div class="instrucoes-header"><div class="ih-icon">&#128187;</div><div class="ih-title">Finalize no seu banco</div></div>\n  <div class="passo-item"><span class="passo-num">1</span><div class="passo-content"><div class="passo-label">Passo 1</div><div class="passo-text">Abra o app ou site do seu <strong>banco</strong></div></div></div>\n  <div class="passo-item"><span class="passo-num">2</span><div class="passo-content"><div class="passo-label">Passo 2</div><div class="passo-text">Va em <strong>Pix &rarr; Pagar &rarr; Colar chave</strong> e cole o codigo copiado</div></div></div>\n  <div class="passo-item"><span class="passo-num">3</span><div class="passo-content"><div class="passo-label">Passo 3</div><div class="passo-text">Confirme o recebedor <strong>Coracao Solidario</strong> e finalize a transferencia</div></div></div>\n</div>\n\n<div class="card" style="margin-top:0">\n  <h2>Ou escaneie o QR Code</h2>\n  <p class="sub">Use a camera do celular para escanear e pagar diretamente</p>\n  <div class="qr-box"><img src="' + qrUrl + '" alt="QR Code PIX" width="260" height="260"></div>\n</div>\n\n<div id="toast" class="toast">Codigo copiado!</div>\n\n<script>\nvar corrId="' + corrId + '";\nfunction copiarTexto(){\n  var texto=document.getElementById("copia_cola").value;\n  var btn=document.getElementById("copyBtn");\n  var label=btn.querySelector(".copy-text");\n  var toast=document.getElementById("toast");\n  if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(texto).then(function(){mostrarCopiado(btn,label,toast)}).catch(function(){fallbackCopy(texto,btn,label,toast)})}else{fallbackCopy(texto,btn,label,toast)}\n}\nfunction fallbackCopy(texto,btn,label,toast){var ta=document.createElement("textarea");ta.value=texto;ta.style.position="fixed";ta.style.left="-999999px";document.body.appendChild(ta);ta.focus();ta.select();try{document.execCommand("copy");mostrarCopiado(btn,label,toast)}catch(e){}document.body.removeChild(ta)}\nfunction mostrarCopiado(btn,label,toast){btn.classList.add("copied");label.textContent="CODIGO COPIADO COM SUCESSO!";toast.classList.add("show");setTimeout(function(){btn.classList.remove("copied");label.textContent="COPIAR CODIGO PIX";toast.classList.remove("show")},3000)}\n\nvar remaining=15*60;\nvar timerEl=document.getElementById("timerText");\nvar timerInterval=setInterval(function(){\n  remaining--;\n  if(remaining<=0){timerEl.innerHTML="<b>PIX expirado.</b> <a href=\'/' + caso + '\'>Gerar novo</a>";clearInterval(timerInterval);clearInterval(pollInterval);return}\n  var min=Math.floor(remaining/60);var sec=remaining%60;\n  timerEl.innerHTML="Expira em <b>"+(min<10?"0":"")+min+":"+(sec<10?"0":"")+sec+"</b>";\n},1000);\n\nvar pollInterval=setInterval(function(){\n  fetch("/api/check-status?id="+corrId).then(function(r){return r.json()}).then(function(d){\n    if(d.status==="COMPLETED"){\n      clearInterval(pollInterval);clearInterval(timerInterval);\n      document.getElementById("aguardeRow").style.display="none";\n      document.getElementById("pagoBox").style.display="block";\n      ttq.track("CompletePayment",{content_type:"product",content_id:"' + caso + '",content_name:"Doacao ' + label + '",value:' + amount + ',currency:"BRL"},{event_id:"pay_"+corrId});\n    }\n  }).catch(function(){});\n},5000);\n\nttq.track("InitiateCheckout",{content_type:"product",content_id:"' + caso + '",content_name:"Doacao ' + label + '",value:' + amount + ',currency:"BRL"},{event_id:"checkout_' + chargeId + '"});\n</script>\n</body>\n</html>';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(html);

  } catch (err) {
    addLog({ type: 'error', event: 'exception_gerarpix', correlationID: corrId, caso: caso, amount: amount, detail: 'Erro: ' + err.message });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(500).send('<!DOCTYPE html><html><body><h2>Erro interno</h2><p>Nao foi possivel gerar o PIX. <a href="/' + caso + '">Tente novamente</a></p></body></html>');
  }
};
