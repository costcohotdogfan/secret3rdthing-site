// Imported only on pages opened with ?s3t_debug=1.
export function inspector(events, context, providers, tags) {
  const host = document.createElement('aside');
  host.id = 's3t-debug';
  host.setAttribute('aria-label', 'S3T analytics inspector');
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `
    <style>
      :host { position:fixed; bottom:14px; right:14px; z-index:2147483647; color:#f2f0e8;
        font:13px/1.45 system-ui,sans-serif; letter-spacing:normal; text-align:left; user-select:text }
      @media (max-width:1024px) { :host { top:12px; bottom:auto } }
      details { background:#111210; border:1px solid #59594f; border-radius:9px;
        box-shadow:0 6px 36px #0008; overflow:hidden }
      details[open] { width:min(344px,100vw - 30px) }
      summary { display:flex; gap:12px; align-items:center; padding:11px 14px; cursor:pointer;
        color:#15150e; background:#f4d31a; font-weight:750; letter-spacing:.035em }
      summary::-webkit-details-marker { display:none }
      details:not([open]) summary span { display:none }
      summary:after { content:'+'; font:bold 18px monospace }
      [open] summary:after { content:'−' }
      output { margin-left:auto; font:600 12px monospace }
      section { max-height:calc(100dvh - 85px); overflow:auto; overscroll-behavior:contain }
      header, footer { display:flex; gap:16px; padding:10px 14px; background:#21221f }
      header span { color:#d2cec4 }
      header .on { color:#a6d49f }
      header .blocked { color:#ff9986 }
      dl { display:grid; grid-template-columns:auto 1fr; gap:4px 16px; margin:12px 14px }
      dt, footer { color:#b2b3a8 }
      dd { margin:0; font-weight:600; overflow-wrap:anywhere }
      ol { padding:0; margin:0; max-height:48dvh; overflow:auto }
      li { display:grid; grid-template-columns:auto 1fr; gap:2px 12px; padding:9px 14px;
        border-top:1px solid #34342f; font:13px/1.4 monospace }
      time, small { color:#c4c3b7; font-size:12px }
      b { color:#84e5ec }
      small { grid-column:1/-1; overflow-wrap:anywhere }
      footer { justify-content:space-between; font:11px monospace }
    </style>
    <details open>
      <summary>S3T <span>Live events</span> <output></output></summary>
      <section>
        <header></header><dl></dl><ol aria-label="Newest events first"></ol>
        <footer><span>Newest first</span><span>?s3t_debug=1</span></footer>
      </section>
    </details>`;
  const item = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  for (const key of ['page_path', 'device', 'referrer_host', ...tags]) {
    root.querySelector('dl').append(item('dt', key), item('dd', context[key] || '—'));
  }
  document.body.append(host);

  return () => {
    root.querySelector('output').textContent = events.length + (events.length === 1 ? ' event' : ' events');
    root.querySelector('header').replaceChildren(...Object.entries(providers).map(([key, value]) => {
      const status = item('span', key + ': ' + value);
      status.className = value;
      return status;
    }));
    root.querySelector('ol').replaceChildren(...events.slice().reverse().map(({ event, t, ...fields }) => {
      const row = document.createElement('li');
      const info = Object.entries(fields).filter(([key]) => !(key in context)).map(([, value]) => value);
      row.append(item('time', new Date(t).toTimeString().slice(0, 8)), item('b', event));
      if (info.length) row.append(item('small', info.join(' · ')));
      return row;
    }));
  };
}
