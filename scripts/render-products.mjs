// Renders content/products/*.json into HTML:
//   - product cards that replace the <!--PRODUCTS:<category>--> markers in produk/*.html
//   - the featured cards that replace <!--FEATURED-->...<!--/FEATURED--> on the home page
//   - one detail page per product (produk/<id>.html), see renderDetailPage()
// A product's URL is its file name (content/products/<id>.json), which never changes
// when the display name is edited, so shared links keep working.
//
// Series: products that share the same `series` text (and have a `variant` label such as
// "1/2 PK") are shown as ONE card and ONE page (produk/<series-slug>.html) with a PK
// picker. Each product's own URL produk/<id>.html redirects to that page with the
// variant preselected (#<id>). A series with fewer than 2 shown products is not grouped.
export { loadProducts } from "./render/common.mjs";
export { buildEntities } from "./render/entities.mjs";
export { buildSearchIndex } from "./render/cards.mjs";
export { renderCategory, renderFeatured, expandProductMarkers } from "./render/category.mjs";
export { renderDetailPages } from "./render/detail.mjs";
