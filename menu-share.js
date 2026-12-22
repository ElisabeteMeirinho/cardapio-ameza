/* Links exclusivos do cardápio, utilizados apenas nos painéis. */
(() => {
  'use strict';
  function menuUrl(restaurantId, demo = false, base = window.location.href) {
    if (typeof restaurantId !== 'string' || !restaurantId.trim()) throw new Error('Restaurante não identificado.');
    const url = new URL(demo ? 'demo.html' : 'menu.html', base);
    if (demo) url.hash = 'cardapio/' + encodeURIComponent(restaurantId);
    else url.searchParams.set('loja', restaurantId);
    return url.toString();
  }
  function shareContent(name, url, demo = false) {
    const title = (demo ? 'AMEZA — demonstração: ' : 'Cardápio de ') + name;
    const text = demo
      ? 'Demonstração fictícia da AMEZA — cardápio de ' + name + '. Nenhum pedido real.'
      : 'Confira o cardápio de ' + name + ' na AMEZA e consulte os ingredientes e as informações alimentares declaradas pelo estabelecimento.';
    return { title, text, url, message: text + '\n' + url };
  }
  async function copyText(text) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* tenta alternativa local */ }
    const previous = document.activeElement;
    const field = document.createElement('textarea');
    field.value = text;
    field.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none;';
    field.setAttribute('readonly', '');
    document.body.appendChild(field);
    try {
      field.select();
      field.setSelectionRange(0, field.value.length);
      return !!document.execCommand('copy');
    } catch { return false; }
    finally {
      field.remove();
      previous?.focus?.();
    }
  }
  async function share(content) {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: content.title, text: content.text, url: content.url });
        return 'shared';
      } catch (error) {
        if (error?.name === 'AbortError') return 'cancelled';
      }
    }
    return await copyText(content.message) ? 'copied' : 'unavailable';
  }
  function renderQr(target, url) {
    if (!target) return;
    target.innerHTML = '';
    try {
      if (window.QRCode) {
        new window.QRCode(target, { text: url, width: 168, height: 168, colorDark: '#173c31', colorLight: '#ffffff', correctLevel: window.QRCode.CorrectLevel.M });
        return;
      }
    } catch { /* link permanece disponível */ }
    target.textContent = 'QR Code indisponível. Use o link acima.';
  }
  function qrImage(target) {
    const canvas = target?.querySelector('canvas');
    const image = target?.querySelector('img');
    try { return canvas?.toDataURL('image/png') || image?.src || ''; }
    catch { return ''; }
  }
  function downloadQr(target, filename) {
    const dataUrl = qrImage(target);
    if (!dataUrl) return false;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    link.click();
    return true;
  }
  window.AmezaMenuShare = Object.freeze({ menuUrl, shareContent, copyText, share, renderQr, downloadQr });
})();
