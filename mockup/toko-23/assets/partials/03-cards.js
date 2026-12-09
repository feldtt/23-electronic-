  // Photo skeleton (styles.css "Loading skeletons"): a photo frame shimmers until its photo has loaded, then the
  // photo fades in. Frames added later (search results) are picked up by the observer.
  (function () {
    const BOX = '.card-img.has-photo, .hot-img, .cat-thumb, .pd-main';
    const watch = (box) => {
      if (box.__ph) return;
      box.__ph = true;
      const img = box.querySelector('img');
      const done = () => box.classList.add('ph-done');
      if (!img || img.complete) return done(); // complete = loaded, or failed (then the frame stops shimmering too)
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    };
    const scan = (root) => { if (root.matches && root.matches(BOX)) watch(root); root.querySelectorAll(BOX).forEach(watch); };
    scan(document);
    document.documentElement.classList.add('ph-js');
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) scan(n); }))).observe(document.body, { childList: true, subtree: true });
  })();

  // Product card PK chips, per-button WhatsApp messages, sticky button.
  // Product cards of a series: hovering (or focusing) a PK chip shows that variant's price on the card.
  window.__wireChips = (root = document) => root.querySelectorAll('.cv-chip[data-price]').forEach((chip) => {
    if (chip.dataset.wired) return;
    chip.dataset.wired = '1';
    const priceEl = chip.closest('.card-body')?.querySelector('.price');
    if (!priceEl) return;
    const base = priceEl.textContent;
    // Discounted variants: the struck-through normal price above the price (empty line kept for the others).
    const oldEl = chip.closest('.card-body')?.querySelector('.price-old');
    const baseOld = oldEl ? oldEl.textContent : '';
    const setOld = (t) => { if (oldEl) { oldEl.textContent = t; oldEl.hidden = !t; } };
    const modelEl = chip.closest('.card-body')?.querySelector('.card-model span');
    const baseModel = modelEl ? modelEl.textContent : '';
    const imgEl = chip.closest('.card')?.querySelector('.card-img img');
    const basePhoto = imgEl ? imgEl.getAttribute('src') : '';
    // Preload the variant photo and swap only once it is decoded, so the card never goes blank (flicker).
    // Preloading starts when the pointer or a finger reaches the card, not on page load: a category page has
    // dozens of variant photos and fetching them all up front slowed the photos the visitor actually sees.
    let pre = null;
    const preload = () => { if (!pre && imgEl && chip.dataset.photo) { pre = new Image(); pre.src = chip.dataset.photo; } };
    const cardEl = chip.closest('.card');
    if (cardEl) {
      cardEl.addEventListener('pointerenter', preload, { once: true });
      cardEl.addEventListener('touchstart', preload, { once: true, passive: true });
    }
    const setPhoto = (src) => {
      if (!imgEl || !src || imgEl.getAttribute('src') === src) return;
      const next = src === chip.dataset.photo && pre ? pre : new Image();
      if (next !== pre) next.src = src;
      const tok = imgEl._tok = (imgEl._tok || 0) + 1;
      const apply = () => { if (imgEl._tok !== tok) return; imgEl.removeAttribute('loading'); imgEl.src = src; };
      (next.decode ? next.decode() : Promise.resolve()).then(apply, apply);
    };
    const show = () => { preload(); setPhoto(chip.dataset.photo); priceEl.textContent = chip.dataset.price; setOld(chip.dataset.old || ''); if (modelEl && chip.dataset.model) modelEl.textContent = chip.dataset.model; };
    const reset = () => { setPhoto(basePhoto); priceEl.textContent = base; setOld(baseOld); if (modelEl) modelEl.textContent = baseModel; };
    chip.addEventListener('mouseenter', show);
    chip.addEventListener('focus', show);
    // A chip picked by tapping stays shown until another one is picked (tapping elsewhere does not undo it).
    const leave = () => { if (chip.dataset.preview !== '1') reset(); };
    chip.addEventListener('mouseleave', leave);
    chip.addEventListener('blur', leave);
    // Touch screens have no hover: first tap on a chip picks it (photo, price, model, and the card's links and
    // WhatsApp message follow it), the second tap on the same chip opens the page.
    const touch = window.matchMedia('(hover: none)');
    const body = chip.closest('.card-body');
    if (touch.matches && body && !body.querySelector('.cv-hint') && body.querySelectorAll('.cv-chip[data-price]').length > 1) {
      priceEl.insertAdjacentHTML('afterend', '<div class="cv-hint">Ketuk ukuran untuk harga</div>');
    }
    chip.addEventListener('click', (ev) => {
      if (!touch.matches || chip.dataset.preview === '1') return;
      ev.preventDefault();
      chip.closest('.card-variants')?.querySelectorAll('.cv-chip').forEach((c) => { c.dataset.preview = ''; c.classList.remove('on'); });
      chip.dataset.preview = '1'; chip.classList.add('on'); show();
      const hint = body && body.querySelector('.cv-hint');
      if (hint) hint.hidden = true;
      if (cardEl) {
        cardEl.querySelectorAll('a.card-title, a.card-img').forEach((a) => { a.href = chip.href; });
        const wa = cardEl.querySelector('.wa-link[data-msg]');
        if (wa && window.__waUrl) {
          const model = chip.dataset.model ? ` (${chip.dataset.model})` : '';
          // The picked size decides: ready = Order with its price, "Cek gudang dulu" or no price = ask first.
          const ask = chip.dataset.ask === '1';
          const head = (ask ? wa.dataset.asking : wa.dataset.order) || wa.dataset.msg.replace(/\.\s*$/, '');
          const price = !ask && /\d/.test(chip.dataset.price || '') ? `, harga ${chip.dataset.price}` : '';
          wa.href = window.__waUrl(`${head}, ukuran ${chip.textContent.trim()}${model}${price}.`);
          const lbl = wa.querySelector('.cw-l');
          if (lbl && chip.dataset.ask !== undefined) lbl.textContent = ask ? 'Tanya stok & harga' : 'Order';
        }
      }
    });
  });
  window.__wireChips();

  // Per-button WhatsApp messages (product cards, product pages): <a class="wa-link" data-msg="...">
  window.__waUrl = (msg) => `https://wa.me/${waNumber}?text=${encodeURIComponent(msg || 'Halo 23 Electronic')}`;
  document.querySelectorAll('.wa-link').forEach((a) => {
    a.href = window.__waUrl(a.dataset.msg);
    a.target = '_blank';
    a.rel = 'noopener';
  });

  // Sticky
  const stick = document.createElement('div');
  stick.innerHTML = sticky.trim();
  document.body.appendChild(stick.firstElementChild);
