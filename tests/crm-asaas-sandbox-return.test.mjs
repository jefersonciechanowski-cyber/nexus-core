import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../supabase/functions/nexus-public-crm-monthly-asaas/index.ts',import.meta.url),'utf8');
test('Sandbox return preserves independent release gates, signed synthetic identity and no production provider',()=>{
  for(const gate of ['NEXUS_CRM_ASAAS_SANDBOX_E2E_ENABLED','NEXUS_CRM_ASAAS_MONTHLY_ENABLED','NEXUS_CRM_ASAAS_MONTHLY_MODE','NEXUS_CRM_ASAAS_SANDBOX_RETURN_ENABLED']) assert.ok(source.includes(gate));
  assert.match(source,/verifyCheckoutBridgeSignature\(/);
  assert.match(source,/input\.companyName !== 'Nexus CRM Sandbox E2E'/);
  assert.match(source,/environment: 'sandbox'/);
  assert.match(source,/fetch\('https:\/\/api-sandbox\.asaas\.com\/v3\/paymentLinks'/);
  assert.doesNotMatch(source,/https:\/\/api\.asaas\.com/);
  assert.match(source,/limit: 1/);
  assert.match(source,/callback: \{ successUrl: 'https:\/\/crm\.nexuscore\.app\.br\/site-captacao\/retorno', autoRedirect: true \}/);
  assert.doesNotMatch(source,/sale_status: '(paid|provisioned)'/);
});
