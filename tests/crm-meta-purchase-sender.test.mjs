import test from 'node:test';
import assert from 'node:assert/strict';
import {sendVerifiedPurchase} from '../supabase/functions/_shared/crm-meta-purchase-sender.mjs';
const id='00000000-0000-4000-8000-000000000001', now=Date.parse('2026-12-10T18:00:00Z');
function fixture({granted=true,paymentDecision='provisioned'}={}){
 const rows={
 nexus_crm_meta_purchase_outbox:[{sale_id:id,scope:'meta_purchase_v1',granted,granted_at:'2026-12-10T16:00:00Z',revoked_at:null,client_user_agent:'Synthetic browser',state:'pending'}],
 nexus_sales:[{id,product_id:'crm-product',provider:'asaas',environment:'production',sale_status:'provisioned',paid_at:'2026-12-10T17:00:00Z',provisioned_at:'2026-12-10T17:01:00Z',billing_mode:'recurring',billing_cycle_months:1,asaas_subscription_id:'sub_test123',checkout_amount_cents:7900,email:'synthetic@example.test'}],
 nexus_products:[{id:'crm-product',code:'crm'}],
 nexus_crm_asaas_production_verified_payments:[{sale_id:id,decision:paymentDecision,provider_subscription_id:'sub_test123',provider_payment_id:'pay_test123',amount_cents:7900,billing_type:'PIX'}]};
 const admin={from(table){let patch=null,filters=[];const q={select(){return q},eq(k,v){filters.push(x=>x[k]===v);return q},is(k,v){return q.eq(k,v)},update(v){patch=v;return q},maybeSingle(){const row=rows[table].find(x=>filters.every(f=>f(x)));if(row&&patch)Object.assign(row,patch);return Promise.resolve({data:row?{...row}:null,error:null})},then(resolve){for(const row of rows[table].filter(x=>filters.every(f=>f(x))))if(patch)Object.assign(row,patch);return Promise.resolve({error:null}).then(resolve)}};return q}};
 return {admin,row:rows.nexus_crm_meta_purchase_outbox[0]};
}
const params={saleId:id,paymentId:'pay_test123',token:'synthetic-token-not-real-1234',now};
test('simultaneous dispatch sends one confirmed Purchase without raw customer data',async()=>{
 const {admin,row}=fixture();let calls=0;const fetcher=async(url,opts)=>{calls++;assert.match(url,/29909800308651237\/events$/);const data=JSON.parse(opts.body);assert.equal(data.data[0].custom_data.value,79);assert.doesNotMatch(opts.body,/synthetic@example.test|pay_test123|sub_test123/);return {ok:true,json:async()=>({events_received:1})}};
 const result=await Promise.all([sendVerifiedPurchase({...params,admin,fetcher}),sendVerifiedPurchase({...params,admin,fetcher})]);assert.equal(calls,1);assert.ok(result.includes('sent'));assert.equal(row.state,'sent');
});
test('missing consent or settlement never sends',async()=>{
 for(const options of [{granted:false},{paymentDecision:'provision_ready'}]){const {admin}=fixture(options);assert.equal(await sendVerifiedPurchase({...params,admin,fetcher:async()=>{throw Error('must not send')}}),'not_eligible')}
});
test('network failure becomes uncertain and never automatically resends',async()=>{
 const {admin,row}=fixture();let calls=0;const fetcher=async()=>{calls++;throw Error('timeout')};
 assert.equal(await sendVerifiedPurchase({...params,admin,fetcher}),'requires_review');assert.equal(row.state,'uncertain');assert.equal(await sendVerifiedPurchase({...params,admin,fetcher}),'not_eligible');assert.equal(calls,1);
});
