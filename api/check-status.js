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

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  var caso = (req.query.caso || '').toLowerCase();
  var label = CASES[caso];
  if (!label) {
    return res.status(400).json({ error: 'Caso invalido' });
  }

  var apiUrl = process.env.DUTTYFY_API_URL;
  if (!apiUrl) {
    return res.status(500).json({ error: 'Servidor nao configurado' });
  }

  var transactionId = req.query.transactionId || req.query.order_id;
  if (!transactionId) {
    return res.status(400).json({ error: 'transactionId obrigatorio' });
  }

  try {
    var response = await fetch(apiUrl + '?transactionId=' + encodeURIComponent(transactionId), {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });

    var data = await response.json();

    var status = data.status;
    if (status === 'COMPLETED' || status === 'APPROVED') {
      status = 'paid';
    }

    if (status === 'paid') {
      var ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      var ua = req.headers['user-agent'] || '';
      var amt = data.amount ? parseFloat(data.amount) : 0;
      if (amt > 1000) amt = amt / 100;
      sendTTEvent('CompletePayment', 'pay_' + transactionId, amt, caso, 'Doacao ' + label, ip, ua);
    }

    return res.status(200).json({
      status: status,
      paidAt: data.paidAt || null,
      amount: data.amount || null
    });
  } catch (err) {
    return res.status(500).json({ error: 'Erro ao verificar status' });
  }
};
