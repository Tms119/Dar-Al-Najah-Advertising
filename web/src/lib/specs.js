/* Shared rules between the admin spec editor and the public product page so
   both classify every specification row identically. */

export const SPEC_QTY_RE = /quantit|qty/i;
export const SPEC_INFO_RE = /specification|details|usage|purpose|duration|artwork|moq|minimum|lifespan|resistance/i;
export const SPEC_MULTI_RE = /add-?on|extra|accessor/i;

/** Returns how a spec row renders on /products/[slug]:
 *  - 'hidden': hidden by admin, missing label/values, or a quantity row
 *  - 'info':   single-value row or fixed spec label shown in the Specifications card
 *  - 'multi':  2+ values on an add-on/extra label rendered as multi-select chips
 *  - 'choice': 2+ values rendered as single-select option chips */
export function classifySpec(spec, { ignoreHidden = false } = {}) {
  const label = (spec?.label ?? '').trim();
  const values = spec?.values ?? [];
  if (!label || !values.length || SPEC_QTY_RE.test(label) || (!ignoreHidden && spec?.hidden)) return 'hidden';
  if (values.length > 1 && !SPEC_INFO_RE.test(label)) {
    return SPEC_MULTI_RE.test(label) ? 'multi' : 'choice';
  }
  return 'info';
}
