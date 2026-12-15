import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function loadEnvLocal() {
  const raw = fs.readFileSync(path.join(ROOT, "web/.env.local"), "utf8");
  const out = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
  }
  return out;
}

const env = loadEnvLocal();
const ACCOUNT_ID = process.env.CF_ACCOUNT_ID || env.CLOUDFLARE_ACCOUNT_ID;
const AI_TOKEN = process.env.CF_AI_TOKEN || "";
const API_URL = (process.env.CF_API_URL || env.CF_API_URL).replace(/\/$/, "");
const API_SECRET = process.env.CF_API_SECRET || env.CF_API_SECRET;
const MODEL = "@cf/black-forest-labs/flux-2-klein-4b";

if (!ACCOUNT_ID || !AI_TOKEN || !API_URL || !API_SECRET) {
  throw new Error("Missing required CF_AI_TOKEN / CF_ACCOUNT_ID / CF_API_URL / CF_API_SECRET");
}

const STYLE =
  "Professional photorealistic commercial product photography, clean composition, soft natural studio lighting, sharp focus, high detail, no people's faces. Absolutely no readable text, no letters, no numbers, no words, no watermarks anywhere.";

const CUSTOM_SCENES = {
  "wedding-card": "an elegant luxury wedding invitation suite in cream cotton card with a gold foil botanical border and a burgundy wax seal, dried pampas grass and silk ribbon beside it on warm linen",
  "offset-printing": "large stacks of freshly printed glossy brochures and booklets on an offset printing press delivery tray in a clean bright print shop, vibrant abstract colour blocks",
  "digital-printing": "a sleek modern digital production printer in a bright print shop with crisp stacked colour postcards featuring abstract geometric patterns in the output tray",
  "brochures": "three folded A4 brochures standing neatly on a white studio desk, printed with modern architecture photography and teal geometric panels, ceramic coffee cup beside them",
  "nfc-card": "a matte black smart NFC business card lightly tapped against a modern smartphone edge held in hand, subtle soft blue glow, clean out-of-focus office background",
  "bookmark": "three slim printed cardstock bookmarks with botanical leaf illustrations in sage, olive and cream topped with silk tassels, resting across an open hardcover book",
  "magazine": "a glossy editorial magazine lying open on an oak coffee table showing full-bleed architectural pool photography and clean layout blocks",
  "manual": "a neat wire-o spiral bound technical product manual lying open showing clean minimalist line diagrams on a tidy workshop bench",
  "diary": "an executive dark green leatherette hardcover diary with an embossed geometric gold emblem and satin ribbon bookmark, resting on warm walnut next to a brass pen",
  "hoodie-printing": "a heavyweight black oversized cotton hoodie neatly flat-laid on light concrete showing a bold minimal white screen-printed desert camel line-art emblem",
  "engraving-greeting-cards": "an intricate laser-cut walnut wood folded greeting card with delicate filigree cutouts standing upright on an oak tabletop with soft warm bokeh lights",
  "engraving-business-cards": "brushed anodized black and silver metal business cards with a precision laser-engraved geometric emblem, fanned cleanly across dark slate stone",
  "3d-cube-engraving": "a crystal-clear optical glass cube trophy with a glowing 3D laser-etched geometric falcon silhouette inside, sitting on a lit pedestal against a dark studio backdrop",
  "photo-album": "an open lay-flat linen hardcover photo album displaying vibrant coastal travel photography pages on a soft neutral linen surface",
  "safety-helmet": "a crisp white industrial construction hard hat with a clean small blue geometric emblem on the front, resting on rolled architectural blueprints",
  "safety-coverall": "a clean navy blue heavy-duty cotton workwear coverall with bright silver reflective safety strips neatly folded on a tidy workshop table",
  "cutlery-engraving": "a brushed stainless steel fork, knife and spoon arranged on a linen napkin with delicate laser-engraved floral flourishes along the handles",
  "knife-engraving": "a stainless chef knife with fine laser-etched geometric pattern detail along the steel blade resting on an oiled walnut cutting board",
  "wooden-engraving": "an acacia wooden serving board featuring crisp laser-engraved olive branch artwork on a bright kitchen marble countertop",
  "key-duplication": "a ring of freshly milled brass and steel house keys resting cleanly beside a precision key cutting vise in warm workshop studio light",
  "gift-wrapping": "a curated stack of luxury gift boxes wrapped in sage green matte paper with gold satin ribbons and neat wax seals, warm studio lighting",
  "puzzles-printing": "a glossy custom printed cardboard jigsaw puzzle partially assembled on a clean wooden tabletop showing vibrant coastal art illustration",
  "pen-printing": "five sleek matte metal promotional ballpoint pens in navy, white, emerald, burgundy and black lined diagonally on white marble with minimal emblem accents",
  "epoxy-stickers": "close-up macro studio shot of glossy raised 3D clear domed epoxy resin stickers in circular and shield shapes with vibrant cobalt and gold emblems on crisp white",
  "stencil-stickers": "precision-cut matte gold vinyl stencil decal film partially lifted onto clear transfer tape beside a felt squeegee on frosted cafe glass",
  "glow-in-the-dark-floor-signs": "a photoluminescent pale-green glowing directional arrow safety floor sticker applied neatly onto a dark grey concrete walkway in dim ambient light",
  "reflective-floor-stickers": "high-visibility yellow and black diagonal chevron reflective vinyl floor safety strips cleanly applied on a polished warehouse concrete aisle",
  "sign-board": "a sleek modern boutique storefront facade with a matte navy aluminium fascia sign board displaying a raised clean white geometric emblem in bright daylight",
  "3d-letter-signs": "raised brushed gold 3D acrylic and stainless geometric shapes mounted with warm LED halo backlighting on a crisp white marble office reception wall",
  "flex-banner-printing": "a large taut outdoor vinyl flex banner with vibrant coral and cobalt geometric wave graphics and brass grommet eyelets mounted outdoors in bright sun",
  "embroidery-shirts": "a crisp folded white cotton pique polo shirt showing close-up multi-thread navy and gold embroidered geometric crest on the chest",
  "embroidery-hoodie": "a heavyweight heather grey cotton hoodie on a wooden hanger showcasing thick raised satin-stitch orange and charcoal embroidery on the chest",
  "fashion-embroidery": "close-up macro textile shot of rich multi-colored botanical rose embroidery stitched directly onto indigo denim fabric, soft daylight",
  "bathrobe": "a plush white waffle-weave hotel bathrobe hanging neatly on a brass hook in a sunlit spa suite with a subtle gold embroidered emblem on the pocket",
  "screen-printing": "a wooden silkscreen printing frame and rubber squeegee laying bright coral ink across a folded white cotton tee on a crisp print studio platen",
  "tracksuit-jacket": "a tailored navy and red athletic zip tracksuit jacket with white sleeve piping neatly laid flat on a clean grey studio surface",
  "long-sleeve": "a breathable teal athletic long-sleeve performance jersey with subtle silver reflective seam strips folded neatly beside running shoes",
  "sports-shorts": "lightweight black and orange sublimated athletic shorts with mesh side panels folded crisply on a clean studio bench",
  "crop-top": "a minimal lilac stretch athletic crop top neatly folded on a clean neutral studio surface with soft diffused window light",
  "food-truck-branding": "a custom mint-green and cream street food truck wrapped in playful illustrated coffee and wave vinyl wrap graphics parked in sunny Dubai daylight",
  "fleet-lettering-and-decals": "a crisp white commercial cargo van parked cleanly in a bright modern courtyard featuring bold orange and navy abstract geometric stripe vinyl decals along the side panel",
  "reflective-vehicle-graphics": "rear angle of a white utility van at twilight showing bright prismatic reflective orange and yellow safety chevron vinyl graphics catching ambient light",
  "executive-business-cards": "a neat stack of ultra-thick 700gsm matte black executive business cards with copper painted edges and subtle gold foil geometric mark on dark walnut",
  "table-calendars": "a triangular tented wire-o desktop table calendar standing on a light oak office desk showing minimalist desert dune photography above clean grid squares",
  "wall-calendars": "a spiral wire-o vertical wall calendar hanging neatly on a clean matte off-white wall displaying serene coastal architecture photography above minimal grid blocks",
  "poster-calendars": "a large glossy single-sheet wall poster calendar laid flat on an architect desk featuring bold cobalt and terracotta geometric headers above clean grid blocks",
  "silicone-fridge-magnets": "colorful thick 3D molded soft PVC silicone magnets shaped like a coffee cup, palm frond and geometric emblem arranged on a brushed steel fridge door",
  "scribble-books-paper-cover": "three slim kraft brown and cream soft-cover stitched scribble notebooks with rounded corners stacked neatly on a white studio desk",
  "silicone-labels": "macro studio photograph of raised 3D molded matte black and white rubberized silicone garment patches stitched onto technical athletic jersey fabric",
  "damask-woven-labels": "macro studio shot of high-density woven damask fabric clothing labels with crisp burgundy and cream thread weave and clean geometric emblem, piled neatly",
  "satin-woven-labels": "soft lustrous pearl-white and black woven satin garment neck labels rolled gently on a light linen surface, subtle sheen catching soft studio light",
  "polyester-woven-labels": "crisp durable woven polyester clothing tags in navy and burnt orange threads stacked neatly on raw denim fabric, tight macro thread texture",
  "cotton-woven-labels": "natural unbleached organic beige woven cotton garment labels with delicate charcoal stitched geometric icons resting on textured linen cloth",
  "center-fold-woven-labels": "neatly creased center-fold woven fabric clothing neck labels tucked cleanly inside a crisp white cotton shirt collar seam, macro studio shot",
  "end-fold-woven-labels": "flat woven garment labels with neatly folded left and right end tabs laid side-by-side over neutral wool tailoring fabric",
  "straight-cut-woven-labels": "precision laser-sealed flat straight-cut rectangular woven clothing patches arranged in a fan over dark charcoal canvas fabric",
  "soft-edge-woven-labels": "ultrasonic soft-sealed cream woven satin garment ribbon labels with smooth feather-soft edges curled gently on natural cotton",
  "woven-labels-for-garments": "assorted custom woven neck and hem clothing labels in navy, cream and terracotta draped neatly across folded apparel garments",
  "woven-labels-for-t-shirts": "folded stack of heather grey and white cotton crew-neck t-shirts with a crisp custom woven neck tag visible inside the top collar",
  "woven-labels-for-caps": "close-up inside view of an olive canvas baseball cap showing a crisp custom woven brand label stitched cleanly along the interior cotton sweatband",
  "woven-labels-for-bags": "heavy natural canvas tote bag corner featuring a contrast black and gold woven textile patch label stitched cleanly onto the seam",
  "woven-labels-for-uniforms": "folded crisp corporate khaki and navy hospitality uniform jackets with durable woven sizing and emblem tags sewn at the inside neckline",
  "woven-label-manufacturer": "industrial jacquard weaving threads in vibrant spools beside finished crisp woven fabric label strips on a clean inspection light table",
  "woven-label-factory": "rows of neatly cut and sorted woven garment label rolls stacked in tidy transparent trays on a bright textile production workbench",
  "clothing-label-supplier": "a curated sample board displaying satin, damask, cotton and folded woven clothing labels pinned cleanly on warm grey felt",
  "bulk-woven-labels": "clean bundles of hundreds of rolled and stacked custom woven clothing labels tied neatly with cotton twine ready for dispatch",
  "wholesale-woven-labels": "organized multi-color stacks of folded and straight-cut woven textile tags arranged in grid compartments in a bright garment trim studio",
  "private-label-woven-labels": "luxury minimalist off-white knitwear sweater folded cleanly with a matte charcoal gold-threaded private woven label stitched inside the neckline",
  "oem-woven-labels": "clean garment trim kit showing matching woven neck label, woven care tag ribbon and woven hem flag tab arranged symmetrically on white cotton",
};

async function generateImage(prompt) {
  const form = new FormData();
  form.append("prompt", prompt);
  form.append("width", "768");
  form.append("height", "768");

  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/ai/run/${MODEL}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${AI_TOKEN}` },
    body: form,
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`AI ${res.status}: ${txt.slice(0, 200)}`);
  }

  const ct = (res.headers.get("content-type") || "").toLowerCase();
  let rawBytes;
  if (ct.includes("application/json")) {
    const j = await res.json();
    if (!j?.result?.image) throw new Error("Empty JSON image from Cloudflare AI");
    rawBytes = Buffer.from(j.result.image, "base64");
  } else {
    rawBytes = Buffer.from(await res.arrayBuffer());
  }

  return sharp(rawBytes).resize(800, 800, { fit: "inside" }).webp({ quality: 84 }).toBuffer();
}

async function uploadMedia(slug, webpBuf) {
  const key = `ai/${slug}.webp`;
  const res = await fetch(`${API_URL}/internal/media/${key}`, {
    method: "PUT",
    headers: {
      "x-api-secret": API_SECRET,
      "Content-Type": "image/webp",
    },
    body: webpBuf,
  });
  if (!res.ok) throw new Error(`Upload failed ${res.status}: ${await res.text()}`);
  return key;
}

async function attachToDb(slug, key) {
  const res = await fetch(`${API_URL}/internal/seed-batch`, {
    method: "POST",
    headers: {
      "x-api-secret": API_SECRET,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      statements: [
        {
          sql: "UPDATE products SET image_keys = ? WHERE slug = ? AND (image_keys = '[]' OR image_keys IS NULL OR image_keys = '')",
          params: [JSON.stringify([key]), slug],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`DB patch failed ${res.status}: ${await res.text()}`);
}

async function main() {
  const cat = await fetch(`${API_URL}/public/catalog`).then((r) => r.json());
  const todo = [
    ...cat.types.filter((t) => !t.image).map((t) => ({ slug: t.id, name: t.name })),
    ...cat.products.filter((p) => !p.image).map((p) => ({ slug: p.id, name: p.name })),
  ];

  console.log(`Missing images found: ${todo.length}`);
  if (!todo.length) return;

  let ok = 0;
  let failed = 0;
  let quotaHit = false;
  let idx = 0;

  async function worker() {
    while (!quotaHit) {
      const i = idx++;
      if (i >= todo.length) return;
      const item = todo[i];
      const scene = CUSTOM_SCENES[item.slug] || `clean studio display of ${item.name.toLowerCase()} custom printed and finished for Dubai commercial branding`;
      const prompt = `${STYLE} Subject: ${scene}.`;
      try {
        const webp = await generateImage(prompt);
        const key = await uploadMedia(item.slug, webp);
        await attachToDb(item.slug, key);
        ok++;
        console.log(`[${ok}/${todo.length}] OK ${item.slug} -> ${key} (${webp.byteLength}B)`);
      } catch (err) {
        failed++;
        const msg = err instanceof Error ? err.message : String(err);
        console.error(`FAIL ${item.slug}: ${msg}`);
        if (/429|quota|limit|allowance|exceeded|insufficient/i.test(msg)) {
          quotaHit = true;
          return;
        }
      }
    }
  }

  await Promise.all([worker(), worker()]);
  console.log(`Done. generated=${ok}, failed=${failed}, quotaHit=${quotaHit}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
