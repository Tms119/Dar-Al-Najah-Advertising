import { requireAdmin } from "./crypto";
import { HttpError, json, parseJson, round2, text } from "./utils";

const DEFAULT_SETTINGS = {
  companyName: "Dar Al Najah Advertising",
  address: "Shop No. 10, Nakheel Plaza, Deira, Dubai, United Arab Emirates",
  phone: "+971 50 676 2586",
  email: "",
  trn: "",
  bankDetails: "",
  terms: "Payment due within 7 days. Thank you for your business.",
  defaultDueDays: 7,
};

type DbInvoice = {
  id: string;
  number: string | null;
  year: number | null;
  status: "draft" | "issued" | "paid" | "void";
  issue_date: number;
  due_date: number | null;
  customer: string;
  customer_name: string;
  items: string;
  subtotal: number;
  discount: number;
  vat_rate: number;
  vat: number;
  total: number;
  notes: string;
  created_by: string | null;
  created_at: number;
};

type InvoiceCustomer = {
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  trn: string;
};

type InvoiceItem = {
  productId: string | null;
  description: string;
  details: string;
  quantity: number;
  unitPrice: number;
};

function computeTotals(items: InvoiceItem[], discount: number, vatRate: number) {
  const subtotal = round2(items.reduce((a, i) => a + i.quantity * i.unitPrice, 0));
  const taxable = Math.max(0, round2(subtotal - discount));
  const vat = round2((taxable * vatRate) / 100);
  return { subtotal, vat, total: round2(taxable + vat) };
}

async function assignNumber(db: D1Database, issueDate: number) {
  const year = new Date(issueDate).getUTCFullYear();
  const name = `invoice-${year}`;
  const row = await db
    .prepare(
      `INSERT INTO counters (name, value) VALUES (?, 1)
       ON CONFLICT(name) DO UPDATE SET value = counters.value + 1
       RETURNING value`,
    )
    .bind(name)
    .first<{ value: number }>();
  const val = row?.value ?? 1;
  return { number: `INV-${year}-${String(val).padStart(4, "0")}`, year };
}

export async function getInvoiceSettings(request: Request, env: Env) {
  await requireAdmin(request, env);
  const s = await env.DB.prepare("SELECT * FROM invoice_settings WHERE id = 1").first<{
    company_name: string;
    address: string;
    phone: string;
    email: string;
    trn: string;
    bank_details: string;
    terms: string;
    default_due_days: number;
  }>();
  if (!s) return json({ _id: null, ...DEFAULT_SETTINGS });
  return json({
    _id: 1,
    companyName: s.company_name,
    address: s.address,
    phone: s.phone,
    email: s.email,
    trn: s.trn,
    bankDetails: s.bank_details,
    terms: s.terms,
    defaultDueDays: s.default_due_days,
  });
}

export async function saveInvoiceSettings(request: Request, env: Env) {
  await requireAdmin(request, env);
  const a = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const due = Number(a.defaultDueDays);
  if (!Number.isInteger(due) || due < 0 || due > 365) {
    throw new HttpError(400, "Due days must be a whole number between 0 and 365");
  }
  const companyName = text(a.companyName, 120, "Company name") || DEFAULT_SETTINGS.companyName;
  const address = text(a.address, 400, "Address");
  const phone = text(a.phone, 60, "Phone");
  const email = text(a.email, 200, "Email");
  const trn = text(a.trn, 30, "TRN");
  const bankDetails = text(a.bankDetails, 600, "Bank details");
  const terms = text(a.terms, 600, "Terms");

  await env.DB.prepare(
    `INSERT INTO invoice_settings (id, company_name, address, phone, email, trn, bank_details, terms, default_due_days)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       company_name = excluded.company_name,
       address = excluded.address,
       phone = excluded.phone,
       email = excluded.email,
       trn = excluded.trn,
       bank_details = excluded.bank_details,
       terms = excluded.terms,
       default_due_days = excluded.default_due_days`,
  )
    .bind(companyName, address, phone, email, trn, bankDetails, terms, due)
    .run();
  return json({ ok: true });
}

export async function listInvoices(request: Request, env: Env) {
  await requireAdmin(request, env);
  const status = new URL(request.url).searchParams.get("status");
  const stmt = status
    ? env.DB.prepare("SELECT * FROM invoices WHERE status = ? ORDER BY created_at DESC LIMIT 500").bind(status)
    : env.DB.prepare("SELECT * FROM invoices ORDER BY created_at DESC LIMIT 500");
  const rows = await stmt.all<DbInvoice>();

  return json(
    rows.results.map((i) => {
      const cust = parseJson<InvoiceCustomer>(i.customer, {
        name: "",
        company: "",
        email: "",
        phone: "",
        address: "",
        trn: "",
      });
      const items = parseJson<InvoiceItem[]>(i.items, []);
      return {
        _id: i.id,
        number: i.number,
        status: i.status,
        issueDate: i.issue_date,
        dueDate: i.due_date,
        customerName: cust.company || cust.name,
        contactName: cust.name,
        phone: cust.phone,
        total: i.total,
        itemCount: items.length,
      };
    }),
  );
}

export async function getInvoice(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const i = await env.DB.prepare("SELECT * FROM invoices WHERE id = ? LIMIT 1").bind(id).first<DbInvoice>();
  if (!i) return json(null);
  return json({
    _id: i.id,
    _creationTime: i.created_at,
    number: i.number,
    year: i.year,
    status: i.status,
    issueDate: i.issue_date,
    dueDate: i.due_date,
    customer: parseJson<InvoiceCustomer>(i.customer, {
      name: "",
      company: "",
      email: "",
      phone: "",
      address: "",
      trn: "",
    }),
    items: parseJson<InvoiceItem[]>(i.items, []),
    subtotal: i.subtotal,
    discount: i.discount,
    vatRate: i.vat_rate,
    vat: i.vat,
    total: i.total,
    notes: i.notes,
  });
}

export async function saveInvoice(request: Request, env: Env) {
  const me = await requireAdmin(request, env);
  const a = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const status = String(a.status ?? "");
  if (!["draft", "issued", "paid"].includes(status)) {
    throw new HttpError(400, status === "void" ? "Use Void on a saved invoice instead" : "Invalid status");
  }

  const custIn = (a.customer ?? {}) as Record<string, unknown>;
  if (!String(custIn.name ?? "").trim() && !String(custIn.company ?? "").trim()) {
    throw new HttpError(400, "Add the customer's name or company");
  }

  const rawItems = Array.isArray(a.items) ? a.items : [];
  if (!rawItems.length) throw new HttpError(400, "Add at least one line item");
  if (rawItems.length > 100) throw new HttpError(400, "Up to 100 line items per invoice");

  const issueDate = Number(a.issueDate);
  const dueDate = a.dueDate === null || a.dueDate === undefined ? null : Number(a.dueDate);
  if (!Number.isFinite(issueDate)) throw new HttpError(400, "Invalid issue date");
  if (dueDate !== null && (!Number.isFinite(dueDate) || dueDate < issueDate - 86400000)) {
    throw new HttpError(400, "Due date can't be before the issue date");
  }

  const vatRate = Number(a.vatRate);
  if (vatRate !== 0 && vatRate !== 5) throw new HttpError(400, "VAT must be 0% or 5%");

  const items: InvoiceItem[] = rawItems.map((raw, n) => {
    const row = raw as Record<string, unknown>;
    const description = text(row.description, 200, `Line ${n + 1} description`);
    if (!description) throw new HttpError(400, `Line ${n + 1} needs a description`);
    const quantity = Number(row.quantity);
    const unitPrice = Number(row.unitPrice);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) {
      throw new HttpError(400, `Line ${n + 1}: quantity must be more than 0`);
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 10_000_000) {
      throw new HttpError(400, `Line ${n + 1}: price must be 0 or more`);
    }
    return {
      productId: typeof row.productId === "string" && row.productId ? row.productId : null,
      description,
      details: text(row.details, 300, `Line ${n + 1} details`),
      quantity: round2(quantity),
      unitPrice: round2(unitPrice),
    };
  });

  const discount = round2(Number(a.discount ?? 0));
  if (!Number.isFinite(discount) || discount < 0) throw new HttpError(400, "Discount must be 0 or more");
  const totals = computeTotals(items, discount, vatRate);
  if (discount > totals.subtotal) throw new HttpError(400, "Discount can't be more than the subtotal");

  const customer: InvoiceCustomer = {
    name: text(custIn.name, 120, "Customer name"),
    company: text(custIn.company, 160, "Company"),
    email: text(custIn.email, 200, "Email"),
    phone: text(custIn.phone, 60, "Phone"),
    address: text(custIn.address, 400, "Address"),
    trn: text(custIn.trn, 30, "Customer TRN"),
  };
  const notes = text(a.notes, 1000, "Notes");
  const id = typeof a.id === "string" && a.id ? a.id : null;

  if (id) {
    const before = await env.DB.prepare("SELECT status, number, year FROM invoices WHERE id = ?")
      .bind(id)
      .first<{ status: string; number: string | null; year: number | null }>();
    if (!before) throw new HttpError(404, "Invoice not found");
    if (before.status === "void") throw new HttpError(400, "A void invoice can't be edited");
    if (before.status !== "draft" && status === "draft") throw new HttpError(400, "An issued invoice can't go back to draft");

    const numbering = !before.number && status !== "draft" ? await assignNumber(env.DB, issueDate) : null;
    const nextNum = numbering?.number ?? before.number;
    const nextYear = numbering?.year ?? before.year;

    await env.DB.prepare(
      `UPDATE invoices SET
         number = ?, year = ?, status = ?, issue_date = ?, due_date = ?,
         customer = ?, customer_name = ?, items = ?, subtotal = ?, discount = ?, vat_rate = ?, vat = ?, total = ?, notes = ?
       WHERE id = ?`,
    )
      .bind(
        nextNum,
        nextYear,
        status,
        issueDate,
        dueDate,
        JSON.stringify(customer),
        customer.company || customer.name,
        JSON.stringify(items),
        totals.subtotal,
        discount,
        vatRate,
        totals.vat,
        totals.total,
        notes,
        id,
      )
      .run();
    return json({ id, number: nextNum });
  }

  const newId = crypto.randomUUID();
  const numbering = status === "draft" ? { number: null, year: null } : await assignNumber(env.DB, issueDate);
  await env.DB.prepare(
    `INSERT INTO invoices (
       id, number, year, status, issue_date, due_date, customer, customer_name, items,
       subtotal, discount, vat_rate, vat, total, notes, created_by, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      newId,
      numbering.number,
      numbering.year,
      status,
      issueDate,
      dueDate,
      JSON.stringify(customer),
      customer.company || customer.name,
      JSON.stringify(items),
      totals.subtotal,
      discount,
      vatRate,
      totals.vat,
      totals.total,
      notes,
      me.userId,
      Date.now(),
    )
    .run();
  return json({ id: newId, number: numbering.number });
}

export async function setInvoiceStatus(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const { status } = (await request.json().catch(() => ({}))) as { status?: string };
  if (!status || !["draft", "issued", "paid", "void"].includes(status)) throw new HttpError(400, "Invalid status");

  const inv = await env.DB.prepare("SELECT status, number, year, issue_date FROM invoices WHERE id = ?")
    .bind(id)
    .first<{ status: string; number: string | null; year: number | null; issue_date: number }>();
  if (!inv) throw new HttpError(404, "Invoice not found");
  if (inv.status === "void" && status !== "void") throw new HttpError(400, "A void invoice can't be reopened");
  if (status === "draft" && inv.status !== "draft") throw new HttpError(400, "An issued invoice can't go back to draft");
  if (inv.status === "draft" && status === "void") throw new HttpError(400, "A draft has no number yet: delete it instead");

  const numbering = inv.status === "draft" && !inv.number && status !== "draft" ? await assignNumber(env.DB, inv.issue_date) : null;
  await env.DB.prepare("UPDATE invoices SET status = ?, number = COALESCE(?, number), year = COALESCE(?, year) WHERE id = ?")
    .bind(status, numbering?.number ?? null, numbering?.year ?? null, id)
    .run();
  return json({ ok: true });
}

export async function deleteInvoice(request: Request, env: Env, id: string) {
  await requireAdmin(request, env);
  const inv = await env.DB.prepare("SELECT status FROM invoices WHERE id = ?").bind(id).first<{ status: string }>();
  if (!inv) return json({ ok: true });
  if (inv.status !== "draft") throw new HttpError(400, "Only drafts can be deleted. Mark it as void instead.");
  await env.DB.prepare("DELETE FROM invoices WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

export async function invoiceProductPicker(request: Request, env: Env) {
  await requireAdmin(request, env);
  const rows = await env.DB.prepare("SELECT id, name, is_active FROM products ORDER BY name ASC LIMIT 1000").all<{
    id: string;
    name: string;
    is_active: number;
  }>();
  return json(rows.results.map((p) => ({ _id: p.id, name: p.name, isActive: p.is_active === 1 })));
}
