import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const site = read('apps/site-captacao/index.html');

test('desktop and mobile Já sou cliente links open the SST login', () => {
  const links = [...site.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>Já sou cliente<\/a>/g)];
  assert.equal(links.length, 2);
  for (const link of links) assert.equal(link[1], '../sst-controle/login.html');
});

test('customer billing portal and pilot upgrade remain reachable separately', () => {
  assert.match(site, /href="\.\.\/portal-cliente\/login\.html">Área do cliente<\/a>/);
  assert.ok(site.includes("location.replace('../portal-cliente/sst-assinatura.html')"));
});
