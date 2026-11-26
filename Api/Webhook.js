// api/webhook.js
export default async function handler(req, res) {
  const VERIFY_TOKEN = process.env.VERIFY_TOKEN;

  // Verifikasi dari Meta
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      return res.status(200).send(challenge);
    }
    return res.status(403).send('Forbidden');
  }

  // Terima pesan WA
  if (req.method === 'POST') {
    try {
      const entry = req.body.entry?.[0];
      const changes = entry?.changes?.[0];
      const msg = changes?.value?.messages?.[0];
      if (!msg || msg.type !== 'text') return res.status(200).send('OK');

      const from = msg.from;
      const text = msg.text.body.trim();
      const lower = text.toLowerCase();

      const WA_TOKEN = process.env.WHATSAPP_TOKEN;
      const PHONE_ID = process.env.PHONE_NUMBER_ID;
      const SUPABASE_URL = process.env.SUPABASE_URL;
      const SUPABASE_KEY = process.env.SUPABASE_KEY;

      const sendWA = async (body) => {
        await fetch(`https://graph.facebook.com/v21.0/${PHONE_ID}/messages`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ messaging_product: 'whatsapp', to: from, type: 'text', text: { body } })
        });
      };

      // Cek saldo
      if (lower === 'saldo' || lower === 'cek') {
        const r = await fetch(`${SUPABASE_URL}/rest/v1/transactions?select=amount,type`, {
          headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` }
        });
        const data = await r.json();
        let masuk = 0, keluar = 0;
        data.forEach(t => t.type === 'income' ? masuk += t.amount : keluar += t.amount);
        await sendWA(`💰 Saldo lu: Rp ${(masuk - keluar).toLocaleString('id-ID')}\nMasuk: Rp ${masuk.toLocaleString('id-ID')}\nKeluar: Rp ${keluar.toLocaleString('id-ID')}`);
        return res.status(200).send('OK');
      }

      // Format: Beli kopi 20000 / Gaji 5000000
      const match = text.match(/^(.+?)\s+(\d[\d.,]*)$/);
      if (!match) {
        await sendWA(`Format salah, Met.\nCoba: Beli kopi 20000\nAtau ketik: saldo`);
        return res.status(200).send('OK');
      }

      let desc = match[1].trim();
      let amount = parseInt(match[2].replace(/[.,]/g, ''));
      let type = 'expense';
      if (/gaji|transfer|dapat|bonus|jual/i.test(desc)) type = 'income';

      await fetch(`${SUPABASE_URL}/rest/v1/transactions`, {
        method: 'POST',
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ description: desc, amount, type, source: 'whatsapp' })
      });

      await sendWA(`✅ Kecatat, Met!\n${type === 'income' ? '💵 Masuk' : '💸 Keluar'}: ${desc} - Rp ${amount.toLocaleString('id-ID')}\nKetik "saldo" buat cek saldo.`);
      return res.status(200).send('OK');
    } catch (e) { console.error(e); return res.status(200).send('OK'); }
  }
  return res.status(405).send('Method Not Allowed');
        }
