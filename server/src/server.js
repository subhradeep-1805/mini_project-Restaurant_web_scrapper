import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { MongoClient, ObjectId } from 'mongodb';
import { lookup } from 'node:dns/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ipaddr from 'ipaddr.js';

const app = express();
const port = Number(process.env.PORT || 5000);
const mongoUri = process.env.MONGO_URI;
const client = mongoUri ? new MongoClient(mongoUri, { serverSelectionTimeoutMS: 8000 }) : null;
let records;

app.disable('x-powered-by');
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '20kb' }));

function isPublicAddress(address) {
  try {
    const parsed = ipaddr.parse(address);
    if (parsed.kind() === 'ipv6' && parsed.range() === 'rfc6052' && parsed.match(ipaddr.parseCIDR('64:ff9b::/96'))) {
      const [high, low] = parsed.parts.slice(-2);
      const embeddedIpv4 = `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
      return ipaddr.parse(embeddedIpv4).range() === 'unicast';
    }
    return ipaddr.process(address).range() === 'unicast';
  } catch {
    return false;
  }
}

async function validatePublicUrl(input) {
  let url;
  try { url = new URL(input); } catch { throw Object.assign(new Error('Enter a valid website URL.'), { status: 400 }); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw Object.assign(new Error('Only public HTTP or HTTPS website URLs are supported.'), { status: 400 });
  }
  const hostname = url.hostname.toLowerCase();
  if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local')) {
    throw Object.assign(new Error('That address is not a public website.'), { status: 400 });
  }
  const literal = hostname.startsWith('[') ? hostname.slice(1, -1) : hostname;
  if (ipaddr.isValid(literal)) {
    if (!isPublicAddress(literal)) throw Object.assign(new Error('That address is not a public website.'), { status: 400 });
  } else {
    let addresses;
    try { addresses = await lookup(hostname, { all: true, verbatim: true }); }
    catch { throw Object.assign(new Error('The website address could not be found.'), { status: 400 }); }
    if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address))) {
      throw Object.assign(new Error('That address does not resolve to a public website.'), { status: 400 });
    }
  }
  url.hash = '';
  return url;
}

async function fetchPage(startUrl) {
  let target = startUrl;
  for (let redirects = 0; redirects <= 4; redirects += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(target, {
        signal: controller.signal,
        redirect: 'manual',
        headers: { 'user-agent': 'RestaurantWebScrapper/1.0 (restaurant information preview)', accept: 'text/html,application/xhtml+xml' },
      });
      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location');
        if (!location || redirects === 4) throw Object.assign(new Error('The website redirected too many times.'), { status: 422 });
        target = await validatePublicUrl(new URL(location, target).href);
        continue;
      }
      if (!response.ok) throw Object.assign(new Error(`The website responded with HTTP ${response.status}.`), { status: 422 });
      const type = response.headers.get('content-type') || '';
      if (!type.includes('text/html') && !type.includes('application/xhtml+xml')) throw Object.assign(new Error('That address does not serve a web page.'), { status: 422 });
      const declaredLength = Number(response.headers.get('content-length') || 0);
      if (declaredLength > 3_000_000) throw Object.assign(new Error('That page is too large to process.'), { status: 422 });
      const reader = response.body?.getReader();
      if (!reader) throw Object.assign(new Error('The website returned an empty page.'), { status: 422 });
      const chunks = [];
      let size = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > 3_000_000) {
          await reader.cancel();
          throw Object.assign(new Error('That page is too large to process.'), { status: 422 });
        }
        chunks.push(value);
      }
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
      return { html: new TextDecoder().decode(bytes), url: target.href };
    } catch (error) {
      if (error.status) throw error;
      const message = error.name === 'AbortError' ? 'The website took too long to respond.' : 'Could not reach that website.';
      throw Object.assign(new Error(message), { status: 422 });
    } finally { clearTimeout(timer); }
  }
  throw Object.assign(new Error('Could not load that website.'), { status: 422 });
}

function textOf(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6]|section|article|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/gi, '&').replace(/&quot;|&#34;/gi, '"').replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/[\t\f\r ]+/g, ' ').replace(/\n\s+/g, '\n').trim();
}

function extractPage(html, url) {
  const title = textOf(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] || '') || new URL(url).hostname;
  const bodyText = textOf(html).slice(0, 250_000);
  const lower = `${title} ${bodyText}`.toLowerCase();
  const signals = [
    /\brestaurant\b|\bbistro\b|\bcafe\b|\bcafé\b|\beatery\b|\bdiner\b|\bpizzeria\b|\b trattoria\b/.test(lower),
    /\b(menu|order online|reservations?|book a table|dine[- ]in|takeout|takeaway|food|cuisine|chef|hours|opening hours)\b/.test(lower),
    /"@type"\s*:\s*"(?:restaurant|foodestablishment|cafeorcoffeehouse|fastfoodrestaurant)"/i.test(html),
  ].filter(Boolean).length;
  if (signals < 2) throw Object.assign(new Error('Invalid restaurant website. We could not find enough restaurant or menu information on this page.'), { status: 422 });

  const headings = [...html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1\s*>/gi)]
    .map(([, level, content]) => ({ level: Number(level), text: textOf(content) })).filter((h) => h.text).slice(0, 40);
  const links = [...html.matchAll(/<a\b([^>]*?)href\s*=\s*(["'])(.*?)\2[^>]*>([\s\S]*?)<\/a\s*>/gi)]
    .map(([, , , href, label]) => {
      try { return { text: textOf(label).slice(0, 120) || 'Open page', url: new URL(href, url).href }; } catch { return null; }
    }).filter((link) => link && ['http:', 'https:'].includes(new URL(link.url).protocol)).slice(0, 80);
  const metaDescription = html.match(/<meta\b(?=[^>]*\bname\s*=\s*["']description["'])(?=[^>]*\bcontent\s*=\s*(["'])(.*?)\1)[^>]*>/i)?.[2] || '';
  const menuTerms = /\b(menu|appetizers?|starters?|entrees?|mains?|desserts?|drinks|beverages|specials?|sides|breakfast|lunch|dinner)\b/i;
  const menuItems = [...new Set(bodyText.split(/[\n•|]/).map((line) => line.trim()).filter((line) => line.length > 2 && line.length < 100 && menuTerms.test(line)))].slice(0, 40);
  const phone = bodyText.match(/(?:\+?\d[\d\s().-]{7,}\d)/)?.[0]?.trim() || '';
  const email = bodyText.match(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/)?.[0] || '';
  return { url, pageTitle: title.slice(0, 240), description: textOf(metaDescription).slice(0, 500), headings, links, menuItems, phone, email, scrapedDate: new Date() };
}

app.get('/api/health', async (_req, res) => {
  try {
    await client.db().command({ ping: 1 });
    res.json({ status: 'ok', database: 'connected' });
  } catch { res.status(503).json({ status: 'degraded', database: 'disconnected' }); }
});

app.get('/api/scrapes', async (_req, res, next) => {
  try { res.json(await records.find({}, { projection: { html: 0 } }).sort({ scrapedDate: -1 }).limit(100).toArray()); }
  catch (error) { next(error); }
});

app.get('/api/scrapes/:id', async (req, res, next) => {
  if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ message: 'Invalid record ID.' });
  try {
    const record = await records.findOne({ _id: new ObjectId(req.params.id) });
    if (!record) return res.status(404).json({ message: 'Restaurant record not found.' });
    res.json(record);
  } catch (error) { next(error); }
});

app.post('/api/scrapes', async (req, res, next) => {
  try {
    if (typeof req.body?.url !== 'string' || req.body.url.length > 2048) return res.status(400).json({ message: 'Enter a website URL under 2,048 characters.' });
    const safeUrl = await validatePublicUrl(req.body.url.trim());
    const page = await fetchPage(safeUrl);
    const record = extractPage(page.html, page.url);
    const result = await records.insertOne(record);
    res.status(201).json({ message: 'Restaurant page scraped and saved.', record: { _id: result.insertedId, ...record } });
  } catch (error) { next(error); }
});

app.use((error, _req, res, _next) => {
  console.error(error.message);
  res.status(error.status || 500).json({ message: error.status ? error.message : 'Something went wrong while processing the restaurant website.' });
});

async function start() {
  if (!mongoUri) throw new Error('MONGO_URI is required. Create server/.env from server/.env.example.');
  await client.connect();
  const db = client.db(process.env.DB_NAME || 'restaurant_scrapper');
  await db.command({ ping: 1 });
  records = db.collection('restaurant_scrapes');
  await records.createIndex({ scrapedDate: -1 });
  app.listen(port, () => console.log(`Restaurant scraper API listening on port ${port}; MongoDB connected.`));
}

export { extractPage, fetchPage, validatePublicUrl };

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  start().catch((error) => { console.error(`Startup failed: ${error.message}`); process.exit(1); });
}
