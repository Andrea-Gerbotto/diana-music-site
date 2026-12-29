// Crea una sessione Stripe Checkout con tutto il carrello.
// La chiave segreta sta solo nella variabile d'ambiente STRIPE_SECRET_KEY.

// I prezzi (in centesimi) si decidono qui: quelli inviati dal browser non contano.
// Se cambi un prezzo in merch.html, cambialo anche qui.
const CATALOGO = {
  maglietta: { nome: 'Maglietta dell’album', prezzo: 3500, taglie: ['S', 'M', 'L', 'XL'] },
  felpa: { nome: 'Felpa con cappuccio “Debut”', prezzo: 6500, taglie: ['S', 'M', 'L', 'XL'] },
  vinile: { nome: 'Vinile in edizione limitata', prezzo: 3000, taglie: [''] },
  poster: { nome: 'Poster con la copertina dell’album', prezzo: 2000, taglie: [''] },
  cappellino: { nome: 'Cappellino classico da papà', prezzo: 2500, taglie: ['Taglia unica'] },
};
const VALUTA = 'usd';
const PAESI = ['IT', 'SM', 'CH', 'FR', 'DE', 'ES', 'AT', 'US']; // dove si spedisce

const errore = (messaggio, status) => Response.json({ errore: messaggio }, { status });

export default async (req) => {
  if (req.method !== 'POST') return errore('Metodo non consentito', 405);

  const chiave = process.env.STRIPE_SECRET_KEY;
  if (!chiave) return errore('STRIPE_SECRET_KEY non configurata', 500);

  let articoli;
  try {
    ({ articoli } = await req.json());
  } catch {
    return errore('Richiesta non valida', 400);
  }
  if (!Array.isArray(articoli) || articoli.length === 0 || articoli.length > 20) {
    return errore('Carrello non valido', 400);
  }

  const origine = new URL(req.url).origin;
  const dati = new URLSearchParams({
    mode: 'payment',
    success_url: `${origine}/thanks.html?da=carrello`,
    cancel_url: `${origine}/merch.html`,
  });
  PAESI.forEach((paese, i) => dati.set(`shipping_address_collection[allowed_countries][${i}]`, paese));

  for (const [i, voce] of articoli.entries()) {
    const prodotto = Object.hasOwn(CATALOGO, voce?.id) ? CATALOGO[voce.id] : null;
    const { taglia, quantita } = voce ?? {};
    if (!prodotto || !prodotto.taglie.includes(taglia) || !Number.isInteger(quantita) || quantita < 1 || quantita > 99) {
      return errore('Articolo non valido', 400);
    }
    const riga = `line_items[${i}]`;
    dati.set(`${riga}[quantity]`, quantita);
    dati.set(`${riga}[price_data][currency]`, VALUTA);
    dati.set(`${riga}[price_data][unit_amount]`, prodotto.prezzo);
    // la taglia nel nome si legge sia al pagamento sia nella dashboard
    dati.set(`${riga}[price_data][product_data][name]`,
      taglia && taglia !== 'Taglia unica' ? `${prodotto.nome} (taglia ${taglia})` : prodotto.nome);
  }

  const risposta = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${chiave}` },
    body: dati,
  });
  const sessione = await risposta.json();

  if (!risposta.ok) {
    console.error('Stripe:', sessione.error?.message);
    return errore('Pagamento non disponibile', 502);
  }
  return Response.json({ url: sessione.url });
};

export const config = { path: '/api/checkout' };
