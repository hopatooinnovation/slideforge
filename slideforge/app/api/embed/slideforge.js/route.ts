// app/api/embed/slideforge.js/route.ts
// This endpoint serves the public JS bundle that runs on merchant storefronts
// It reads slideshow data from our API and renders the correct layout

import { NextRequest, NextResponse } from "next/server";

const JS = `
(function() {
  'use strict';

  const APP_URL = '${process.env.SHOPIFY_APP_URL}';

  async function fetchSlideshow(id) {
    try {
      const res = await fetch(APP_URL + '/api/public/slideshow/' + id);
      if (!res.ok) return null;
      return res.json();
    } catch { return null; }
  }

  function injectStyles() {
    if (document.getElementById('sf-styles')) return;
    const style = document.createElement('style');
    style.id = 'sf-styles';
    style.textContent = \`
      .sf-wrap { position:relative; overflow:hidden; width:100% }
      .sf-slides { display:flex; transition:transform .5s cubic-bezier(.4,0,.2,1) }
      .sf-slide { flex-shrink:0; width:100%; position:relative }
      .sf-slide img { width:100%; height:100%; display:block }
      .sf-arrow { position:absolute; top:50%; transform:translateY(-50%); z-index:10;
        width:40px; height:40px; border-radius:50%; border:none; cursor:pointer;
        background:rgba(255,255,255,.9); display:flex; align-items:center; justify-content:center;
        font-size:18px; box-shadow:0 2px 8px rgba(0,0,0,.2); transition:all .15s }
      .sf-arrow:hover { background:#fff; box-shadow:0 4px 16px rgba(0,0,0,.25) }
      .sf-arrow-l { left:12px } .sf-arrow-r { right:12px }
      .sf-dots { display:flex; justify-content:center; gap:6px; padding:10px 0 }
      .sf-dot { width:6px; height:6px; border-radius:50%; background:rgba(0,0,0,.25);
        cursor:pointer; transition:all .2s; border:none }
      .sf-dot.on { width:18px; border-radius:3px }
      .sf-caption { position:absolute; bottom:0; left:0; right:0; padding:20px 24px;
        background:linear-gradient(transparent,rgba(0,0,0,.6)); color:#fff }
      .sf-caption h3 { margin:0 0 6px; font-size:1.4em; font-weight:700 }
      .sf-caption a { display:inline-block; background:var(--sf-accent,#6f5ef0);
        color:#fff; padding:8px 20px; border-radius:6px; text-decoration:none;
        font-size:.85em; font-weight:600; margin-top:8px }
      /* Marquee */
      .sf-marquee-inner { display:flex; gap:16px; animation:sfMarquee 20s linear infinite }
      .sf-marquee-inner:hover { animation-play-state:paused }
      @keyframes sfMarquee { from{transform:translateX(0)} to{transform:translateX(-50%)} }
      /* Logo band */
      .sf-logoband { display:flex; align-items:center; justify-content:center;
        gap:32px; flex-wrap:wrap; padding:16px 24px }
      .sf-logoband img { height:40px; width:auto; object-fit:contain;
        filter:grayscale(30%); transition:filter .2s; opacity:.85 }
      .sf-logoband img:hover { filter:none; opacity:1 }
      /* Mosaic */
      .sf-mosaic { display:grid; grid-template-columns:1fr 1fr;
        grid-template-rows:auto; gap:4px }
      .sf-mosaic .tall { grid-row:span 2 }
      /* Carousel */
      .sf-carousel-wrap { display:flex; gap:12px; align-items:center; justify-content:center; padding:8px 0 }
      .sf-carousel-side { flex:0 0 auto; opacity:.55; transform:scale(.9);
        border-radius:8px; overflow:hidden; transition:all .3s }
      .sf-carousel-main { flex:0 0 auto; border-radius:12px; overflow:hidden;
        box-shadow:0 8px 32px rgba(0,0,0,.2); z-index:2; transition:all .3s }
    \`;
    document.head.appendChild(style);
  }

  function buildHero(slides, idx, settings, accent) {
    const sl = slides[idx];
    return \`<div class="sf-wrap" style="aspect-ratio:\${settings.aspectRatio||'16/9'};--sf-accent:\${accent}">
      <div class="sf-slides" style="height:100%">
        \${slides.map(s => \`
          <div class="sf-slide" style="height:100%">
            \${s.imageUrl ? \`<img src="\${s.imageUrl}" alt="\${s.alt||''}" loading="lazy" style="object-fit:\${s.fit||'cover'};object-position:\${s.position||'center'}">\` : ''}
            \${s.caption ? \`<div class="sf-caption"><h3>\${s.caption}</h3>\${s.link?\`<a href="\${s.link}" target="\${s.linkTarget||'_self'}">Shop Now</a>\`:''}</div>\` : ''}
          </div>
        \`).join('')}
      </div>
      \${slides.length>1?\`<button class="sf-arrow sf-arrow-l" aria-label="Previous">&#8249;</button><button class="sf-arrow sf-arrow-r" aria-label="Next">&#8250;</button>\`:''}
      <div class="sf-dots">\${slides.map((_,i)=>\`<button class="sf-dot\${i===0?' on':''}" aria-label="Slide \${i+1}"></button>\`).join('')}</div>
    </div>\`;
  }

  function buildMarquee(slides, settings) {
    const doubled = [...slides, ...slides];
    return \`<div class="sf-wrap" style="overflow:hidden;padding:12px 0">
      <div class="sf-marquee-inner">
        \${doubled.map(s => \`
          <div style="flex-shrink:0;\${s.link?\`cursor:pointer\`:''}" \${s.link?\`onclick="location.href='\${s.link}'"\`:''}>
            \${s.imageUrl?\`<img src="\${s.imageUrl}" alt="\${s.alt||''}" style="height:\${settings.logoHeight||'60px'};width:auto;object-fit:contain" loading="lazy">\`:''}
          </div>
        \`).join('')}
      </div>
    </div>\`;
  }

  function buildLogoBand(slides) {
    return \`<div class="sf-logoband">
      \${slides.map(s => s.imageUrl ? \`
        \${s.link?\`<a href="\${s.link}" target="\${s.linkTarget||'_self'}">\`:'<div>'}
          <img src="\${s.imageUrl}" alt="\${s.alt||''}">
        \${s.link?'</a>':'</div>'}
      \`:'').join('')}
    </div>\`;
  }

  function initSlider(wrap) {
    const track = wrap.querySelector('.sf-slides');
    const dots = wrap.querySelectorAll('.sf-dot');
    const slides = wrap.querySelectorAll('.sf-slide');
    if (!track || slides.length < 2) return;

    let current = 0;

    function go(n) {
      current = (n + slides.length) % slides.length;
      track.style.transform = \`translateX(-\${current * 100}%)\`;
      dots.forEach((d, i) => d.classList.toggle('on', i === current));
    }

    wrap.querySelector('.sf-arrow-l')?.addEventListener('click', () => go(current - 1));
    wrap.querySelector('.sf-arrow-r')?.addEventListener('click', () => go(current + 1));
    dots.forEach((d, i) => d.addEventListener('click', () => go(i)));

    // Auto-play
    const speed = parseInt(wrap.dataset.speed || '4000');
    if (wrap.dataset.autoplay !== 'false') {
      let timer = setInterval(() => go(current + 1), speed);
      if (wrap.dataset.pauseOnHover === 'true') {
        wrap.addEventListener('mouseenter', () => clearInterval(timer));
        wrap.addEventListener('mouseleave', () => { timer = setInterval(() => go(current + 1), speed); });
      }
    }

    // Touch swipe
    let touchX = 0;
    wrap.addEventListener('touchstart', e => { touchX = e.touches[0].clientX; }, { passive: true });
    wrap.addEventListener('touchend', e => {
      const diff = touchX - e.changedTouches[0].clientX;
      if (Math.abs(diff) > 40) go(current + (diff > 0 ? 1 : -1));
    });
  }

  async function init() {
    injectStyles();
    const embeds = document.querySelectorAll('[data-slideforge-id]');

    for (const el of embeds) {
      const id = el.dataset.slideforgId || el.getAttribute('data-slideforge-id');
      const data = await fetchSlideshow(id);
      if (!data) { el.innerHTML = ''; continue; }

      const { slideshow } = data;
      const { slides, layout, accent, settings = {} } = slideshow;
      if (!slides?.length) continue;

      el.style.setProperty('--sf-accent', accent || '#6f5ef0');

      switch (layout) {
        case 'MARQUEE':   el.innerHTML = buildMarquee(slides, settings); break;
        case 'LOGOBAND':  el.innerHTML = buildLogoBand(slides); break;
        default:          el.innerHTML = buildHero(slides, 0, settings, accent); break;
      }

      el.querySelectorAll('[data-sf-slider]').forEach(initSlider);
      el.querySelectorAll('.sf-wrap').forEach(initSlider);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
`;

export async function GET(_req: NextRequest) {
  return new NextResponse(JS, {
    headers: {
      "Content-Type": "application/javascript",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=60",
    },
  });
}
