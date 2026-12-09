import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCrmAsaasRecurringLink } from '../supabase/functions/_shared/crm-asaas-monthly-contract.mjs';

const plan = { code: 'start', name: 'Start', status: 'active', billing_interval_months: 1, currency: 'BRL', public_visible: true, price_cents: 7900 };
const saleId = '00000000-0000-4000-8000-000000000001';
const build = (method, extra = {}) => buildCrmAsaasRecurringLink({ plan, method, saleId, ...extra });

test('existing Pix and boleto retain monthly behavior', () => {
  for (const method of ['PIX', 'BOLETO']) {
    const result = build(method);
    assert.equal(result.billingType, method);
    assert.equal(result.chargeType, 'RECURRENT');
    assert.equal(result.subscriptionCycle, 'MONTHLY');
    assert.equal(result.value, 79);
    assert.equal(result.dueDateLimitDays, method === 'BOLETO' ? 7 : undefined);
  }
});
test('card stays blocked by default and rejects nonboolean opt-in', () => {
  for (const extra of [{}, {allowCard: false}, {allowCard: 'true'}, {allowCard: 1}]) {
    assert.throws(() => build('CREDIT_CARD', extra));
  }
});
test('explicit opt-in builds hosted recurring card link, not installment', () => {
  const result = build('CREDIT_CARD', {allowCard: true});
  assert.equal(result.billingType, 'CREDIT_CARD');
  assert.equal(result.chargeType, 'RECURRENT');
  assert.equal(result.subscriptionCycle, 'MONTHLY');
  assert.equal(result.value, 79);
  assert.equal(result.externalReference, 'nexus-crm-monthly-' + saleId);
  assert.equal(result.maxInstallmentCount, undefined);
  assert.equal(result.creditCard, undefined);
  assert.equal(result.dueDateLimitDays, undefined);
});
test('card opt-in does not permit invalid methods or nonmonthly plans', () => {
  assert.throws(() => build('UNDEFINED', {allowCard: true}));
  assert.throws(() => build('CREDIT_CARD', {allowCard: true, plan: {...plan, billing_interval_months: 12}}));
  assert.throws(() => build('CREDIT_CARD', {allowCard: true, plan: {...plan, public_visible: false}}));
  assert.throws(() => build('CREDIT_CARD', {allowCard: true, plan: {...plan, price_cents: 0}}));
  assert.throws(() => build('CREDIT_CARD', {allowCard: true, saleId: 'invalid'}));
});
