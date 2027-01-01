/** On a pull request: one button that says how many places need a close look, and opens the landscape on top of the page. It changes nothing else here. */
(() => {
  if (globalThis.yonder) return; globalThis.yonder = true;
  const HERE = /\/(?:pull|merge_requests)\/\d+(?:\/|$)/, own = /^(github|gitlab)\.com$/.test(location.host), place = () => HERE.test(location.pathname) ? location.origin + location.pathname.replace(/(\/(?:pull|merge_requests)\/\d+).*$/, '$1') : null;
  const make = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k in e ? e[k] = v : e.setAttribute(k, v); e.append(...kids); return e; }, vec = (tag, props, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids); return e; }, draw = (w, ...kids) => vec('svg', { viewBox: `0 0 ${w} ${w}`, 'aria-hidden': 'true' }, ...kids);
  const host = make('yonder-button'), root = host.attachShadow({ mode: 'closed' }), css = new CSSStyleSheet(); css.replaceSync(`
    :host { all: initial }
    button { font: 600 15px/1.2 system-ui, -apple-system, "Segoe UI", sans-serif; cursor: pointer; border: 0 }
    button:focus-visible { outline: 3px solid #ffd08a; outline-offset: 3px }
    svg { fill: none; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; flex: none }
    .open { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; display: flex; align-items: center; gap: 10px; padding: 11px 18px 11px 13px; border-radius: 99px; color: #f3f7f9; background: #0c151c; box-shadow: 0 0 0 1px #ffffff24, 0 8px 28px #0007; transition: transform .18s }
    .open:hover { transform: translateY(-2px) } .open svg { width: 26px; height: 26px } .open b { color: #ff9a55; font-weight: 700 }
    dialog { position: fixed; inset: 0; width: 100vw; height: 100vh; max-width: none; max-height: none; margin: 0; padding: 26px; box-sizing: border-box; border: 0; background: none; overflow: hidden } dialog::backdrop { background: #04080bc9 }
    iframe { display: block; width: 100%; height: 100%; border: 0; border-radius: 16px; background: #070c11; box-shadow: 0 0 0 1px #ffffff1f, 0 30px 90px #000c }
    .shut { position: fixed; top: 7px; right: 7px; width: 38px; height: 38px; display: grid; place-items: center; border-radius: 50%; color: #0c151c; background: #f3f7f9; box-shadow: 0 2px 12px #0009 } .shut svg { width: 20px; height: 20px }
    @media print { .open { display: none } } @media (prefers-reduced-motion: reduce) { .open { transition: none } }`); root.adoptedStyleSheets = [css];
  const say = make('span'), button = make('button', { className: 'open', type: 'button', onclick: () => show() }, draw(32,
    vec('linearGradient', { id: 'light', gradientUnits: 'userSpaceOnUse', x1: 0, y1: 1, x2: 0, y2: 32 }, ...[[0, '#fff0c2'], [.3, '#ffc257'], [.65, '#ff8126'], [1, '#d8480f']].map(([offset, c]) => vec('stop', { offset, 'stop-color': c }))),
    vec('path', { d: 'M0 7.5A7.5 7.5 0 0 1 7.5 0h17A7.5 7.5 0 0 1 32 7.5L20 22v10h-8V22z', fill: 'url(#light)' }), vec('path', { d: 'M0 7.5C5.5 8.8 12.6 13.3 12.8 21v11H7.5A7.5 7.5 0 0 1 0 24.5zM32 7.5C26.5 8.8 19.4 13.3 19.2 21v11h5.3a7.5 7.5 0 0 0 7.5-7.5z', fill: '#1c2e3a' })), say); let at = null, dialog = null, frame = null, scroll = '';
  root.append(button);
  const words = n => say.replaceChildren(...(n ? [make('b', {}, String(n)), ` ${n === 1 ? 'place' : 'places'} to read closely`] : ['See where to look']));
  const send = async m => { try { return await chrome.runtime.sendMessage(m); } catch { if (!chrome.runtime?.id) { clearInterval(watch); host.remove(); } return null; } };
  function hide() { dialog?.close(); }
  function show() {
    if (!at) return; if (!own) { send({ open: at }); return; } if (dialog) return hide();
    frame = make('iframe', { src: chrome.runtime.getURL(`site/map.html?pr=${encodeURIComponent(at)}`), title: 'Yonder', allow: 'clipboard-write' }); dialog = make('dialog', { onclose: () => { dialog.remove(); dialog = frame = null; document.documentElement.style.overflow = scroll; button.focus(); } }, frame, make('button', { className: 'shut', type: 'button', title: 'Close', ariaLabel: 'Close', onclick: hide }, draw(24, vec('path', { d: 'M6 6l12 12M18 6 6 18', stroke: 'currentColor' }))));
    root.append(dialog); scroll = document.documentElement.style.overflow; document.documentElement.style.overflow = 'hidden'; dialog.showModal(); frame.addEventListener('load', () => frame?.focus());
  }
  addEventListener('message', e => { if (frame && e.source === frame.contentWindow && e.data === 'yonder:close') hide(); });
  chrome.runtime.onMessage.addListener(m => { if (m?.toggle) show(); });
  /* GitHub and GitLab change the page without loading a new one, so look at the address */
  async function look() { const now = place(); if (now === at) { if (at && !host.isConnected) document.documentElement.append(host); return; } at = now; hide(); if (!at) return host.remove(); words(0); document.documentElement.append(host); const r = await send({ count: at }); if (at === now && r?.close) words(r.close); }
  const watch = setInterval(look, 600); look();
})();
