var fetch = require('node-fetch');
var logsModule = require('./logs');
var addLog = logsModule.addLog;

var TT_PIXEL = 'DCMD50RC77UFOEGKQMO0';
var TT_TOKEN = '775081f7f55db209792b3d96011a9194a1d13132';
async function sendTTEvent(evt, eid, val, cid, cname, ip, ua) {
  var payload = { event_source: 'web', event_source_id: TT_PIXEL, data: [{ event: evt, event_time: Math.floor(Date.now() / 1000), event_id: eid, user: { ip: ip || '', user_agent: ua || '' }, properties: { content_type: 'product', contents: [{ content_id: cid, content_name: cname }], value: val, currency: 'BRL' } }] };

  addLog({ type: 'tiktok_sent', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'Enviando para TikTok Events API (webhook)...' });

  for (var attempt = 1; attempt <= 3; attempt++) {
    try {
      var r = await fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'Access-Token': TT_TOKEN },
        body: JSON.stringify(payload)
      });
      var j = await r.json();
      console.log('TT ' + evt + ':', j.code, j.message);
      if (j.code === 0) {
        addLog({ type: 'tiktok_ok', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'TikTok OK webhook (tentativa ' + attempt + '): code=' + j.code });
        return { success: true };
      }
      addLog({ type: 'tiktok_error', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'TikTok ERRO webhook (tentativa ' + attempt + '): code=' + j.code + ' msg=' + j.message });
      if (attempt < 3) await new Promise(function(ok) { setTimeout(ok, 1000 * attempt); });
    } catch(e) {
      console.log('TT err:', e.message);
      addLog({ type: 'tiktok_error', event: evt, correlationID: eid, amount: val, caso: cid, detail: 'TikTok EXCEPTION webhook (tentativa ' + attempt + '): ' + e.message });
      if (attempt < 3) await new Promise(function(ok) { setTimeout(ok, 1000 * attempt); });
    }
  }
  return { success: false };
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
      var userIp = getInfo(body.charge, 'ip');
      var userUa = getInfo(body.charge, 'ua');
      var caso = getInfo(body.charge, 'caso') || 'donation';
      console.log('Webhook received: ' + cid + ' amt=' + amt + ' caso=' + caso);

      addLog({ type: 'webhook', event: 'CHARGE_COMPLETED recebido', correlationID: cid, amount: amt, caso: caso, detail: 'Webhook Woovi: pagamento confirmado | ip=' + userIp });
      addLog({ type: 'payment', event: 'Pagamento confirmado', correlationID: cid, amount: amt, caso: caso, detail: 'Valor: R$' + amt + ' | Caso: ' + caso + ' | IP: ' + userIp });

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
