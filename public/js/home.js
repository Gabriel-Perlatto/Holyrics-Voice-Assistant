(() => {
  const panel = document.querySelector('[data-access]');
  const qr = document.querySelector('[data-access-qr]');
  const url = document.querySelector('[data-access-url]');
  const help = document.querySelector('[data-access-help]');
  const copy = document.querySelector('[data-access-copy]');
  const feedback = document.querySelector('[data-access-feedback]');

  if (!panel || !qr || !url || !help || !copy || !feedback) {
    return;
  }

  // Fora de localhost, em HTTP, o navegador não libera `navigator.clipboard`.
  const copyText = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }

    const field = document.createElement('textarea');
    field.value = text;
    document.body.append(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    return copied;
  };

  copy.addEventListener('click', async () => {
    const copied = await copyText(url.textContent).catch(() => false);
    feedback.textContent = copied
      ? 'Link copiado.'
      : 'Não foi possível copiar. Selecione o link e copie.';
  });

  const load = async () => {
    const response = await fetch('/api/system/access');

    if (!response.ok) {
      return;
    }

    const access = await response.json();
    url.textContent = access.url;
    qr.src = access.qrCode;
    qr.hidden = !access.networkAvailable;
    copy.hidden = !access.networkAvailable;

    if (!access.networkAvailable) {
      help.textContent =
        'Nenhuma rede local encontrada. Conecte o computador ao Wi-Fi e recarregue a página.';
      url.textContent = '';
    }

    panel.hidden = false;
  };

  void load().catch(() => undefined);
})();
