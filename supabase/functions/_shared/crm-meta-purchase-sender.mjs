import {buildConfirmedPurchase, CRM_META_PIXEL_ID} from './crm-meta-confirmed-purchase-candidate.mjs';
const table='nexus_crm_meta_purchase_outbox';
export async function sendVerifiedPurchase({admin,saleId,paymentId,token,fetcher=fetch,now=Date.now()}){
 if(typeof token!=='string'||token.length<20)return 'disabled';
 const {data:consent,error:ce}=await admin.from(table).select('sale_id,scope,granted,granted_at,revoked_at,client_user_agent,state').eq('sale_id',saleId).maybeSingle();
 if(ce||!consent||consent.state!=='pending'||consent.revoked_at)return 'not_eligible';
 const {data:sale,error:se}=await admin.from('nexus_sales').select('id,product_id,provider,environment,sale_status,paid_at,provisioned_at,billing_mode,billing_cycle_months,asaas_subscription_id,checkout_amount_cents,email').eq('id',saleId).maybeSingle();
 if(se||!sale)return 'not_eligible';
 const {data:product,error:pe}=await admin.from('nexus_products').select('code').eq('id',sale.product_id).maybeSingle();
 const {data:payment,error:ve}=await admin.from('nexus_crm_asaas_production_verified_payments').select('sale_id,decision,provider_subscription_id,provider_payment_id,amount_cents,billing_type').eq('provider_payment_id',paymentId).maybeSingle();
 if(pe||ve||!payment)return 'not_eligible';
 const event=await buildConfirmedPurchase({sale,payment,productCode:product?.code,consent,now});
 if(!event)return 'not_eligible';
 // Atomic compare-and-set, unique per sale. Ambiguous outcomes never auto-replay.
 const {data:claim,error:cl}=await admin.from(table).update({state:'sending',event_id:event.event_id,claimed_at:new Date(now).toISOString()}).eq('sale_id',saleId).eq('state','pending').eq('granted',true).is('revoked_at',null).select('sale_id').maybeSingle();
 if(cl||!claim)return 'not_claimed';
 let success=false;
 try{
   const response=await fetcher('https://graph.facebook.com/v25.0/'+CRM_META_PIXEL_ID+'/events',{
     method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},
     body:JSON.stringify({data:[event]}),redirect:'error',signal:AbortSignal.timeout(5000)});
   const body=await response.json();
   success=response.ok&&body?.events_received===1;
 }catch{}
 // Never log the event, token, email or the raw Meta error response.
 const {error:save}=await admin.from(table).update(success?{state:'sent',sent_at:new Date().toISOString()}:{state:'uncertain'}).eq('sale_id',saleId).eq('state','sending').eq('event_id',event.event_id);
 return save?'requires_review':success?'sent':'requires_review';
}
