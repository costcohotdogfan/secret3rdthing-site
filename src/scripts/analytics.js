// Served by src/pages/s3t-analytics.js.ts. All provider calls go through this page-local instance.
function setupAnalytics(config) {
  const posthogKey = config.posthogKey.trim();
  const posthogHost = config.posthogHost.trim().replace(/\/+$/, '');
  const gtagId = config.gtagId.trim();
  const label = config.signupConversionLabel.trim();
  const names = ['visit', 'cta_click', 'play_start', 'meaningful_moment', 'email_signup', 'membership_click'];
  const props = ['game', 'placement', 'dest', 'milestone', 'weight', 'mode', 'tier', 'source', 'played_s'];
  const tags = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
  const query = new URLSearchParams(location.search);
  const { s3tGame: game, s3tPath: path } = document.documentElement.dataset;
  const events = [];
  const providers = { PostHog: 'off', GA4: 'off' };
  const pending = [];
  let renderDebug = () => {};

  // Drop the whole value before truncation, including encoded @ signs, URLs with
  // query strings and non-scalar inputs. Never pass arbitrary objects to an SDK.
  function clean(value) {
    if (typeof value !== 'string' || !value || /[^\w .:|/-]/.test(value)) return '';
    return value.slice(0, 120);
  }

  function pick(input, keys) {
    const out = {};
    for (const key of keys) {
      const value = input?.[key];
      if (typeof value === 'boolean' || Number.isFinite(value)) out[key] = value;
      else {
        const safe = clean(value);
        if (safe) out[key] = safe;
      }
    }
    return out;
  }

  // Carry only campaign labels between pages in this tab. A new tagged link replaces
  // the entire set so a previous campaign's missing fields cannot leak into it.
  const utms = {};
  const tagged = tags.some(key => query.has(key));
  for (const key of tags) {
    const storageKey = 's3t_' + key;
    let value = query.get(key);
    try {
      if (!tagged) value = sessionStorage.getItem(storageKey);
    } catch {}
    const safe = clean(value);
    if (safe && /^[\w .-]+$/.test(safe)) utms[key] = safe;
    try {
      if (tagged && utms[key]) sessionStorage.setItem(storageKey, utms[key]);
      else if (tagged || (value && !utms[key])) sessionStorage.removeItem(storageKey);
    } catch {}
  }

  let referrer = 'direct';
  try {
    const from = new URL(document.referrer);
    if (/^https?:$/.test(from.protocol)) referrer = clean(from.hostname) || 'direct';
  } catch {}
  const context = {
    ...utms,
    device: innerWidth < 600 ? 'mobile' : innerWidth < 1024 ? 'tablet' : 'desktop',
    referrer_host: referrer,
    // Canonical route supplied by the template, even for a user-controlled 404 URL.
    page_path: path,
  };

  function loadProvider(name, url, init) {
    providers[name] = 'loading';
    const script = document.createElement('script');
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    script.src = url;
    script.onload = () => {
      try {
        init();
        providers[name] = 'on';
      } catch {
        providers[name] = 'blocked';
      }
      renderDebug();
    };
    script.onerror = () => {
      providers[name] = 'blocked';
      if (name === 'PostHog') pending.length = 0;
      renderDebug();
    };
    document.head.append(script);
  }

  // Keep only the envelope needed to ingest anonymous events. The SDK otherwise
  // adds full URLs, referrers, browser details and initial person properties.
  const envelope = ['token', 'distinct_id', '$lib', '$lib_version', '$process_person_profile', '$geoip_disable'];
  function beforeSend(payload) {
    if (!names.includes(payload.event)) return null;
    const properties = pick(payload.properties, [...envelope, ...props, ...Object.keys(context)]);
    properties.$geoip_disable = true;
    return { event: payload.event, uuid: payload.uuid, timestamp: payload.timestamp, properties };
  }

  function capture(name, params) {
    try { window.posthog.capture(name, { ...params }); } catch {}
  }

  if (posthogKey) {
    const assets = posthogHost.replace(/^https:\/\/(us|eu)\.i\.posthog\.com$/, 'https://$1-assets.i.posthog.com');
    loadProvider('PostHog', assets + '/static/array.js', () => {
      window.posthog.init(posthogKey, {
        api_host: posthogHost,
        persistence: 'memory',
        disable_persistence: true,
        person_profiles: 'identified_only',
        capture_pageview: false,
        capture_pageleave: false,
        autocapture: false,
        rageclick: false,
        capture_performance: false,
        capture_exceptions: false,
        disable_session_recording: true,
        disable_surveys: true,
        disable_external_dependency_loading: true,
        advanced_disable_flags: true,
        save_campaign_params: false,
        save_referrer: false,
        ip: false,
        before_send: beforeSend,
      });
      // Never replay the public ring buffer. It can be truncated or edited while loading.
      for (const [name, params] of pending.splice(0)) capture(name, params);
    });
  }

  function google(...args) {
    if (!gtagId) return;
    try { window.gtag(...args); } catch {}
  }

  if (gtagId) {
    window.dataLayer ||= [];
    window.gtag ||= function () { window.dataLayer.push(arguments); };
    google('consent', 'default', {
      analytics_storage: 'denied', ad_storage: 'denied',
      ad_user_data: 'denied', ad_personalization: 'denied',
    });
    google('js', new Date());
    google('config', gtagId, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: location.origin + path,
      page_referrer: referrer === 'direct' ? '' : 'https://' + referrer + '/',
    });
    loadProvider('GA4', 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gtagId), () => {});
  }

  function track(name, input = {}) {
    if (!names.includes(name)) return null;
    const params = { ...context, ...(game && { game }), ...pick(input, props) };
    const detail = Object.freeze({ event: name, t: Date.now(), ...params });
    events.push(detail);
    if (events.length > 100) events.shift();
    if (providers.PostHog === 'on') capture(name, params);
    if (providers.PostHog === 'loading') pending.push([name, { ...params }]);
    google('event', name, params);
    window.dispatchEvent(new CustomEvent('s3t:funnel', { detail }));
    return detail;
  }

  window.S3T_ATTRIBUTION = {
    events, track,
    getUtms: () => ({ ...utms }),
    trackEmailSignupSuccess(sourcePage, extra) {
      const source = clean(sourcePage) || path;
      track('email_signup', { placement: source, ...extra });
      google('event', 'generate_lead', { ...context, currency: 'USD', value: 3, source_page: source });
      if (label) google('event', 'conversion', { send_to: gtagId + '/' + label, value: 3, currency: 'USD' });
    },
    trackItchClick(placement) {
      placement = clean(placement) || 'hero';
      track('cta_click', { placement, dest: 'itch' });
      google('event', 'click_itch_pwyw', { ...context, currency: 'USD', value: 7, placement });
    },
    trackPatreonClick(placement, extra) {
      placement = clean(placement) || 'hero';
      track('membership_click', { placement, ...extra });
      google('event', 'click_patreon_cta', { ...context, currency: 'USD', value: 10, placement });
    },
  };

  track('visit', { placement: referrer });
  document.addEventListener('click', event => {
    const el = event.target.closest?.('[data-we3d-play-cta],[data-arm-play-cta],[data-s3t-cta],a[href="/smoove-off/"]');
    if (!el) return;
    const { we3dPlayCta, armPlayCta, s3tCta, s3tDest } = el.dataset;
    const dest = s3tDest || el.pathname;
    track('cta_click', {
      game: we3dPlayCta != null ? 'wolfepstein-3d' : armPlayCta != null ? 'a-reasonable-man'
        : dest === '/smoove-off/' ? 'smoove-off' : game,
      placement: we3dPlayCta || armPlayCta || s3tCta || 'slate',
      dest,
    });
  }, true);

  if (query.get('s3t_debug') === '1') {
    const show = async () => {
      const { inspector } = await import('/s3t-debug.js');
      renderDebug = inspector(events, context, providers, tags);
      window.addEventListener('s3t:funnel', renderDebug);
      renderDebug();
    };
    if (document.body) show();
    else document.addEventListener('DOMContentLoaded', show, { once: true });
  }
}
