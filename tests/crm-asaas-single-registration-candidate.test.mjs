import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSingleRegistrationCustomer, buildDirectMonthlySubscription, verifyDirectInitialPayment } from '../supabase/functions/_shared/crm-asaas-single-registration-candidate.mjs';
const saleId='00000000-0000-4000-8000-000000000001';
const input={responsibleName:'Cliente Sintético',registrationNumber:'52998224725',email:'cliente@example.test',phone:'11999999999',acceptedTerms:true};
const plan={code:'start',status:'active',public_visible:true,currency:'BRL',billing_interval_months:1,price_cents:7900};
test('four fields suffice without fabricated address; agreement required',()=>{
  const c=buildSingleRegistrationCustomer({saleId,input});
  assert.deepEqual(Object.keys(c).sort(),['cpfCnpj','email','externalReference','mobilePhone','name']);
  assert.throws(()=>buildSingleRegistrationCustomer({saleId,input:{...input,acceptedTerms:false}}));
  assert.throws(()=>buildSingleRegistrationCustomer({saleId,input:{...input,registrationNumber:'00000000000'}}));
});
test('monthly price from verified plan and no unauthorized card or auto debit',()=>{
  for(const method of ['PIX','BOLETO']){
    const p=buildDirectMonthlySubscription({saleId,plan,customerId:'cus_test123',method,dueDate:'2026-12-10'});
    assert.equal(p.value,79);assert.equal(p.cycle,'MONTHLY');assert.equal(p.pixAutomaticAuthorizationMode,'DISABLED');
  }
  assert.throws(()=>buildDirectMonthlySubscription({saleId,plan,customerId:'cus_test123',method:'CREDIT_CARD',dueDate:'2026-12-10'}));
});
test('direct first payment must independently match customer, sale, subscription, amount and settled state',()=>{
  const sale={id:saleId,provider:'asaas',environment:'production',sale_status:'checkout_created',billing_mode:'recurring',billing_cycle_months:1,checkout_amount_cents:7900,registration_number:input.registrationNumber,asaas_subscription_id:'sub_test123',asaas_customer_id:'cus_test123'};
  const customer={id:'cus_test123',cpfCnpj:input.registrationNumber};
  const subscription={id:'sub_test123',customer:customer.id,externalReference:'nexus-crm-direct-'+saleId,billingType:'PIX',cycle:'MONTHLY',value:79};
  const payment={id:'pay_test123',customer:customer.id,subscription:subscription.id,billingType:'PIX',status:'RECEIVED',value:79};
  const data={sale,customer,subscription,payment};
  assert.equal(verifyDirectInitialPayment(data).verified,true);
  assert.equal(verifyDirectInitialPayment(data).canActivateCrm,false);
  for(const patch of [{value:1},{status:'PENDING'},{customer:'cus_wrong123'},{subscription:'sub_wrong123'}])
    assert.equal(verifyDirectInitialPayment({...data,payment:{...payment,...patch}}).verified,false);
  assert.equal(verifyDirectInitialPayment({...data,subscription:{...subscription,externalReference:'other'}}).verified,false);
});
