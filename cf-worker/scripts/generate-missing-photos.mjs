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
  "Professional photorealistic commercial product photography, clean composition, soft natural studio lighting, sharp focus, high detail, no people's faces. Absolutely no readable text, no letters, no numbers, no words, no brand logos, no watermarks anywhere.";

const CUSTOM_SCENES = {
  "business-cards": "a neat fan of thick matte navy business cards with a small gold foil geometric emblem on a dark walnut desk beside a brass pen and coffee cup",
  "flyers": "a neat fan of glossy A5 flyers printed edge to edge with bright sliced orange and lime citrus illustration on pale yellow background on a clean white counter",
  "poster": "a large framed poster featuring a bold mid-century geometric desert sunset illustration in terracotta, mustard and cobalt blue hanging on a white gallery wall",
  "greeting-card": "a folded cotton greeting card with a watercolor peony bouquet standing on light oak next to a kraft envelope and sprig of eucalyptus",
  "booklet": "a saddle-stitched A5 booklet lying open showing clean architectural photography pages beside a closed matching booklet on pale grey linen, studio overhead view",
  "raised-printing": "macro close-up of a matte black business card with raised glossy spot UV geometric line pattern catching soft studio light",
  "catalog": "a thick perfect-bound furniture catalog lying open beside a closed dark slate cover catalog on a light oak studio table",
  "presentation-folders": "a matte emerald green pocket presentation folder slightly opened on a frosted glass table holding crisp white documents and small gold foil emblem",
  "calendar": "a vertical spiral-bound wall calendar hanging on a clean matte off-white brick wall showing golden hour desert dunes above clean geometric squares",
  "letterhead": "a crisp corporate stationery suite on white marble: cream cotton letterhead sheet with burgundy top band, matching envelope, compliment slip and brass fountain pen",
  "envelope": "a neatly fanned stack of matte dusty-pink and kraft DL envelopes sealed cleanly with deep crimson wax seals on a cream linen tabletop",
  "invoice-book": "a neat carbonless NCR duplicate receipt pad lying open showing crisp ruled columns in white and pale yellow sheets beside a sleek metal pen on a clean counter",
  "pvc-id-card": "two white glossy PVC employee badge cards featuring clean cobalt wave pattern and minimal silhouette icon clipped to woven navy lanyards on a white desk",
  "banner": "a taut outdoor vinyl display banner printed with vibrant coral and cobalt sunburst abstract graphics suspended outdoors with clean metal grommets",
  "roll-up-stands": "two sleek brushed-aluminium retractable roll-up banner stands in a bright modern exhibition hall printed with clean turquoise and white geometric ocean wave art",
  "pop-up-stands": "a large curved tension-fabric exhibition pop-up backdrop wall printed with seamless purple to blue abstract gradient and clean geometric emblem under gallery spotlights",
  "x-stands": "a slim black tripod x-banner display stand standing in a bright sunlit shopping gallery printed with vibrant botanical lemon artwork",
  "sticker": "a colorful assortment of glossy die-cut vinyl stickers shaped as stylized cacti, palms, stars and geometric gems scattered cleanly on a sleek silver laptop lid",
  "postcard": "four matte heavy cardstock postcards illustrated with vintage Arabian dhow boats and wind towers arranged cleanly on woven rattan next to a glass cup of tea",
  "gift-voucher": "an elegant charcoal matte luxury gift card with gold foil border tucked inside a black satin-lined presentation sleeve on neutral stone",
  "coupon": "three crisp rectangular perforated paper voucher slips in mint, warm peach and lemon yellow with minimalist coffee cup icon on pastel stone background",
  "magnet": "several bright colorful rounded fridge magnets featuring fruit, coffee cup and geometric house icons arranged neatly on a white refrigerator door",
  "box": "a rigid luxury matte black magnetic-closure packaging box opened slightly showing crisp black tissue paper and subtle gold geometric emblem on the lid",
  "paper-bag": "two upright crisp matte white and kraft paper shopping bags with twisted cord handles and minimalist green botanical emblem standing on a bright boutique counter",
  "product-label": "three amber glass honey and oil jars wrapped with crisp matte cream custom labels featuring minimalist gold bee and leaf illustrations on warm wood",
  "hang-tag": "thick kraft and matte white apparel hang tags with clean black geometric emblem tied with natural cotton string onto folded indigo denim",
  "journal": "a linen-bound hardcover notebook in terracotta with debossed geometric sun motif and elastic band on a clean desk beside a ceramic coffee cup",
  "cap-printing": "three structured cotton twill baseball caps in khaki, navy and off-white featuring colorful printed geometric crest patches on the front panels, studio shelf",
  "engraving-notebook": "a cognac leather-bound journal with precision laser-engraved mountain ridge line-art on the cover next to a walnut wooden pen on oak",
  "pillow-cover": "two soft square linen throw cushions printed with abstract terracotta and teal terrazzo patterns resting on a light grey studio sofa",
  "safety-jacket": "a clean hi-vis neon yellow work vest with silver reflective chest stripes hanging neatly on a wooden coat stand in a bright studio",
  "uv-printing-bottle": "a matte black insulated stainless steel water bottle with vibrant full-wrap UV-printed tropical monstera leaf graphics resting on pale stone",
  "print-on-ceramics": "glossy white ceramic dinner plates and mugs printed with crisp cobalt Moroccan geometric tile patterns arranged on a natural oak counter",
  "engraving-plates": "a polished black acrylic diamond-cut award plaque on a clear glass base featuring fine white laser-etched laurel wreath border in dramatic studio light",
  "pen-engraving": "two luxury brushed navy and chrome metal rollerball pens in an open velvet presentation box with fine silver laser-etched geometric barrel detail",
  "name-plate": "a brushed satin brass architectural door nameplate with clean etched border lines mounted on a warm walnut wood office door",
  "key-chain": "assorted precision-cut leather, brushed metal and clear acrylic keychains engraved with crisp geometric emblems arranged neatly on light slate stone",
  "custom-flag": "two crisp teardrop feather flags in vibrant cobalt and coral abstract wave fabric flying outdoors cleanly against a clear bright sky",
  "custom-ribbon": "spools of satin ribbon in burgundy, champagne gold and navy featuring repeated tiny metallic geometric emblem print curled gracefully on white linen",
  "lanyard": "colorful woven satin and polyester neck lanyards with matte metal lobster clasps arranged in a neat fan on white studio stone",
  "usb": "a minimalist maple wood and brushed metal USB flash drive engraved with a tiny leaf mark resting cleanly beside an aluminum laptop corner",
  "corporate-kit": "an open matte black corporate onboarding gift box containing a coordinated navy hardcover notebook, steel bottle, ceramic mug and matte metal pen",
  "name-badge": "two brushed gold and frosted acrylic magnetic lapel name badges with dark enamel top stripes pinned cleanly on a tailored charcoal blazer lapel",
  "mug-printing": "two crisp glossy white ceramic coffee mugs with right-side handles printed with colorful hot-air balloon and abstract geometric illustrations on light wood",
  "notebook-printing": "three A5 custom spiral and hardbound notebooks stacked cleanly featuring vibrant terrazzo, cobalt wave and sage leaf printed covers",
  "led-sign-board": "an illuminated circular acrylic LED light-box shop sign glowing softly with warm backlit white geometric emblem mounted outside a minimalist dark facade at dusk",
  "custom-patch": "assorted vibrant merrowed-edge embroidered fabric patches shaped like mountains, waves and geometric shields arranged neatly on dark indigo denim",
  "abaya-embroidery": "a draped black crepe abaya on a boutique mannequin showing delicate metallic gold botanical thread embroidery along the cuffs and front trim",
  "embroidery-cap": "a structured navy twill baseball cap with raised 3D white embroidered geometric wave crest resting cleanly on a pale wood block",
  "embroidery-towel": "a neatly rolled stack of plush white Turkish cotton bath towels displaying crisp navy embroidered geometric border detailing on warm stone",
  "custom-apron": "a heavy charcoal cotton canvas barista apron with tan leather cross-straps and subtle embroidered coffee emblem hanging cleanly in natural light",
  "table-cloths": "a fitted royal blue exhibition table cover draped neatly over a rectangular display table with centered crisp white geometric medallion graphic",
  "table-runner": "a woven natural linen banquet table runner printed with teal and gold geometric mosaic borders across a minimalist oak table",
  "sports-jersey": "a breathable sublimated football team jersey in vibrant cobalt and yellow geometric diagonal pattern arranged neatly flat on light studio stone",
  "half-sleeve": "two crisp athletic half-sleeve team polo shirts in forest green and white arranged folded side by side on a clean studio bench",
  "t-shirt-printing": "a neat folded stack of heavy cotton crew-neck t-shirts in cream, charcoal and mustard topped by one featuring vibrant retro sunset graphic",
  "wedding-card": "an elegant luxury wedding invitation suite in cream cotton card with gold foil botanical border and burgundy wax seal beside silk ribbon",
  "offset-printing": "large stacks of freshly printed glossy brochures and booklets on an offset press delivery tray in a clean bright print shop",
  "digital-printing": "modern digital production printer in a bright print shop with crisp stacked colour postcards featuring abstract geometric covers",
  "brochures": "three folded A4 brochures standing neatly on a white studio desk printed with architecture photos and teal blocks",
  "nfc-card": "matte black smart NFC business card tapped against a smartphone edge with subtle blue glow",
  "bookmark": "three slim cardstock bookmarks with botanical illustrations and silk tassels resting on an open book",
  "magazine": "glossy editorial magazine lying open on oak coffee table showing vibrant architecture photography",
  "manual": "wire-o spiral bound product manual lying open showing minimalist technical diagrams on tidy workbench",
  "diary": "executive dark green leatherette hardcover diary with embossed gold emblem and satin bookmark on walnut",
  "hoodie-printing": "heavyweight black cotton hoodie laid flat with bold white screen-printed camel line-art emblem",
  "engraving-greeting-cards": "laser-cut walnut folded greeting card with delicate filigree cutouts upright on oak",
  "engraving-business-cards": "brushed black and silver metal business cards laser-engraved with geometric emblems on dark slate",
  "3d-cube-engraving": "crystal optical glass cube trophy with 3D laser-etched geometric falcon inside on lit dark stand",
  "photo-album": "open lay-flat linen hardcover photo album showing coastal travel photos",
  "safety-helmet": "clean white industrial hard hat with tiny blue geometric emblem resting on architectural blueprints",
  "safety-coverall": "navy cotton work coverall with bright silver reflective strips folded neatly on workbench",
  "cutlery-engraving": "stainless steel fork, knife and spoon on linen napkin with delicate engraved floral handles",
  "knife-engraving": "stainless chef knife with fine laser-etched geometric pattern on blade on walnut board",
  "wooden-engraving": "acacia wooden serving board with crisp laser-engraved olive branch artwork on marble",
  "key-duplication": "freshly milled brass and steel keys on a ring beside a precision key cutting vise",
  "gift-wrapping": "curated gift boxes wrapped in sage green paper with gold satin ribbons and neat wax seals",
  "puzzles-printing": "glossy custom printed jigsaw puzzle partially assembled on wood showing coastal illustration",
  "pen-printing": "five sleek metal click pens in navy, white, emerald, burgundy and black diagonally on white marble",
  "epoxy-stickers": "macro studio shot of glossy raised 3D clear domed epoxy resin stickers on crisp white",
  "stencil-stickers": "matte gold vinyl stencil decal film partially lifted on transfer tape beside felt squeegee",
  "glow-in-the-dark-floor-signs": "photoluminescent pale-green glowing arrow safety floor sticker on dark concrete walkway",
  "reflective-floor-stickers": "yellow and black diagonal chevron reflective vinyl floor safety strips on warehouse floor",
  "sign-board": "modern boutique storefront fascia with matte navy aluminium sign board and raised white geometric emblem",
  "3d-letter-signs": "raised brushed gold 3D geometric shapes with warm LED halo backlighting on white marble lobby wall",
  "flex-banner-printing": "taut outdoor vinyl flex banner with coral and cobalt geometric wave graphics and brass eyelets",
  "embroidery-shirts": "crisp folded white cotton polo shirt with navy and gold embroidered geometric crest on chest",
  "embroidery-hoodie": "heather grey cotton hoodie on hanger showcasing raised satin-stitch orange embroidery on chest",
  "fashion-embroidery": "macro shot of colorful botanical rose embroidery stitched on indigo denim fabric",
  "bathrobe": "plush white waffle-weave bathrobe on brass hook in sunlit spa with subtle gold embroidered pocket mark",
  "screen-printing": "silkscreen printing frame and squeegee laying bright coral ink onto a white cotton tee",
  "tracksuit-jacket": "tailored navy and red athletic zip tracksuit jacket with white sleeve piping flat on light studio stone",
  "long-sleeve": "breathable teal athletic long-sleeve performance jersey folded neatly beside running shoes",
  "sports-shorts": "lightweight black and orange sublimated athletic shorts folded crisply on studio bench",
  "crop-top": "minimal lilac athletic crop top neatly folded on clean neutral studio surface",
  "food-truck-branding": "mint-green and cream street food truck wrapped in bold illustrated coffee and wave vinyl graphics in bright daylight",
  "fleet-lettering-and-decals": "crisp white commercial cargo van parked cleanly in a bright modern courtyard featuring bold orange and navy abstract geometric stripe vinyl decals along the side panel",
  "reflective-vehicle-graphics": "rear angle of white utility van at twilight showing glowing prismatic orange and yellow safety chevron vinyl graphics",
};

async function generateImage(prompt, fallbackPrompt) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const form = new FormData();
    form.append("prompt", attempt === 0 ? prompt : fallbackPrompt);
    form.append("width", "768");
    form.append("height", "768");

    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/ai/run/${MODEL}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${AI_TOKEN}` },
      body: form,
    });

    if (res.ok) {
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

    const txt = await res.text().catch(() => "");
    if (res.status === 400 && /3030|flagged/i.test(txt) && attempt === 0) continue;
    throw new Error(`AI ${res.status}: ${txt.slice(0, 200)}`);
  }
}

async function uploadMedia(slug, webpBuf) {
  const key = `ai/${slug}.webp`;
  const res = await fetch(`${API_URL}/internal/media/${key}`, {
    method: "PUT",
    headers: { "x-api-secret": API_SECRET, "Content-Type": "image/webp" },
    body: webpBuf,
  });
  if (!res.ok) throw new Error(`Upload failed ${res.status}: ${await res.text()}`);
  return key;
}

async function attachToDb(slug, key, replaceSeed) {
  const stmt = replaceSeed
    ? { sql: "UPDATE products SET image_keys = ? WHERE slug = ?", params: [JSON.stringify([key]), slug] }
    : { sql: "UPDATE products SET image_keys = ? WHERE slug = ? AND (image_keys = '[]' OR image_keys IS NULL OR image_keys = '')", params: [JSON.stringify([key]), slug] };
  const res = await fetch(`${API_URL}/internal/seed-batch`, {
    method: "POST",
    headers: { "x-api-secret": API_SECRET, "Content-Type": "application/json" },
    body: JSON.stringify({ statements: [stmt] }),
  });
  if (!res.ok) throw new Error(`DB patch failed ${res.status}: ${await res.text()}`);
}

async function main() {
  const replaceSeed = process.argv.includes("--replace-seed");
  const parentsOnly = process.argv.includes("--parents-only");
  const cat = await fetch(`${API_URL}/public/catalog`).then((r) => r.json());

  const wants = (x) => !x.image || (replaceSeed && String(x.image).includes("/media/seed/"));
  const todo = [
    ...cat.products.filter(wants).map((p) => ({ slug: p.id, name: p.name, category: p.categoryName, range: null })),
    ...(parentsOnly ? [] : cat.types.filter(wants).map((t) => ({ slug: t.id, name: t.name, category: t.group, range: t.range }))),
  ];

  console.log(`Target items (${replaceSeed ? "missing + seed/*" : "missing only"}${parentsOnly ? ", parents only" : ""}): ${todo.length}`);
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
      const rangeCtx = item.range ? ` (${item.range.replace(/-/g, " ")})` : "";
      const scene =
        CUSTOM_SCENES[item.slug] ||
        `minimal clean studio tabletop photograph of ${item.name.toLowerCase()}${rangeCtx} custom printed for commercial branding, soft pastel studio surface, subtle geometric abstract artwork`;
      const prompt = `${STYLE} Subject: ${scene}.`;
      const fallbackPrompt = `${STYLE} Subject: clean studio photograph of ${item.name.toLowerCase()} arranged neatly on a light stone tabletop with minimalist abstract color accents.`;
      try {
        const webp = await generateImage(prompt, fallbackPrompt);
        const key = await uploadMedia(item.slug, webp);
        await attachToDb(item.slug, key, replaceSeed);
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

  await Promise.all([worker(), worker(), worker()]);
  console.log(`Done. generated=${ok}, failed=${failed}, remaining=${todo.length - ok}, quotaHit=${quotaHit}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
