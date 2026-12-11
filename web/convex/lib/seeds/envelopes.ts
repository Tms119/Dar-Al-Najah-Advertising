/* Envelope types modeled on dlxprint.com/envelope-printing-dubai, ordered
   largest-to-smallest (A3 → Super A4 → A4 → A5 → C5 → DL → Greeting Card). */

export type EnvelopeSeed = {
  slug: string;
  name: string;
  group: string;
  desc: string;
  imageUrl: string;
  sizes: string[];
  window?: string;
  paper?: string[];
  features: string[];
};

const QUANTITIES = ["50 Pcs", "100 Pcs", "250 Pcs", "500 Pcs", "1000 Pcs", "2000 Pcs"];

export const ENVELOPE_PARENT_DESC =
  "Custom printed envelopes in A3, Super A4, A4, A5, C5, DL and greeting card sizes, plain or with address windows. Printed in full colour on 80 to 120gsm stock.";

export const ENVELOPE_TYPES: EnvelopeSeed[] = [
  {
    slug: "a3-envelopes",
    name: "A3 Envelopes",
    group: "A3 & Super A4",
    desc: "Large format white plain A3 envelopes without window for flat documents, presentations, architectural sheets and artwork.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/a3-envelope-printing-dubai.0nnie6v-.y~8u.webp",
    sizes: ['16" x 12" (A3)'],
    paper: ["100gsm", "120gsm"],
    features: ["Full colour offset or digital print", "Plain front without window", "Peel and seal flap"],
  },
  {
    slug: "super-a4-envelopes",
    name: "Super A4 Envelopes",
    group: "A3 & Super A4",
    desc: "Oversized white plain Super A4 envelopes built to hold thick reports, folders, brochures and multi page proposals comfortably.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/a4-envelope-printing-dubai.0nnie6v-.y~8u.webp",
    sizes: ['14" x 10" (Super A4)', '15" x 10" (Super A4)'],
    paper: ["100gsm", "120gsm"],
    features: ["Extra clearance for bulky A4 packs", "Plain front without window", "Peel and seal flap"],
  },
  {
    slug: "a4-envelopes",
    name: "A4 Envelopes",
    group: "A4 Envelopes",
    desc: "Standard white plain A4 envelopes without window for unfolded A4 letterheads, contracts, certificates and company profiles.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/a4-envelope-printing-dubai.0nnie6v-.y~8u.webp",
    sizes: ['13" x 9" (A4)', '12" x 10" (A4)'],
    paper: ["100gsm", "120gsm"],
    features: ["Fits unfolded A4 documents", "Crisp full colour branding", "Peel and seal flap"],
  },
  {
    slug: "a4-left-window-envelopes",
    name: "A4 Left Window Envelopes",
    group: "A4 Envelopes",
    desc: "White A4 business envelopes with a clear left side address window, ideal for invoices, statements and official correspondence.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/a4-left-side-window-envelope-printing-dubai.0b2rhi660q0ce.webp",
    sizes: ['13" x 9" (A4)'],
    window: "Left side window",
    paper: ["100gsm", "120gsm"],
    features: ["Clear left side address window", "Fits unfolded A4 documents", "Peel and seal flap"],
  },
  {
    slug: "a4-right-window-envelopes",
    name: "A4 Right Window Envelopes",
    group: "A4 Envelopes",
    desc: "White A4 business envelopes with a clear right side address window for Arabic or custom formatted documents and statements.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/a4-right-side-window-envelope-printing-dubai.0n1x.pc84_hei.webp",
    sizes: ['13" x 9" (A4)'],
    window: "Right side window",
    paper: ["100gsm", "120gsm"],
    features: ["Clear right side address window", "Fits unfolded A4 documents", "Peel and seal flap"],
  },
  {
    slug: "a4-top-window-envelopes",
    name: "A4 Top Window Envelopes",
    group: "A4 Envelopes",
    desc: "White A4 top opening envelopes with a top side window, designed for fast document insertion and clean brand presentation.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/a4-top-opening-envelope-printing-dubai.0nirek9ar7u.3.webp",
    sizes: ['13" x 9" (A4)'],
    window: "Top side window",
    paper: ["100gsm", "120gsm"],
    features: ["Top side opening and window", "Fits unfolded A4 documents", "Peel and seal flap"],
  },
  {
    slug: "a5-envelopes",
    name: "A5 Envelopes",
    group: "A5 & C5 Envelopes",
    desc: "White plain A5 envelopes without window for A5 flyers, folded A4 sheets, vouchers, invitations and booklets.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/a5-envelope-printing-dubai.0zz49wx8sj3e9.webp",
    sizes: ['10" x 7" (A5)'],
    paper: ["100gsm", "120gsm"],
    features: ["Fits A5 prints and folded A4 sheets", "Plain front without window", "Peel and seal flap"],
  },
  {
    slug: "c5-envelopes",
    name: "C5 Envelopes",
    group: "A5 & C5 Envelopes",
    desc: "White plain C5 envelopes without window, tailored for A5 cards or single folded A4 letters and corporate mailings.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/c5-envelope-printing-dubai.14fdile1spu.t.webp",
    sizes: ['6.5" x 9" (C5)'],
    paper: ["100gsm", "120gsm"],
    features: ["Classic C5 business format", "Plain front without window", "Peel and seal flap"],
  },
  {
    slug: "c5-top-opening-envelopes",
    name: "C5 Top Opening Envelopes",
    group: "A5 & C5 Envelopes",
    desc: "White C5 pocket style envelopes with top side opening for sleek corporate mailings, certificates and welcome packs.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/c5-top-opening-envelope-printing-dubai.09civgvhxqkv5.webp",
    sizes: ['6.5" x 9" (C5)'],
    window: "Top side opening (no window)",
    paper: ["100gsm", "120gsm"],
    features: ["Top side pocket opening", "Clean full colour branding", "Peel and seal flap"],
  },
  {
    slug: "c5-left-window-envelopes",
    name: "C5 Left Window Envelopes",
    group: "A5 & C5 Envelopes",
    desc: "White C5 business envelopes with a left side address window for folded A4 statements, notices and invoices.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/c5-left-window-envelope-printing-dubai.0i3nryxwx5ur9.webp",
    sizes: ['6.5" x 9" (C5)'],
    window: "Left side window",
    paper: ["100gsm", "120gsm"],
    features: ["Clear left side address window", "Fits single folded A4 letters", "Peel and seal flap"],
  },
  {
    slug: "dl-envelopes",
    name: "DL Envelopes",
    group: "DL Envelopes",
    desc: "Everyday white plain DL business envelopes without window for tri folded A4 letterheads, cheques, receipts and vouchers.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/dl-envelope-printing-dubai.0eaeasah37wz~.webp",
    sizes: ['9" x 4" (DL)'],
    paper: ["80gsm", "100gsm", "120gsm"],
    features: ["Fits tri folded A4 letterheads", "Plain front without window", "Peel and seal flap"],
  },
  {
    slug: "dl-left-window-envelopes",
    name: "DL Left Window Envelopes",
    group: "DL Envelopes",
    desc: "Standard DL office envelopes with a clear left side window for tri folded invoices, payslips and bank letters.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/dl-left-window-envelope-printing-dubai.0g3u0ya~a5w~~.webp",
    sizes: ['9" x 4" (DL)'],
    window: "Left side window",
    paper: ["80gsm", "100gsm", "120gsm"],
    features: ["Clear left side address window", "Fits tri folded A4 statements", "Peel and seal flap"],
  },
  {
    slug: "dl-right-window-envelopes",
    name: "DL Right Window Envelopes",
    group: "DL Envelopes",
    desc: "Standard DL office envelopes with a clear right side window for Arabic or dual language business mailings.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/dl-right-window-envelope-printing-dubai.0rnsis.1t1caz.webp",
    sizes: ['9" x 4" (DL)'],
    window: "Right side window",
    paper: ["80gsm", "100gsm", "120gsm"],
    features: ["Clear right side address window", "Fits tri folded A4 statements", "Peel and seal flap"],
  },
  {
    slug: "greeting-card-envelopes",
    name: "Greeting Card Envelopes",
    group: "Greeting Cards",
    desc: "White greeting card envelopes with a classic pointed flap for wedding invitations, greeting cards and event mailers.",
    imageUrl: "https://www.dlxprint.com/_next/static/media/greeting-envelope-printing-dubai.0rfv_x4ho~n1k.webp",
    sizes: ['7.8" x 5.8" (Greeting Card)'],
    window: "Pointed flap (no window)",
    paper: ["100gsm", "120gsm"],
    features: ["Classic pointed flap", "Ideal for invitations and greeting cards", "Full colour custom print"],
  },
];

export function envelopeSpecs(item: EnvelopeSeed) {
  return [
    { label: "Size", values: item.sizes },
    { label: "Quantity", values: QUANTITIES },
    { label: "Paper / thickness", values: item.paper ?? ["100gsm", "120gsm"] },
    { label: "Material", values: ["White paper"] },
    ...(item.window ? [{ label: "Style", values: [item.window] }] : []),
  ];
}
