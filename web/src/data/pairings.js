/* "Goes well with" on product pages: things customers usually order
   together. Edit freely: keys and values are product web addresses (the
   part after /products/). A product without its own line uses its
   category's line. Types (Velvet Business Cards…) use their range's line. */

export const PAIRS_BY_PRODUCT = {
  'business-cards': ['letterhead', 'envelope', 'presentation-folders', 'name-badge', 'pen-printing'],
  flyers: ['poster', 'roll-up-stands', 'brochures', 'sticker'],
  leaflet: ['flyers', 'brochures', 'poster', 'roll-up-stands'],
  brochures: ['flyers', 'catalog', 'presentation-folders', 'roll-up-stands'],
  poster: ['flyers', 'roll-up-stands', 'banner', 'x-stands'],
  letterhead: ['business-cards', 'envelope', 'invoice-book', 'presentation-folders'],
  envelope: ['letterhead', 'business-cards', 'invoice-book', 'sticker'],
  'invoice-book': ['letterhead', 'business-cards', 'envelope', 'stamps'],
  'wedding-card': ['envelope', 'greeting-card', 'custom-ribbon', 'gift-wrapping'],
  'greeting-card': ['envelope', 'gift-wrapping', 'custom-ribbon', 'sticker'],
  calendar: ['diary', 'notebook-printing', 'pen-printing', 'mug-printing'],
  diary: ['pen-printing', 'notebook-printing', 'calendar', 'corporate-kit'],
  journal: ['pen-printing', 'diary', 'notebook-printing', 'corporate-kit'],
  banner: ['roll-up-stands', 'x-stands', 'flex-banner-printing', 'custom-flag'],
  'roll-up-stands': ['pop-up-stands', 'x-stands', 'flyers', 'custom-flag'],
  'pop-up-stands': ['roll-up-stands', 'table-cloths', 'flyers', 'custom-flag'],
  'x-stands': ['roll-up-stands', 'banner', 'poster', 'flyers'],
  box: ['paper-bag', 'sticker', 'product-label', 'custom-ribbon'],
  'paper-bag': ['box', 'sticker', 'hang-tag', 'custom-ribbon'],
  'product-label': ['box', 'roll-labels', 'paper-bag', 'hang-tag'],
  'hang-tag': ['custom-woven-labels', 'paper-bag', 'custom-ribbon', 'product-label'],
  sticker: ['product-label', 'roll-labels', 'box', 'paper-bag'],
  magnet: ['magnetic-car-signs', 'car-stickers', 'business-cards', 'calendar'],
  'mug-printing': ['corporate-kit', 'pen-printing', 'notebook-printing', 't-shirt-printing'],
  'pen-printing': ['notebook-printing', 'diary', 'corporate-kit', 'mug-printing'],
  'notebook-printing': ['pen-printing', 'diary', 'corporate-kit', 'mug-printing'],
  'corporate-kit': ['notebook-printing', 'pen-printing', 'mug-printing', 'usb'],
  'cap-printing': ['t-shirt-printing', 'embroidery-cap', 'hoodie-printing', 'lanyard'],
  'embroidery-cap': ['embroidery-shirts', 'embroidery-hoodie', 'custom-patch', 't-shirt-printing'],
  'embroidery-shirts': ['embroidery-cap', 'embroidery-hoodie', 'custom-patch', 'name-badge'],
  't-shirt-printing': ['cap-printing', 'hoodie-printing', 'custom-patch', 'lanyard'],
  'custom-flag': ['banner', 'roll-up-stands', 'table-cloths', 'custom-ribbon'],
  lanyard: ['name-badge', 'pvc-id-card', 'cap-printing', 't-shirt-printing'],
  'name-badge': ['lanyard', 'pvc-id-card', 'business-cards', 'embroidery-shirts'],
  'pvc-id-card': ['lanyard', 'name-badge', 'business-cards', 'nfc-card'],
  'sign-board': ['led-sign-board', '3d-letter-signs', 'window-vinyl-lettering', 'flex-banner-printing'],
  'led-sign-board': ['sign-board', '3d-letter-signs', 'window-vinyl-lettering', 'frosted-glass-stickers'],
  '3d-letter-signs': ['led-sign-board', 'sign-board', 'wall-vinyl-lettering', 'name-plate'],
  'flex-banner-printing': ['banner', 'roll-up-stands', 'sign-board', 'x-stands'],
  'table-runner': ['table-cloths', 'custom-flag', 'roll-up-stands', 'pop-up-stands'],
  'table-cloths': ['table-runner', 'pop-up-stands', 'roll-up-stands', 'custom-flag'],
};

export const PAIRS_BY_CATEGORY = {
  printing: ['business-cards', 'flyers', 'roll-up-stands', 'sticker'],
  'digital-offset-printing': ['business-cards', 'letterhead', 'envelope', 'brochures'],
  'woven-labels': ['hang-tag', 'paper-bag', 'custom-ribbon', 'product-label'],
  signboards: ['sign-board', 'led-sign-board', 'window-vinyl-lettering', 'flex-banner-printing'],
  gifts: ['corporate-kit', 'mug-printing', 'pen-printing', 'notebook-printing'],
  stickers: ['die-cut-stickers', 'roll-labels', 'window-vinyl-lettering', 'car-stickers'],
  fabric: ['t-shirt-printing', 'embroidery-cap', 'custom-patch', 'embroidery-shirts'],
  'vehicle-branding': ['magnetic-car-signs', 'car-stickers', 'one-way-vision-stickers', 'business-cards'],
};

/** Up to 4 product cards that go well with product `p`, looked up in the catalogue. */
export function pairsFor(p, products) {
  const key = p.parent?.slug ?? p.id;
  const slugs = PAIRS_BY_PRODUCT[key] ?? PAIRS_BY_CATEGORY[p.category] ?? [];
  const byId = new Map(products.map((x) => [x.id, x]));
  return slugs
    .filter((s) => s !== p.id && s !== key)
    .map((s) => byId.get(s))
    .filter(Boolean)
    .slice(0, 4)
    .map((x) => ({ slug: x.id, name: x.name, image: x.image, shape: x.shape, color: x.color, note: x.categoryName }));
}
