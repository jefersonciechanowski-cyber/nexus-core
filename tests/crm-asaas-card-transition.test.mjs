import test from 'node:test';
import assert from 'node:assert/strict';
import { previewProductionCrmAsaasPayment } from '../supabase/functions/_shared/crm-asaas-production-review.mjs';
import { buildCrmAsaasAnnualCardLink } from '../supabase/functions/_shared/crm-asaas-standard-annual-card-contract.mjs';
const sale={id:'a187d10a-86c2-4304-b571-ef3a7d0f32d1',provider:'asaas',environment:'production',sale_status:'checkout_created',billing_mode:'recurring',billing_cycle_months:1,asaas_checkout_id:'plink_prod123',checkout_amount_cents:7900,registration_number:'12345678909'};
const eventRow={provider:'asaas',event_type:'PAYMENT_RECEIVED',provider_event_id:'asaas:evt_example',payload:{event:'PAYMENT_RECEIVED',resource:{id:'pay_prod123'}}};
const records={
 '/payments/pay_prod123':{id:'pay_prod123',paymentLink:sale.asaas_checkout_id,subscription:'sub_prod123',customer:'cus_prod123',billingType:'CREDIT_CARD',value:79,status:'RECEIVED'},
 '/paymentLinks/plink_prod123':{id:sale.asaas_checkout_id,externalReference:'nexus-crm-monthly-'+sale.id,chargeType:'RECURRENT',subscriptionCycle:'MONTHLY',billingType:'CREDIT_CARD',value:79},
 '/customers/cus_prod123':{id:'cus_prod123',cpfCnpj:sale.registration_number},
 '/subscriptions/sub_prod123':{id:'sub_prod123',customer:'cus_prod123',cycle:'MONTHLY',billingType:'CREDIT_CARD',value:79,status:'ACTIVE'},
};
const check=(allowCard,overrides={})=>previewProductionCrmAsaasPayment({sale,eventRow,productCode:'crm',allowCard,fetchResource:async path=>({...records[path],...overrides[path]})});
test('card reconciliation defaults to deny; explicit opt-in only proposes verified review',async()=>{
 for(const opt of [undefined,false,'true']) assert.equal((await check(opt)).decision,'manual_review');
 const result=await check(true);
 assert.equal(result.decision,'verified_for_review');
 assert.equal(result.canActivateCrm,false);
 assert.equal(result.readOnly,true);
});
test('card mismatch, pending, refund and wrong owner never verify',async()=>{
 for(const [path,patch] of [['/payments/pay_prod123',{status:'PENDING'}],['/payments/pay_prod123',{status:'REFUNDED'}],['/payments/pay_prod123',{value:1}],['/subscriptions/sub_prod123',{billingType:'PIX'}],['/customers/cus_prod123',{cpfCnpj:'11111111111'}]]){
  const result=await check(true,{[path]:patch});
  assert.equal(result.decision,'manual_review');
  assert.equal(result.canActivateCrm,false);
 }
});
const plan={code:'start',name:'Start',status:'active',public_visible:true,currency:'BRL',billing_interval_months:12,price_cents:94800};
test('annual requires explicit opt-in and server-provided annual catalog price',()=>{
 assert.throws(()=>buildCrmAsaasAnnualCardLink({plan,saleId:sale.id}));
 const build=(extra={})=>buildCrmAsaasAnnualCardLink({plan,saleId:sale.id,allowCard:true,...extra});
 const single=build(), installments=build({maxInstallments:10});
 assert.equal(single.chargeType,'DETACHED');
 assert.equal(installments.chargeType,'INSTALLMENT');
 assert.equal(installments.maxInstallmentCount,10);
 assert.equal(installments.value,948);
 assert.equal(installments.subscriptionCycle,undefined);
 assert.equal(installments.limit,1);
 assert.match(installments.externalReference,/^nexus-crm-standard-annual-/);
 assert.throws(()=>build({maxInstallments:11}));
 assert.throws(()=>build({plan:{...plan,billing_interval_months:1}}));
 assert.throws(()=>build({plan:{...plan,public_visible:false}}));
});

import { previewProductionCrmAsaasRenewal } from '../supabase/functions/_shared/crm-asaas-production-renewal-review.mjs';
import { readFileSync } from 'node:fs';
test('card renewal requires independent opt-in and exact existing contract',async()=>{
 const renewalSale={...sale,source:'site-captacao',product_id:'product_test',organization_id:'org_test',sale_status:'provisioned',provisioned_at:'2026-11-10T12:00:00Z',asaas_subscription_id:'sub_prod123',provider_customer_id:'cus_prod123'};
 const access={id:'access_test',billing_provider:'asaas',billing_mode:'recurring',billing_cycle_months:1,commercial_condition:'standard',external_tenant_id:'tenant_test',subscription_status:'active',organization_id:'org_test',product_id:'product_test',provider_subscription_id:'sub_prod123',provider_customer_id:'cus_prod123',contracted_price_cents:7900};
 const renewalEvent={...eventRow,payload:{...eventRow.payload,dateCreated:'2026-12-10T12:00:00Z',resource:{id:'pay_prod123',subscription:'sub_prod123',dueDate:'2026-12-10'}}};
 const verify=(allowCard,overrides={})=>previewProductionCrmAsaasRenewal({sale:renewalSale,access,eventRow:renewalEvent,productCode:'crm',allowCard,fetchResource:async path=>({...records[path],...(path.startsWith('/payments/')?{dueDate:'2026-12-10'}:{}),...(path.startsWith('/subscriptions/')?{nextDueDate:'2027-01-10'}:{}),...overrides[path]})});
 for(const opt of [undefined,false,'true'])assert.equal((await verify(opt)).decision,'manual_review');
 const result=await verify(true);
 assert.equal(result.decision,'verified_renewal_for_review');
 assert.equal(result.readOnly,true);
 assert.equal(result.canActivateCrm,false);
 for(const [path,patch] of [['/payments/pay_prod123',{status:'PENDING'}],['/payments/pay_prod123',{status:'REFUNDED'}],['/payments/pay_prod123',{status:'CHARGEBACK_REQUESTED'}],['/payments/pay_prod123',{value:1}],['/subscriptions/sub_prod123',{status:'INACTIVE'}],['/subscriptions/sub_prod123',{nextDueDate:'2026-12-10'}],['/customers/cus_prod123',{cpfCnpj:'11111111111'}]]){
  assert.notEqual((await verify(true,{[path]:patch})).decision,'verified_renewal_for_review');
 }
});
test('live card links require ledger readiness AND separate new-checkout flag; existing renewals remain independent',()=>{
 const read=path=>readFileSync(new URL('../supabase/functions/'+path+'/index.ts',import.meta.url),'utf8');
 const checkout=read('nexus-public-crm-monthly-asaas-production');
 assert.match(checkout,/const allowCard = Deno\.env\.get\('NEXUS_CRM_ASAAS_PROD_CARD_LEDGER_READY'\) === 'true'\s*&& Deno\.env\.get\('NEXUS_CRM_ASAAS_PROD_CARD_CHECKOUT_ENABLED'\) === 'true'/);
 assert.match(checkout,/method === 'CREDIT_CARD' && allowCard/);
 for(const worker of ['verify','provision','renewal']){
  const source=read('nexus-crm-asaas-production-'+worker);
  assert.match(source,/allowCard:Deno\.env\.get\('NEXUS_CRM_ASAAS_PROD_CARD_LEDGER_READY'\) === 'true'/);
  assert.doesNotMatch(source,/NEXUS_CRM_ASAAS_PROD_CARD_CHECKOUT_ENABLED/);
 }
});

import { reconcileProductionCrmAsaasSettlement } from '../supabase/functions/_shared/crm-asaas-production-settlement-pipeline.mjs';
test('card settlement pipeline does not call finance RPCs without explicit production opt-in',async()=>{
 const verified=await check(true);
 let calls=[];
 const run=(allowCard,environment='production')=>reconcileProductionCrmAsaasSettlement({verification:verified,eventId:eventRow.provider_event_id,environment,reservationEnabled:true,claimEnabled:true,allowCard,callRpc:async(name,args)=>{calls.push({name,args});return {data:name.startsWith('reserve_')?{decision:'reserved_for_review',sale_id:sale.id,payment_id:verified.paymentId}:{decision:'provision_ready',sale_id:sale.id}};}});
 for(const opt of [undefined,false,'true'])assert.equal((await run(opt)).decision,'manual_review');
 assert.equal((await run(true,'sandbox')).decision,'hold');
 assert.equal(calls.length,0);
 const result=await run(true);
 assert.equal(result.decision,'ready_for_provisioning');
 assert.equal(result.canActivateCrm,false);
 assert.equal(calls.length,2);
 assert.equal(calls[0].args.p_billing_type,'CREDIT_CARD');
});
