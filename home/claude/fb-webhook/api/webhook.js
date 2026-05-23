const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const VERIFY_TOKEN = process.env.FB_VERIFY_TOKEN || 'crm_verify_2024';

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      return res.status(200).send(challenge);
    }
    return res.status(403).send('Forbidden');
  }

  if (req.method === 'POST') {
    try {
      const body = req.body;
      if (body.object === 'page') {
        for (const entry of body.entry || []) {
          for (const change of entry.changes || []) {
            if (change.field === 'leadgen') {
              const leadgenId = change.value.leadgen_id;
              const formId = change.value.form_id;
              const adId = change.value.ad_id;

              const fbRes = await fetch(
                `https://graph.facebook.com/v19.0/${leadgenId}?access_token=${process.env.FB_PAGE_ACCESS_TOKEN}`
              );
              const fbData = await fbRes.json();

              if (fbData.field_data) {
                const f = {};
                fbData.field_data.forEach(field => { f[field.name] = field.values[0]; });

                const { data: config } = await supabase
                  .from('fb_form_configs')
                  .select('*')
                  .eq('form_id', formId)
                  .maybeSingle();

                await supabase.from('crm_leads').insert({
                  client_name: f['full_name'] || f['ismingiz'] || f['first_name'] || '—',
                  phone: f['phone_number'] || f['phone'] || '—',
                  product_name: f['mahsulot_nomi'] || f['product'] || '—',
                  seller_name: config?.seller_name || '—',
                  shop_name: config?.shop_name || '—',
                  campaign_name: 'Facebook',
                  status: 'Новый лид',
                });
              }
            }
          }
        }
      }
      return res.status(200).json({ status: 'ok' });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }
  return res.status(405).send('Method Not Allowed');
};
