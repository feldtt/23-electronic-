// Product cards (category pages, home, related products) and the header search index.
import { noPhotoIcon, cardCta, defaultMessage, esc, formatPrice, orderable, pkValue, soldOut } from "./common.mjs";
import { allSoldOut, brandOf, buildEntities, entityByOrder, entityTitle, maxPrice, minPrice } from "./entities.mjs";
import { isSizeGroup, kgLabel, literBand, literOf, pkLabel, shortLabels, tvRes, tvSize } from "./labels.mjs";


// `prefix` is the path from the page to produk/, '' on produk/*.html and 'produk/' on the home page.
// `first`: one of the first cards on screen, so its photo loads right away instead of lazily (normal priority:
// fetchpriority=high made the page text show later on slow connections, measured).
export function card(e, prefix = "", first = false) {
  const p = e.lead;
  const isSeries = !!e.series;
  const title = entityTitle(e);
  const href = `${prefix}${e.id}.html`;
  const photo = p.photos[0];
  const anyOff = e.members.some((m) => m.discount > 0);
  const badge = allSoldOut(e) ? '<span class="card-badge gray">Stok habis</span>'
    : !isSeries && p.discount > 0 ? `<span class="card-badge red">Hemat ${esc(formatPrice(p.discount))}</span>`
    : anyOff ? '<span class="card-badge red">Ada diskon</span>' : "";
  const img = photo
    ? `<a class="card-img has-photo" href="${esc(href)}" tabindex="-1" aria-hidden="true">${badge}<img src="${esc(photo)}" alt="${esc(p.alt || title)}" ${first ? "" : 'loading="lazy"'}></a>`
    : `<a class="card-img" href="${esc(href)}" tabindex="-1" aria-hidden="true">${badge}${noPhotoIcon(e.category)}</a>`;
  let priceText;
  let meta;
  let metaHtml = null;
  let msg;
  let cta;
  let waData = "";
  if (isSeries) {
    const lowest = minPrice(e);
    const highest = maxPrice(e);
    // One price when all variants cost the same, otherwise the range. Hovering a chip shows that variant's price.
    priceText = !lowest ? "Cek harga via WA" : lowest === highest ? formatPrice(lowest) : `${formatPrice(lowest)} - ${formatPrice(highest).replace(/^Rp /, "")}`;
    const modelOf = (m) => String(m.model ?? "").trim();
    const leadModel = modelOf(e.lead);
    // Model (type) line first, PK chips below it. Hovering a chip swaps the model, price shows that PK too.
    const short = shortLabels(e.members);
    metaHtml = `${leadModel ? `<div class="card-model"><span>${esc(leadModel)}</span></div>` : ""}<div class="card-variants">${e.members.map((m, mi) => soldOut(m)
      // Sold out: still shown so the visitor sees the size exists, but grey and not a link.
      ? `<span class="cv-chip off" aria-disabled="true" title="${esc(String(m.variant).trim())}: stok habis">${esc(short ? short[mi] : String(m.variant).trim())}</span>`
      : `<a class="cv-chip" href="${esc(`${href}#${m.id}`)}" title="Lihat ${esc(String(m.variant).trim())}" data-model="${esc(modelOf(m))}" data-photo="${esc(m.photos[0] ?? "")}" data-price="${esc(formatPrice(m.price) ?? "Cek harga via WA")}" data-old="${esc(formatPrice(m.listPrice) ?? "")}" data-ask="${orderable(m) ? "" : "1"}">${esc(short ? short[mi] : String(m.variant).trim())}</a>`).join("")}</div>`;
    // Order only when every size in stock is ready; picking a size (touch) switches to what that size needs.
    const inStock = e.members.filter((m) => !soldOut(m));
    const ready = inStock.length > 0 && inStock.every(orderable);
    const orderText = `Halo 23 Electronic, saya mau order ${title}`;
    const askText = `Halo 23 Electronic, mau tanya stok & harga ${title}`;
    msg = `${ready ? orderText : askText}.`;
    cta = ready ? "Order" : allSoldOut(e) ? "Tanya stok" : "Tanya stok & harga";
    waData = ` data-order="${esc(orderText)}" data-asking="${esc(askText)}"`;
  } else {
    priceText = formatPrice(p.price) ?? "Cek harga via WA";
    const model = String(p.model ?? "").trim();
    const pk = String(p.variant ?? "").trim();
    metaHtml = model || pk ? `${model ? `<div class="card-model"><span>${esc(model)}</span></div>` : ""}${pk ? `<div class="card-variants"><span class="cv-chip">${esc(pk)}</span></div>` : ""}` : null;
    meta = p.description;
    msg = defaultMessage(p);
    cta = cardCta(p);
  }
  const brand = brandOf(p.title);
  const pks = [...new Set(e.members.map((m) => pkLabel(m)).filter(Boolean))];
  const kgs = [...new Set(e.members.map((m) => kgLabel(m)).filter(Boolean))];
  const tipeGroups = e.category === "tv" ? e.groups.filter((g) => !isSizeGroup(g)) : e.groups;
  const sizes = [...new Set(e.members.map(tvSize).filter(Boolean))];
  const ress = [...new Set(e.members.map(tvRes).filter(Boolean))];
  const lts = [...new Set(e.members.map((m) => literBand(literOf(m))).filter(Boolean))];
  return `<div class="card" data-id="${esc(e.id)}" data-uk="${esc(sizes.join("|"))}" data-res="${esc(ress.join("|"))}" data-brand="${esc(brand)}" data-tipe="${esc(tipeGroups.join("|"))}" data-pk="${esc(pks.join("|"))}" data-kg="${esc(kgs.join("|"))}" data-lt="${esc(lts.join("|"))}">
              ${img}
              <div class="card-body">
                <h3><a class="card-title" href="${esc(href)}">${esc(title)}</a></h3>
                ${metaHtml ?? `<div class="card-meta">${esc(meta)}</div>`}
                ${anyOff ? `<s class="price-old"${!isSeries ? "" : " hidden"}>${esc(isSeries ? "" : formatPrice(p.listPrice))}</s>` : ""}
                <div class="price${/\d/.test(priceText) ? "" : " is-ask"}">${esc(priceText)}</div>
                <div class="card-loc"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>Ciputat</div>
                <a class="card-wa wa-link" href="https://wa.me/628111523239" data-msg="${esc(msg)}"${waData} aria-label="${esc(cta)} ${esc(title)} via WhatsApp"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${WA_PATH}"/></svg><span class="cw-l">${esc(cta)}</span></a>
              </div>
            </div>`;
}
export const WA_PATH = "M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1l-1 1.1c-.2.2-.4.2-.6.1-.9-.4-1.7-.9-2.5-1.6-.7-.6-1.2-1.4-1.6-2.2-.2-.3 0-.5.1-.6l.4-.5c.1-.2.2-.3.3-.5 0-.2 0-.3-.1-.5l-1-2.2c-.2-.5-.4-.5-.7-.5h-.5c-.2 0-.5.2-.7.4-.9.9-1.4 2.1-1.4 3.3.1 1.5.7 3 1.6 4.2 1.7 2.4 3.9 4.2 6.5 5.2.7.3 1.3.5 2 .6.7.1 1.3.1 2 0 .8-.1 1.6-.7 2.1-1.4.3-.4.4-.9.5-1.4v-.6c0-.1-.2-.2-.5-.3zM12 0C5.4 0 0 5.4 0 12c0 2.1.6 4.1 1.6 5.9L0 24l6.3-1.6c1.7.9 3.7 1.4 5.7 1.4 6.6 0 12-5.4 12-12S18.6 0 12 0z";

// Flat list for the header search (public/assets/search-index.json). u = page path, k = extra search text.
export function buildSearchIndex(products) {
  return buildEntities(products).sort(entityByOrder).map((e) => {
    const lo = minPrice(e);
    const hi = maxPrice(e);
    return {
      t: entityTitle(e),
      u: `/produk/${e.id}.html`,
      m: e.series ? "" : String(e.lead.model ?? "").trim(),
      c: e.category,
      g: e.groups,
      i: e.lead.photos[0] ?? "",
      // PK sizes (0.5, 0.75, 1, 1.5 ...) so "ac 1 pk" can match on size instead of substrings.
      v: [...new Set(e.members.map((m) => {
        const raw = String(m.variant || "").trim() || (String(m.title).match(/(\d+(?:[.,]\d+)?(?:\s*\/\s*\d+)?)\s*PK/i) || [])[1];
        const n = pkValue(raw);
        return n === 99 ? null : n;
      }).filter((n) => n !== null))],
      s: e.series ? e.members.map((m, mi) => ({ v: String(m.variant).trim(), l: (shortLabels(e.members) || [])[mi] || "", p: formatPrice(m.price) ?? "", o: formatPrice(m.listPrice) ?? "", ...(soldOut(m) ? { so: 1 } : {}), id: m.id, mo: String(m.model ?? "").trim(), ph: m.photos[0] ?? "" })) : undefined,
      p: !lo ? "" : lo === hi ? formatPrice(lo) : `${formatPrice(lo)} - ${formatPrice(hi).replace(/^Rp /, "")}`,
      // o = normal price before the discount (single products only), f = "Produk pilihan" in the search panel.
      o: !e.series && e.lead.listPrice ? formatPrice(e.lead.listPrice) : undefined,
      f: e.featured ? 1 : undefined,
      // series: often the old model-style name ("Sharp SJ-236"), so it stays searchable.
      // "split" so "ac split" still finds AC now that titles are "AC Daikin 1 PK Inverter".
      k: [...new Set(e.members.flatMap((m) => [m.title, m.model, m.variant, m.series, m.id.replace(/-/g, " ")]).concat(e.category === "ac" ? ["split"] : []))].filter(Boolean).join(" "),
    };
  });
}
