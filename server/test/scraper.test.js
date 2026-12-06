import test from 'node:test';
import assert from 'node:assert/strict';
import { extractPage, validatePublicUrl } from '../src/server.js';

const restaurantPage = `<!doctype html><html><head>
  <title>Juniper Table — Seasonal Bistro</title>
  <meta name="description" content="A neighbourhood restaurant serving seasonal food.">
</head><body>
  <h1>Juniper Table</h1><h2>Dinner Menu</h2>
  <p>Our restaurant serves seasonal food and dinner daily.</p>
  <p>Call us at (212) 555-0198 or hello@junipertable.example</p>
  <a href="/menu">Dinner menu</a>
</body></html>`;

test('extracts restaurant details and menu clues', () => {
  const result = extractPage(restaurantPage, 'https://junipertable.example');
  assert.equal(result.pageTitle, 'Juniper Table — Seasonal Bistro');
  assert.match(result.description, /seasonal food/);
  assert.ok(result.headings.some((heading) => heading.text === 'Dinner Menu'));
  assert.ok(result.menuItems.some((item) => /Dinner Menu/i.test(item)));
  assert.equal(result.links[0].url, 'https://junipertable.example/menu');
  assert.equal(result.email, 'hello@junipertable.example');
});

test('rejects pages without restaurant signals', () => {
  assert.throws(() => extractPage('<title>Personal Blog</title><p>Notes about the weather.</p>', 'https://example.com'), { status: 422, message: /Invalid restaurant website/ });
});

test('rejects non-public and unsupported URL destinations', async () => {
  await assert.rejects(validatePublicUrl('http://127.0.0.1/admin'), { status: 400, message: /not a public website/ });
  await assert.rejects(validatePublicUrl('file:///etc/passwd'), { status: 400, message: /Only public HTTP or HTTPS/ });
});
