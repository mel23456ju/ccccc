var fetch = require('node-fetch');

var TT_PIXEL = 'DCMD50RC77UFOEGKQMO0';
var TT_TOKEN = '775081f7f55db209792b3d96011a9194a1d13132';
function sendTTEvent(evt, eid, val, cid, cname, ip, ua) {
  fetch('https://business-api.tiktok.com/open_api/v1.3/event/track/', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Access-Token': TT_TOKEN },
    body: JSON.stringify({ event_source: 'web', event_source_id: TT_PIXEL, data: [{ event: evt, event_time: Math.floor(Date.now() / 1000), event_id: eid, user: { ip: ip || '', user_agent: ua || '' }, properties: { content_type: 'product', contents: [{ content_id: cid, content_name: cname }], value: val, currency: 'BRL' } }] })
  }).then(function(r){ return r.json(); }).then(function(j){ console.log('TT ' + evt + ':', j.code, j.message); }).catch(function(e){ console.log('TT err:', e.message); });
}

var FB_PIXEL = '4845119379089862';
var FB_TOKEN = process.env.FB_TOKEN || '';
async function sendFBEvent(evName, val, evId, ip, ua) {
  if (!FB_TOKEN) return;
  try {
    await fetch('https://graph.facebook.com/v18.0/' + FB_PIXEL + '/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        data: [{ event_name: evName, event_time: Math.floor(Date.now() / 1000), event_id: evId, action_source: 'website', user_data: { client_ip_address: ip || '', client_user_agent: ua || '' }, custom_data: { value: val, currency: 'BRL', content_type: 'product' } }],
        access_token: FB_TOKEN
      })
    });
  } catch(e) { console.log('FB err:', e.message); }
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
      var utmSource = (getInfo(body.charge, 'utm_source') || '').toLowerCase();
      var isTT = utmSource.indexOf('tiktok') >= 0 || utmSource.indexOf('tt') >= 0;
      var isFb = utmSource.indexOf('facebook') >= 0 || utmSource.indexOf('fb') >= 0 || utmSource.indexOf('meta') >= 0 || utmSource.indexOf('ig') >= 0 || utmSource.indexOf('instagram') >= 0;
      console.log('Webhook received: ' + cid + ' amt=' + amt + ' caso=' + caso + ' utm_source=' + utmSource);

      if (isTT || (!isFb && !utmSource)) {
        sendTTEvent('CompletePayment', 'pay_' + cid, amt, caso, 'Doacao Coracao Solidario', userIp, userUa);
        console.log('Fired TikTok for: ' + cid);
      }
      if (isFb) {
        await sendFBEvent('Purchase', amt, 'pay_' + cid, userIp, userUa);
        console.log('Fired FB for: ' + cid);
      }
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
    return res.status(200).json({ status: 'PENDING' });
  }
};
