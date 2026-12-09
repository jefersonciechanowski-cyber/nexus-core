// Pure standard annual card checkout contract. No network, charges or access grants.
// Caller must resolve the approved annual price from a trusted server-side catalog.
// Keep this distinct from the expired Black Friday offer and recurring monthly sales.
export function buildCrmAsaasAnnualCardLink({plan, saleId, maxInstallments = 1, allowCard = false} = {}) {
  if (allowCard !== true) throw new Error('Cartão anual em homologação.');
  if (!plan || !['start','pro','gestao'].includes(plan.code) || plan.status !== 'active'
    || plan.public_visible !== true || plan.currency !== 'BRL' || plan.billing_interval_months !== 12
    || !Number.isSafeInteger(plan.price_cents) || plan.price_cents <= 0 || plan.price_cents > 120000000)
    throw new Error('Plano anual inválido.');
  if (typeof saleId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(saleId))
    throw new Error('Identificador de venda inválido.');
  if (!Number.isSafeInteger(maxInstallments) || maxInstallments < 1 || maxInstallments > 10)
    throw new Error('Parcelamento inválido.');
  return Object.freeze({
    name: ('Nexus CRM anual - ' + (plan.name || plan.code)).slice(0,120),
    description: 'Acesso por 12 meses. Sem renovação automática.',
    value: plan.price_cents / 100,
    billingType: 'CREDIT_CARD',
    chargeType: maxInstallments === 1 ? 'DETACHED' : 'INSTALLMENT',
    ...(maxInstallments > 1 ? {maxInstallmentCount: maxInstallments} : {}),
    externalReference: 'nexus-crm-standard-annual-' + saleId,
    notificationEnabled: true,
    isAddressRequired: true,
    limit: 1,
  });
}
