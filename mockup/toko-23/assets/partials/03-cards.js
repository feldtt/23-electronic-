  // Product card PK chips, per-button WhatsApp messages, sticky button.
  // Product cards of a series: hovering (or focusing) a PK chip shows that variant's price on the card.
  window.__wireChips = (root = document) => root.querySelectorAll('.cv-chip[data-price]').forEach((chip) => {
    if (chip.dataset.wired) return;
    chip.dataset.wired = '1';
    const priceEl = chip.closest('.card-body')?.querySelector('.price');
    if (!priceEl) return;
    const base = priceEl.textContent;
    const modelEl = chip.closest('.card-body')?.querySelector('.card-model span');
    const baseModel = modelEl ? modelEl.textContent : '';
    const imgEl = chip.closest('.card')?.querySelector('.card-img img');
    const basePhoto = imgEl ? imgEl.getAttribute('src') : '';
    // Preload the variant photo and swap only once it is decoded, so the card never goes blank (flicker).
    let pre = null;
    if (imgEl && chip.dataset.photo) { pre = new Image(); pre.src = chip.dataset.photo; }
    const setPhoto = (src) => {
      if (!imgEl || !src || imgEl.getAttribute('src') === src) return;
      const next = src === chip.dataset.photo && pre ? pre : new Image();
      if (next !== pre) next.src = src;
      const tok = imgEl._tok = (imgEl._tok || 0) + 1;
      const apply = () => { if (imgEl._tok !== tok) return; imgEl.removeAttribute('loading'); imgEl.src = src; };
      (next.decode ? next.decode() : Promise.resolve()).then(apply, apply);
    };
    const show = () => { setPhoto(chip.dataset.photo); priceEl.textContent = chip.dataset.price; if (modelEl && chip.dataset.model) modelEl.textContent = chip.dataset.model; };
    const reset = () => { setPhoto(basePhoto); priceEl.textContent = base; if (modelEl) modelEl.textContent = baseModel; };
    chip.addEventListener('mouseenter', show);
    chip.addEventListener('focus', show);
    chip.addEventListener('mouseleave', reset);
    chip.addEventListener('blur', reset);
    // Touch screens have no hover: first tap on a chip previews it (photo, price, model), second tap opens the page.
    chip.addEventListener('click', (ev) => {
      if (!window.matchMedia('(hover: none)').matches || chip.dataset.preview === '1') return;
      ev.preventDefault();
      chip.closest('.card-variants')?.querySelectorAll('.cv-chip').forEach((c) => { c.dataset.preview = ''; c.classList.remove('on'); });
      chip.dataset.preview = '1'; chip.classList.add('on'); show();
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
