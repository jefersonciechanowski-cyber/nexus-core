// Isolated, fail-closed candidate. Do not wire to production until explicit
// consent capture, durable outbox/unique sale ID and test-event validation exist.
// Never use the checkout form's campaign attribution opt-in as CAPI consent.
export const CRM_META_PIXEL_ID = '29909800308651237';
export const CRM_META_SOURCE = 'https://crm.nexuscore.app.br/site-captacao/vendas';
const uuid = v => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const sha256 = async v => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))), b=>b.toString(16).padStart(2,'0')).join('');
export async function buildConfirmedPurchase({sale, payment, productCode, consent, now = Date.now()} = {}) {
  if (productCode !== 'crm' || !uuid(sale?.id) || sale.provider !== 'asaas' ||
      sale.environment !== 'production' || sale.sale_status !== 'provisioned' ||
      !sale.provisioned_at || !sale.paid_at || sale.billing_mode !== 'recurring' ||
      sale.billing_cycle_months !== 1 || payment?.sale_id !== sale.id ||
      payment.decision !== 'provisioned' ||
      payment.provider_subscription_id !== sale.asaas_subscription_id ||
      !/^pay_[A-Za-z0-9_-]{5,120}$/.test(payment.provider_payment_id || '') ||
      !['PIX','BOLETO'].includes(payment.billing_type)) return null;
  const cents = Number(payment.amount_cents);
  if (!Number.isSafeInteger(cents) || cents <= 0 || cents !== Number(sale.checkout_amount_cents)) return null;
  // Consent must be a dedicated, persisted, server-validated record for this sale.
  if (consent?.sale_id !== sale.id || consent.scope !== 'meta_purchase_v1' ||
      consent.granted !== true || consent.revoked_at || !consent.granted_at) return null;
  const paid = Date.parse(sale.paid_at), granted = Date.parse(consent.granted_at);
  if (!Number.isFinite(paid) || !Number.isFinite(granted) || granted > paid ||
      paid > now || now - paid > 7*86400000) return null;
  const ua = consent.client_user_agent;
  if (typeof ua !== 'string' || !ua.trim() || ua.length > 512) return null;
  const email = typeof sale.email === 'string' ? sale.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 180) return null;
  const user_data = {em:[await sha256(email)],client_user_agent:ua};
  // No CPF/CNPJ, address, name, phone, raw email or financial identifiers.
  return {event_name:'Purchase',event_time:Math.floor(paid/1000),
    event_id:'nexus-crm-initial-'+await sha256(sale.id),
    action_source:'website',event_source_url:CRM_META_SOURCE,
    user_data,custom_data:{currency:'BRL',value:cents/100}};
}
