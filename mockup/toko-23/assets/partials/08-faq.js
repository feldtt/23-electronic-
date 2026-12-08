  // FAQ items (<details class="faq-item">, home, faq.html, service pages): open and close with a short
  // height slide instead of jumping. The answer fades in; "+" turns into "−" in CSS. A click during the
  // animation turns it around from where it is. Reduced motion: the plain instant toggle.
  (function () {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const EASE = 'cubic-bezier(.2, .8, .2, 1)';
    const ms = (px) => Math.min(380, Math.max(220, px * 1.4)); // longer answers take a little longer
    document.addEventListener('click', (e) => {
      const summary = e.target.closest('.faq-item > summary');
      if (!summary || reduce.matches) return;
      const d = summary.parentElement;
      if (!d.animate) return;
      e.preventDefault();
      const start = d.getBoundingClientRect().height; // where it is now, also mid-animation
      if (d._anim) { d._anim.onfinish = null; d._anim.cancel(); }
      const closing = d.open && !d.classList.contains('is-closing');
      let end;
      if (closing) {
        d.classList.add('is-closing');
        end = summary.getBoundingClientRect().height + (d.offsetHeight - d.clientHeight); // + borders
      } else {
        d.classList.remove('is-closing');
        const wasOpen = d.open;
        d.open = true;
        end = d.getBoundingClientRect().height;
        const p = d.querySelector(':scope > :not(summary)');
        if (p && !wasOpen) p.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE });
      }
      d.style.overflow = 'hidden';
      const anim = d._anim = d.animate({ height: [`${start}px`, `${end}px`] }, { duration: ms(Math.abs(end - start)), easing: EASE });
      anim.onfinish = () => {
        d._anim = null;
        if (closing) { d.open = false; d.classList.remove('is-closing'); }
        d.style.overflow = '';
      };
    });
  })();
