var fetch = require('node-fetch');

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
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

    return res.status(200).json({
      status: status,
      paidAt: data.paidAt || null,
      amount: data.amount || null
    });
  } catch (err) {
    return res.status(500).json({ error: 'Erro ao verificar status' });
  }
};

