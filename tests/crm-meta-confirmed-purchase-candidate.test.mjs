import test from 'node:test';
import assert from 'node:assert/strict';
import {buildConfirmedPurchase} from '../supabase/functions/_shared/crm-meta-confirmed-purchase-candidate.mjs';
const id='00000000-0000-4000-8000-000000000001';
const now=Date.parse('2026-12-10T18:00:00Z');
const sale={id,provider:'asaas',environment:'production',sale_status:'provisioned',paid_at:'2026-12-10T17:00:00Z',provisioned_at:'2026-12-10T17:01:00Z',billing_mode:'recurring',billing_cycle_months:1,asaas_subscription_id:'sub_test123',checkout_amount_cents:7900,email:'synthetic@example.test',registration_number:'52998224725'};
const payment={sale_id:id,decision:'provisioned',provider_subscription_id:'sub_test123',provider_payment_id:'pay_test123',amount_cents:7900,billing_type:'PIX'};
const consent={sale_id:id,scope:'meta_purchase_v1',granted:true,granted_at:'2026-12-10T16:00:00Z',client_user_agent:'Synthetic browser test'};
const data={sale,payment,consent,productCode:'crm',now};
test('confirmed purchase has actual settled price and stable dedup key without raw identity',async()=>{
  const e=await buildConfirmedPurchase(data);
  assert.equal(e.event_name,'Purchase');assert.equal(e.custom_data.value,79);assert.equal(e.custom_data.currency,'BRL');
  assert.match(e.user_data.em[0],/^[a-f0-9]{64}$/);
  assert.equal(e.event_id,(await buildConfirmedPurchase(data)).event_id);
  assert.doesNotMatch(JSON.stringify(e),/synthetic@example|52998224725|pay_test123|sub_test123/);
});
test('reject other products, sandbox, unpaid, incorrect values and unverified events',async()=>{
 for(const patch of [{productCode:'sst'},{sale:{...sale,environment:'sandbox'}},{sale:{...sale,sale_status:'checkout_created'}},{payment:{...payment,amount_cents:1}},{payment:{...payment,decision:'verified_pending_provisioning'}},{payment:{...payment,sale_id:'other'}}]) assert.equal(await buildConfirmedPurchase({...data,...patch}),null);
});
test('explicit opt-in required, no retroactive or revoked consent',async()=>{
 for(const c of [null,{...consent,scope:'campaign_attribution'},{...consent,granted:false},{...consent,revoked_at:sale.paid_at},{...consent,granted_at:'2026-12-10T17:10:00Z'},{...consent,client_user_agent:''}]) assert.equal(await buildConfirmedPurchase({...data,consent:c}),null);
 assert.equal(await buildConfirmedPurchase({...data,now:now+8*86400000}),null);
});
