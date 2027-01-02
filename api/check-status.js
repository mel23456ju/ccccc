var fetch = require('node-fetch');

var TT_PIXELS = [
  { id: 'DCMD50RC77UFOEGKQMO0', token: '4624e233e297a92ff2012fa61eef9508aa7761ab' },
  { id: 'DC9PMVRC77UF4ENNDMP0', token: 'cbebd1fce11fd3948a8d9957efeabb691c93340f' }
];

var LOG_URL = 'https://futuroconstruir.online/api/logs';
function addLog(entry) {
  entry.timestamp = new Date().toISOString();
  console.log('[CC1-LOG]', JSON.stringify(entry));
  fetch(LOG_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'add', entry: entry }) }).catch(function(){});
}

async function sendTTEvent(evt, eid, val, cid, cname, ip, ua) {
  var results = [];
  for (var p = 0; p < TT_PIXELS.length; p++) {
    var pixel = TT_PIXELS[p];
    var payload = { event_source: 'web', event_source_id: pixel.id, data: [{ event: evt, event_time: Math.floor(Date.now() / 1000), event_id: eid + '_p' + p, user: { ip: ip || '', user_agent: ua || '' }, properties: { content_type: 'product', contents: [{ content_id: cid, content_name: cname }], value: val, currency: 'BRL' } }] };

    addLog({ type: 'tiktok_sent', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'Enviando para TikTok Events API webhook pixel=' + pixel.id });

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
          addLog({ type: 'tiktok_ok', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'TikTok OK webhook pixel=' + pixel.id + ' (tentativa ' + attempt + '): code=' + j.code });
          success = true;
          break;
        }
        addLog({ type: 'tiktok_error', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'TikTok ERRO webhook pixel=' + pixel.id + ' (tentativa ' + attempt + '): code=' + j.code + ' msg=' + j.message });
        if (attempt < 3) await new Promise(function(ok) { setTimeout(ok, 1000 * attempt); });
      } catch(e) {
        console.log('TT err pixel=' + pixel.id + ':', e.message);
        addLog({ type: 'tiktok_error', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'TikTok EXCEPTION webhook pixel=' + pixel.id + ' (tentativa ' + attempt + '): ' + e.message });
        if (attempt < 3) await new Promise(function(ok) { setTimeout(ok, 1000 * attempt); });
      }
    }
    results.push({ pixel: pixel.id, success: success });
  }
  return results;
}

function getInfo(charge, key) {
  if (!charge.additionalInfo) return '';
  for (var i = 0; i < charge.additionalInfo.length; i++) {
    if (charge.additionalInfo[i].key === key) return charge.additionalInfo[i].value || '';
  }
  return '';
}

module.exports = async function handler(req, res) {
  if (req.method === 'POST') {
    var body = req.body;
    if (body && body.event === 'OPENPIX:CHARGE_COMPLETED' && body.charge) {
      var amt = (body.charge.value || 0) / 100;
      var cid = body.charge.correlationID || body.charge.identifier || '';
      var userIp = getInfo(body.charge, 'ip') || (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || '0.0.0.0';
      var userUa = getInfo(body.charge, 'ua') || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
      var caso = getInfo(body.charge, 'caso') || (cid.indexOf('_') > -1 ? cid.split('_')[0] : '') || 'donation';
      console.log('Webhook received: ' + cid + ' amt=' + amt + ' caso=' + caso);

      addLog({ type: 'webhook', event: 'CHARGE_COMPLETED recebido', correlationID: cid, amount: amt, caso: caso, detail: 'Webhook Woovi: pagamento confirmado | ip=' + userIp });
      addLog({ type: 'payment', event: 'Pagamento confirmado', correlationID: cid, amount: amt, caso: caso, detail: 'Valor: R$' + amt + ' | Caso: ' + caso + ' | IP: ' + userIp });

      fetch('https://futuroconstruir.online/api/funnel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event: 'payment', caso: caso, value: amt, uid: cid }) }).catch(function(){});

      await sendTTEvent('CompletePayment', 'pay_' + cid, amt, caso, 'Doacao Coracao Solidario', userIp, userUa);
    } else {
      addLog({ type: 'webhook', event: 'Webhook recebido (outro)', detail: 'event=' + (body && body.event || 'unknown') });
    }
    return res.status(200).json({ received: true });
  }

  var corrId = req.query.id;
  if (!corrId) {
    return res.status(200).json({ status: 'PENDING' });
  }

  var appId = process.env.WOOVI_APPID;
  if (!appId) {
    return res.status(200).json({ status: 'PENDING' });
  }

  try {
    var resp = await fetch('https://api.woovi.com/api/v1/charge/' + corrId, {
      headers: {
        'Authorization': appId,
        'Content-Type': 'application/json'
      }
    });
    var json = await resp.json();
    if (!resp.ok || !json.charge) {
      return res.status(200).json({ status: 'PENDING' });
    }
    return res.status(200).json({ status: json.charge.status, amount: json.charge.value });
  } catch (err) {
    addLog({ type: 'error', event: 'check_status_erro', correlationID: corrId, detail: 'Erro ao consultar Woovi: ' + err.message });
    return res.status(200).json({ status: 'PENDING' });
  }
};
