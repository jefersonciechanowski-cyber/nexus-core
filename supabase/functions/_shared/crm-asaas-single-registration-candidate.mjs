// Isolated candidate for a single-registration Pix/boleto flow.
// No network, DB writes, credentials, or automatic activation. Do not connect
// to production until a durable reservation, expiry/reconciliation worker and
// provider verification for direct subscriptions are homologated.
import { validNationalDocument } from '../nexus-public-crm-monthly-checkout/contract.mjs';

const validId = (v,prefix) => typeof v==='string' && new RegExp('^'+prefix+'_[A-Za-z0-9_-]{4,120}$').test(v);
const uuid = v => typeof v==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const digits = v => typeof v==='string' ? v.replace(/\D/g,'') : '';
const cents = v => typeof v==='number' && Number.isFinite(v) ? Math.round(v*100) : null;

export function buildSingleRegistrationCustomer({ saleId, input }) {
  const name = typeof input?.responsibleName==='string' ? input.responsibleName.trim() : '';
  const email = typeof input?.email==='string' ? input.email.trim().toLowerCase() : '';
  const document = digits(input?.registrationNumber);
  const phone = digits(input?.phone);
  if (!uuid(saleId) || name.length<2 || name.length>120 || email.length>180 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !validNationalDocument(document) ||
      !/^[0-9]{10,15}$/.test(phone) || input.acceptedTerms!==true) throw Error('invalid_identity');
  return Object.freeze({name,cpfCnpj:document,email,mobilePhone:phone,
    externalReference:'nexus-crm-customer-'+saleId});
}

export function buildDirectMonthlySubscription({ saleId, plan, customerId, method, dueDate }) {
  if (!uuid(saleId) || !validId(customerId,'cus') || !['PIX','BOLETO'].includes(method) ||
      !plan || !['start','pro','gestao'].includes(plan.code) || plan.status!=='active' ||
      plan.public_visible!==true || plan.currency!=='BRL' || plan.billing_interval_months!==1 ||
      !Number.isSafeInteger(plan.price_cents) || plan.price_cents<=0 ||
      typeof dueDate!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw Error('invalid_subscription');
  // Separate release required: the initial charge must be reconciled or the
  // abandoned subscription safely canceled before subsequent billing.
  return Object.freeze({customer:customerId,billingType:method,value:plan.price_cents/100,
    nextDueDate:dueDate,cycle:'MONTHLY',description:'Assinatura mensal Nexus CRM sem fidelidade anual.',
    externalReference:'nexus-crm-direct-'+saleId,pixAutomaticAuthorizationMode:'DISABLED'});
}

// Only independently retrieved provider objects may enter this verifier.
// It is a prerequisite check, NOT a grant of access.
export function verifyDirectInitialPayment({ sale, payment, subscription, customer }) {
  const reject = reason => Object.freeze({verified:false,reason,canActivateCrm:false});
  if (!sale || !uuid(sale.id) || sale.provider!=='asaas' || sale.environment!=='production' ||
      !['checkout_created','paid','provisioned'].includes(sale.sale_status) ||
      sale.billing_mode!=='recurring' || sale.billing_cycle_months!==1) return reject('sale_invalid');
  if (!validId(sale.asaas_subscription_id,'sub') || !validId(sale.asaas_customer_id,'cus') ||
      !validId(payment?.id,'pay') || payment.subscription!==sale.asaas_subscription_id ||
      subscription?.id!==sale.asaas_subscription_id || customer?.id!==sale.asaas_customer_id ||
      payment.customer!==customer.id || subscription.customer!==customer.id ||
      subscription.externalReference!=='nexus-crm-direct-'+sale.id) return reject('relationship_mismatch');
  const doc=digits(sale.registration_number);
  if (!validNationalDocument(doc) || digits(customer.cpfCnpj)!==doc) return reject('document_mismatch');
  if (!['PIX','BOLETO'].includes(payment.billingType) || subscription.billingType!==payment.billingType ||
      subscription.cycle!=='MONTHLY' || !['CONFIRMED','RECEIVED'].includes(payment.status)) return reject('billing_mismatch');
  const expected=Number(sale.checkout_amount_cents);
  if (!Number.isSafeInteger(expected) || expected<=0 || cents(payment.value)!==expected ||
      cents(subscription.value)!==expected) return reject('amount_mismatch');
  return Object.freeze({verified:true,paymentId:payment.id,canActivateCrm:false});
}
