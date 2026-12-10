import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCheckout } from '../supabase/functions/nexus-public-crm-monthly-checkout/contract.mjs';
import { buildCrmAsaasRecurringLink } from '../supabase/functions/_shared/crm-asaas-monthly-contract.mjs';

const minimal = { companyName: 'Teste Sintético', responsibleName: 'Teste Sintético', email: 'teste@example.test', phone: '11999999999', registrationNumber: '52998224725', planCode: 'start', acceptedTerms: true };
const plan = { code: 'start', name: 'Start', status: 'active', billing_interval_months: 1, currency: 'BRL', price_cents: 7900, public_visible: true };
const saleId = '00000000-0000-4000-8000-000000000001';
test('minimal checkout only accepts absent address when explicitly enabled', () => {
  assert.ok(normalizeCheckout(minimal).error);
  assert.ok(normalizeCheckout(minimal, { allowMinimalAddress: true }).payload);
  assert.ok(normalizeCheckout({...minimal, city:'Curitiba'}, { allowMinimalAddress: true }).error);
});
test('identity, terms and trial safeguards remain mandatory', () => {
  for (const patch of [{registrationNumber:'00000000000'}, {email:'invalid'}, {phone:'1'}, {acceptedTerms:false}, {trialDays:15}, {planCode:'unknown'}]) {
    assert.ok(normalizeCheckout({...minimal,...patch}, {allowMinimalAddress:true}).error);
  }
});
test('only opted-in Pix and boleto omit provider address; billing remains recurring', () => {
  for (const method of ['PIX','BOLETO']) {
    const full = buildCrmAsaasRecurringLink({plan,method,saleId});
    const compact = buildCrmAsaasRecurringLink({plan,method,saleId,requireAddress:false});
    assert.equal(full.isAddressRequired,true);
    assert.equal(compact.isAddressRequired,false);
    assert.equal(compact.value,79);
    assert.equal(compact.subscriptionCycle,'MONTHLY');
    assert.equal(compact.chargeType,'RECURRENT');
  }
  assert.equal(buildCrmAsaasRecurringLink({plan,method:'CREDIT_CARD',saleId,allowCard:true,requireAddress:false}).isAddressRequired,true);
});
