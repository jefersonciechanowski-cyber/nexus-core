/* Administrative self-test only; no billing, customer creation or access links. */
(() => {
  const check = document.getElementById('centralCrmEmailCheck');
  const send = document.getElementById('centralCrmEmailSend');
  const status = document.getElementById('centralCrmEmailStatus');
  if (!check || !send || !status) return;
  let attempted = false;
  async function clientForAdmin() {
    const session = await window.NexusAuth.restoreSession();
    if (!session || session.role !== 'nexus_admin') throw new Error('Entre na Central com sua conta administrativa.');
    const client = window.NexusAuth.getClient();
    const {data, error} = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || data?.currentLevel !== 'aal2') throw new Error('Confirme a verificação em duas etapas na Central.');
    return client;
  }
  async function invoke(name, action) {
    const client = await clientForAdmin();
    const {data,error} = await client.functions.invoke(name,{body:{action}});
    if(error) {
      let message = 'Não foi possível completar a solicitação. Confira sua sessão.';
      try { const body = await error.context?.json?.(); if (typeof body?.error === 'string') message = body.error; } catch {}
      throw new Error(message);
    }
    return data;
  }
  const messages = {
    smtp_invalid_credentials: 'O Brevo recusou as credenciais SMTP.',
    smtp_connection_failed: 'Não foi possível conectar ao SMTP do Brevo.',
    smtp_unavailable: 'O serviço SMTP não concluiu a solicitação.',
    missing_configuration: 'Configuração de e-mail incompleta.',
    smtp_configuration_missing: 'Configuração SMTP incompleta.',
    already_attempted: 'Já existe uma tentativa registrada nas últimas 24 horas.',
    audit_unavailable: 'Não foi possível registrar o teste com segurança. Nenhum envio realizado.',
    admin_email_missing: 'A sessão administrativa não possui e-mail válido.',
    smtp_recipient_not_accepted: 'O servidor não aceitou o destinatário.',
  };
  check.addEventListener('click', async () => {
    check.disabled = true; send.disabled = true;
    status.textContent = 'Verificando conexão SMTP, sem enviar e-mail…';
    try {
      const data = await invoke('nexus-admin-crm-email-health','check');
      if(data?.status === 'smtp_authenticated' && data.emailSent === false) {
        status.textContent = 'SMTP autenticado. Você pode testar a entrega para seu próprio e-mail.';
        send.disabled = attempted;
      } else { status.textContent = messages[data?.status] || 'Não foi possível confirmar a conexão.'; }
    } catch(e) { status.textContent = e.message; }
    finally { check.disabled = false; }
  });
  send.addEventListener('click', async () => {
    if (send.disabled || attempted) return;
    if (!window.confirm('Enviar um único e-mail de teste para o endereço da sua sessão administrativa? Nenhuma cobrança será criada.')) return;
    attempted = true; send.disabled = true; check.disabled = true;
    status.textContent = 'Solicitando envio de teste…';
    try {
      const data = await invoke('nexus-admin-crm-email-send-test','send_self_test');
      status.textContent = data?.status === 'smtp_accepted' && data.emailSent === true
        ? 'Brevo aceitou o envio. Confira sua caixa de entrada e spam para confirmar a entrega.'
        : messages[data?.status] || 'Envio não confirmado. Não repita automaticamente.';
    } catch(e) { status.textContent = e.message + ' Não repita automaticamente.'; }
    finally { check.disabled = false; }
  });
})();
