var fetch = require('node-fetch');

var TT_PIXEL = 'DC9PMVRC77UF4ENNDMP0';
var TT_TOKEN = 'e298eee00298492a050a139451e9df25252beb13';
function sendTTEvent(evt, eid, val, cid, cname, ip, ua) {
  fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Access-Token': TT_TOKEN },
    body: JSON.stringify({ event_source: 'web', event_source_id: TT_PIXEL, data: [{ event: evt, event_time: Math.floor(Date.now() / 1000), event_id: eid, user: { ip: ip, user_agent: ua }, properties: { contents: [{ content_id: cid, content_name: cname }], value: val, currency: 'BRL' } }] })
  }).catch(function() {});
}

var CASES = {
  nicolas: 'Nicolas', felipe: 'Felipe', guilherme: 'Guilherme',
  fernanda: 'Fernanda', vitoria: 'Vitoria', florisbela: 'Florisbela',
  giliane: 'Giliane',
  kauan: 'Kauan'
};

function gerarCPF() {
  var n = [];
  for (var i = 0; i < 9; i++) n.push(Math.floor(Math.random() * 10));
  var d1 = 0;
  for (var i = 0; i < 9; i++) d1 += n[i] * (10 - i);
  d1 = 11 - (d1 % 11);
  if (d1 >= 10) d1 = 0;
  n.push(d1);
  var d2 = 0;
  for (var i = 0; i < 10; i++) d2 += n[i] * (11 - i);
  d2 = 11 - (d2 % 11);
  if (d2 >= 10) d2 = 0;
  n.push(d2);
  return n.join('');
}

module.exports = async function handler(req, res) {
  var caso = (req.query.caso || '').toLowerCase();
  var label = CASES[caso];
  if (!label) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(400).send('<!DOCTYPE html><html><body><h2>Caso invalido</h2></body></html>');
  }

  var amount = parseFloat(req.query.amount) || 0;
  var nome = req.query.nome || 'Doador Anonimo';
  var telefone = req.query.telefone || '+5511000000000';

  if (amount < 1 || amount > 10000) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(400).send('<!DOCTYPE html><html><body><h2>Valor invalido</h2><p><a href="/' + caso + '">Voltar</a></p></body></html>');
  }

  var apiUrl = process.env.DUTTYFY_API_URL;
  if (!apiUrl) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(500).send('<!DOCTYPE html><html><body><h2>Servidor nao configurado</h2><p><a href="/' + caso + '">Voltar</a></p></body></html>');
  }

  var amountCents = Math.round(amount * 100);
  var cpf = gerarCPF();

  var payload = {
    amount: amountCents,
    customer: {
      name: nome,
      document: cpf,
      email: 'doador@construindofuturo.org',
      phone: (function(t){ var p=t.replace(/\D/g,''); if(p.length>11&&p.startsWith('55'))p=p.substring(2); return (p.length>=10&&p.length<=11)?p:'11000000000'; })(telefone)
    },
    item: {
      title: 'Doacao - Ajude ' + (caso === 'nicolas' || caso === 'felipe' || caso === 'guilherme' ? 'o ' : 'a ') + label + ' - Coracao Solidario',
      price: amountCents,
      quantity: 1
    },
    paymentMethod: 'PIX'
  };

  try {
    var tentativas = 3;
    var response;
    for (var i = 0; i < tentativas; i++) {
      response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (response.status < 500 || i === tentativas - 1) break;
      await new Promise(function(r) { setTimeout(r, Math.pow(2, i) * 1000); });
    }

    var data = await response.json();

    if (!response.ok || !data.pixCode) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(500).send('<!DOCTYPE html><html><body><h2>Erro ao gerar PIX</h2><p>' + (data.message || 'Tente novamente') + '</p><p><a href="/' + caso + '">Voltar</a></p></body></html>');
    }

    var pixCode = data.pixCode;
    var transactionId = data.transactionId || '';
    var qrUrl = 'https://quickchart.io/qr?size=300&text=' + encodeURIComponent(pixCode);

    var clientIp = (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    var clientUA = req.headers['user-agent'] || '';
    sendTTEvent('InitiateCheckout', 'checkout_' + transactionId, amount, caso, 'Doacao ' + label, clientIp, clientUA);

    var utmParams = '';
    ['utm_source','utm_campaign','utm_medium','utm_content','utm_term'].forEach(function(k) {
      if (req.query[k]) utmParams += '&' + k + '=' + encodeURIComponent(req.query[k]);
    });

    var artigo = (caso === 'nicolas' || caso === 'felipe' || caso === 'guilherme') ? 'o ' : 'a ';
    var valorFmt = amount.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

    var html = '<!DOCTYPE html>\n<html lang="pt-BR">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1.0, minimum-scale=1.0">\n<title>Quase la! — Coracao Solidario</title>\n<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;600;700;800;900&display=swap" rel="stylesheet">\n<style>\n:root{--azul:#1a3260;--azul-escuro:#0f1f3d;--azul-luz:#eef2f7;--amarelo:#F58220;--verde:#28a745;--verde-hover:#218838;--verde-sombra:#1e7e34;--vermelho:#FF3B30;--fundo:#FDFBF7;--branco:#fff;--txt:#111814;--txt2:#4F5E55;--borda:#E0E5E2;--raio:10px;--font:\'Manrope\',sans-serif}\n*,*::before,*::after{margin:0;padding:0;box-sizing:border-box}\nhtml{overflow-x:hidden}\nbody{font-family:var(--font);background:var(--fundo);color:var(--txt);min-height:100vh;display:flex;flex-direction:column;align-items:center;-webkit-font-smoothing:antialiased;line-height:1.6}\nh1,h2{font-weight:800;letter-spacing:-.02em;line-height:1.1}\nbutton{cursor:pointer;border:none;background:none;font-family:inherit}\nimg{max-width:100%;height:auto;display:block}\n.page-top{width:100%;background:radial-gradient(ellipse 120% 80% at 50% -20%,var(--azul) 0%,var(--azul-escuro) 100%);color:#fff;padding:2.5rem 1.5rem 3.6rem;display:flex;flex-direction:column;align-items:center;text-align:center;position:relative;overflow:hidden}\n.page-top::before{content:\'\';position:absolute;inset:0;background-image:radial-gradient(rgba(255,255,255,.08) 1.2px,transparent 1.2px);background-size:26px 26px;mask-image:linear-gradient(to bottom,black,transparent 80%);-webkit-mask-image:linear-gradient(to bottom,black,transparent 80%);pointer-events:none}\n.top-onda{position:absolute;left:0;right:0;bottom:-1px;line-height:0;pointer-events:none}\n.top-onda svg{width:100%;height:38px;display:block}\n.valor-badge{display:inline-flex;align-items:center;gap:9px;background:#fff;border-radius:50px;padding:7px 22px 7px 14px;margin-bottom:1.3rem}\n.valor-badge .ico{font-size:1.3rem}\n.valor-badge .valtxt{font-weight:800;font-size:1.15rem;color:var(--azul-escuro)}\n.page-top h1{font-size:1.5rem;margin-bottom:.7rem;line-height:1.15}\n.page-top p{font-size:.95rem;opacity:.88;max-width:420px}\n.card{background:#fff;border-radius:16px;box-shadow:0 4px 24px rgba(0,0,0,.07);max-width:440px;width:92%;margin:-2.2rem auto 2rem;padding:2rem 1.6rem;text-align:center;position:relative;z-index:2}\n.card h2{font-size:1.1rem;color:var(--azul-escuro);margin-bottom:.2rem}\n.card .sub{font-size:.85rem;color:var(--txt2);margin-bottom:1.4rem}\n.qr-box{background:var(--azul-luz);border-radius:14px;padding:1.3rem;display:inline-block;margin-bottom:1.2rem}\n.qr-box img{border-radius:8px}\n.copy-row{display:flex;align-items:center;gap:8px;margin-bottom:1.1rem}\n.copy-row input{flex:1;font-family:monospace;font-size:.72rem;padding:10px 12px;border:1.5px solid var(--borda);border-radius:8px;color:var(--txt);background:var(--azul-luz);text-overflow:ellipsis;overflow:hidden;white-space:nowrap}\n.copy-btn{display:flex;align-items:center;gap:6px;padding:10px 18px;border-radius:8px;background:var(--azul);color:#fff;font-weight:700;font-size:.82rem;white-space:nowrap;transition:background .2s}\n.copy-btn:hover{background:var(--azul-escuro)}\n.copy-btn.copied{background:var(--verde)}\n.copy-btn svg{width:18px;height:18px;stroke:currentColor;fill:none;stroke-width:2}\n.timer-row{display:flex;align-items:center;justify-content:center;gap:7px;font-size:.85rem;color:var(--txt2);margin-bottom:.7rem}\n.timer-row svg{width:16px;height:16px;stroke:var(--txt2);fill:none;stroke-width:2}\n.aguarde-row{display:flex;align-items:center;justify-content:center;gap:8px;font-size:.82rem;color:var(--txt2);padding:10px 0}\n.aguarde-spinner{width:18px;height:18px;border:2.5px solid var(--borda);border-top-color:var(--azul);border-radius:50%;animation:spin .7s linear infinite}\n@keyframes spin{to{transform:rotate(360deg)}}\n.steps-row{display:flex;justify-content:center;gap:0;margin-bottom:1.4rem;padding:0 .5rem}\n.step-item{display:flex;align-items:center;gap:6px;font-size:.78rem;color:var(--txt2);font-weight:600}\n.step-num{width:24px;height:24px;border-radius:50%;background:var(--azul-luz);color:var(--azul);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:.75rem}\n.step-item+.step-item::before{content:\'\';display:block;width:28px;height:2px;background:var(--borda);margin:0 4px}\n.toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%) translateY(80px);background:var(--verde);color:#fff;padding:12px 28px;border-radius:50px;font-weight:700;font-size:.88rem;box-shadow:0 4px 20px rgba(40,167,69,.35);opacity:0;transition:all .35s ease;z-index:999;pointer-events:none}\n.toast.show{transform:translateX(-50%) translateY(0);opacity:1}\n.beneficiary-box{background:var(--azul-luz);border-radius:10px;padding:12px 16px;display:flex;align-items:center;gap:10px;margin-top:1rem;text-align:left}\n.beneficiary-box .b-icon{font-size:1.3rem}\n.beneficiary-box .b-label{font-size:.72rem;color:var(--txt2);line-height:1.3}\n.beneficiary-box .b-name{font-size:.82rem;font-weight:700;color:var(--azul-escuro)}\n@media(max-width:400px){.card{padding:1.4rem 1rem}.copy-row{flex-direction:column}.copy-btn{width:100%;justify-content:center}}\n</style>\n<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e+""]=+new Date,ttq._o=ttq._o||{},ttq._o[e+""]=n||{};n=document.createElement("script");n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};ttq.load("DC9PMVRC77UF4ENNDMP0");ttq.page()}(window,document,"ttq");</script>\n</head>\n<body>\n\n<section class="page-top">\n  <div class="valor-badge"><span class="ico">&#128154;</span><span class="valtxt">' + valorFmt + '</span></div>\n  <h1>Falta pouco para ajudar ' + artigo + label + '!</h1>\n  <p>Escaneie o QR Code ou copie o codigo para concluir sua doacao via PIX.</p>\n  <div class="top-onda"><svg viewBox="0 0 1440 54" preserveAspectRatio="none"><path d="M0 22L60 24C120 26 240 30 360 34C480 38 600 42 720 40C840 38 960 30 1080 26C1200 22 1320 22 1380 22L1440 22V54H0Z" fill="var(--fundo)"/></svg></div>\n</section>\n\n<div class="card">\n  <div class="steps-row">\n    <div class="step-item"><span class="step-num">1</span> Abra seu app</div>\n    <div class="step-item"><span class="step-num">2</span> Escaneie o QR</div>\n    <div class="step-item"><span class="step-num">3</span> Confirme</div>\n  </div>\n  <h2>Escaneie o QR Code</h2>\n  <p class="sub">Use o app do seu banco ou carteira digital</p>\n  <div class="qr-box"><img src="' + qrUrl + '" alt="QR Code PIX" width="260" height="260"></div>\n  <h2 style="margin-top:1rem">Ou copie o codigo PIX</h2>\n  <p class="sub">Cole no app do seu banco na opcao PIX Copia e Cola</p>\n  <div class="copy-row">\n    <input type="hidden" id="copia_cola" value="' + pixCode + '">\n    <input type="text" readonly value="' + pixCode + '" onclick="this.select()" style="flex:1;font-family:monospace;font-size:.72rem;padding:10px 12px;border:1.5px solid #E0E5E2;border-radius:8px;color:#111814;background:#eef2f7;text-overflow:ellipsis;overflow:hidden;white-space:nowrap">\n    <button id="copyBtn" class="copy-btn" onclick="copiarTexto()"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg><span class="copy-text">COPIAR CODIGO PIX</span></button>\n  </div>\n  <div class="timer-row"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg><span id="timerText">Expira em <b>15:00</b></span></div>\n  <div class="aguarde-row"><div class="aguarde-spinner"></div> Aguardando pagamento...</div>\n  <div class="beneficiary-box"><span class="b-icon">&#128737;</span><div><div class="b-label">Beneficiario</div><div class="b-name">Coracao Solidario</div></div></div>\n</div>\n\n<input type="hidden" id="transactionId" value="' + transactionId + '">\n<input type="hidden" id="donationAmount" value="' + amount + '">\n<div id="toast" class="toast">Codigo copiado!</div>\n\n<script>\nfunction copiarTexto(){\n  var texto=document.getElementById("copia_cola").value;\n  var btn=document.getElementById("copyBtn");\n  var label=btn.querySelector(".copy-text");\n  var toast=document.getElementById("toast");\n  if(navigator.clipboard&&window.isSecureContext){navigator.clipboard.writeText(texto).then(function(){mostrarCopiado(btn,label,toast)}).catch(function(){fallbackCopy(texto,btn,label,toast)})}else{fallbackCopy(texto,btn,label,toast)}\n}\nfunction fallbackCopy(texto,btn,label,toast){var ta=document.createElement("textarea");ta.value=texto;ta.style.position="fixed";ta.style.left="-999999px";document.body.appendChild(ta);ta.focus();ta.select();try{document.execCommand("copy");mostrarCopiado(btn,label,toast)}catch(e){}document.body.removeChild(ta)}\nfunction mostrarCopiado(btn,label,toast){btn.classList.add("copied");label.textContent="CODIGO COPIADO COM SUCESSO!";toast.classList.add("show");setTimeout(function(){btn.classList.remove("copied");label.textContent="COPIAR CODIGO PIX";toast.classList.remove("show")},3000)}\n\nvar orderId=document.getElementById("transactionId")?document.getElementById("transactionId").value:"";\nvar donationVal=document.getElementById("donationAmount")?parseFloat(document.getElementById("donationAmount").value):0;\nvar paymentConfirmed=false;\n\nfunction checkPaymentStatus(){\n  if(!orderId||paymentConfirmed)return;\n  var params="transactionId="+encodeURIComponent(orderId);\n  fetch("/api/check-status?caso=' + caso + '&"+params).then(function(r){return r.json()}).then(function(data){\n    if((data.status==="COMPLETED"||data.status==="paid")&&!paymentConfirmed){\n      paymentConfirmed=true;ttq.track("CompletePayment",{content_type:"product",content_id:"' + caso + '",content_name:"Doacao ' + label + '",value:donationVal,currency:"BRL"},{event_id:"pay_"+orderId});\n      var spinner=document.querySelector(".aguarde-spinner");var row=document.querySelector(".aguarde-row");\n      if(spinner)spinner.style.borderTopColor="#28a745";\n      if(row)row.innerHTML=\'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#28a745" stroke-width="3"><polyline points="20 6 9 17 4 12"></polyline></svg> Pagamento confirmado! Obrigado por ajudar ' + artigo + label + '\';\n    }\n  }).catch(function(){});\n}\nif(orderId)setInterval(checkPaymentStatus,5000);\n\nvar remaining=15*60;\nvar timerEl=document.getElementById("timerText");\nsetInterval(function(){\n  remaining--;\n  if(remaining<=0){timerEl.innerHTML="<b>PIX expirado.</b> <a href=\'/' + caso + '\'>Gerar novo</a>";return}\n  var min=Math.floor(remaining/60);var sec=remaining%60;\n  timerEl.innerHTML="Expira em <b>"+(min<10?"0":"")+min+":"+(sec<10?"0":"")+sec+"</b>";\n},1000);\n</script>\n</body>\n</html>';

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(200).send(html);

  } catch (err) {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.status(500).send('<!DOCTYPE html><html><body><h2>Erro interno</h2><p>Nao foi possivel gerar o PIX. <a href="/' + caso + '">Tente novamente</a></p></body></html>');
  }
};
