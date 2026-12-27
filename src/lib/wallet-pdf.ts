import { join } from "node:path";
import { access } from "node:fs/promises";
import { PDFDocument, StandardFonts, rgb, type PDFImage, type PDFPage } from "pdf-lib";
import { readBranding } from "@/lib/branding";
import { storageProvider } from "@/lib/storage";
import type { WalletStatement } from "@/lib/wallet-statement";

type Language = "fr" | "en";
export interface WalletReceipt {
  agency: WalletStatement["agency"];
  generatedAt: Date;
  reference: string;
  applicationReference: string | null;
  createdAt: Date;
  type: string;
  direction: "CREDIT" | "DEBIT";
  currency: string;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
}

const A4 = [595.28, 841.89] as const;
const L = 42, R = A4[0] - L;
const navy = rgb(11/255, 28/255, 48/255);
const slate = rgb(0.29, 0.36, 0.43);
const divider = rgb(0.81, 0.84, 0.87);
const accent = rgb(0.71, 0.15, 0.13);

// Helvetica's built-in WinAnsi set. Never substitute a partially legible legal name.
function safe(value: string) {
  return value.normalize("NFC").replace(/\s+/g, " ").replace(/[^\x20-\x7e\xa0-\xff€Œœ…’“”–—]/g, " ").replace(/ +/g," ").trim();
}

async function stationery(data: Pick<WalletStatement, "agency" | "generatedAt">, locale: Language, receipt: boolean) {
  const t = (fr: string, en: string) => locale === "fr" ? fr : en;
  const title = receipt ? t("Reçu d’opération", "Transaction receipt") : t("Relevé de portefeuille", "Wallet statement");
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setProducer("ESSAFARIA Visa OS");
  doc.setAuthor("ESSAFARIA TRAVEL");
  doc.setCreationDate(data.generatedAt);
  doc.setModificationDate(data.generatedAt);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const branding = await readBranding().catch(() => null);
  let logo: PDFImage | undefined;
  if (branding?.logoKey && !branding.logoMime?.includes("svg")) {
    try {
      const blob = await storageProvider().get(branding.logoKey);
      if (blob.mimeType.includes("png")) logo = await doc.embedPng(blob.data);
      else if (blob.mimeType.includes("jpeg")) logo = await doc.embedJpg(blob.data);
    } catch { /* Keep the wordmark when the optional logo is not available. */ }
  }
  const legal = data.agency.legalName.normalize("NFC").replace(/\s+/g," ").trim();
  const company = safe(legal) === legal ? legal : "";
  // Typeset the whole legal name as one local run so Arabic joins correctly.
  // No Pango markup is accepted from the agency. The result is reused on every page.
  let nameArt: PDFImage | undefined;
  if (!company && /[\u0600-\u06FF]/u.test(legal) && legal.length <= 300) {
    try {
      const fontfile = join(process.cwd(), "public/fonts/IBMPlexSansArabic-SemiBold.ttf");
      await access(fontfile);
      const sharp = (await import("sharp")).default;
      const escaped = legal.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
      const pixels = await sharp({ text: {
        text: '<span foreground="#0b1c30">' + escaped + '</span>',
        font: "IBM Plex Sans Arabic SemiBold 52", fontfile, rgba: true,
        width: 1090, align: "right", wrap: "word-char",
      }}).png().toBuffer();
      nameArt = await doc.embedPng(pixels);
    } catch { /* Unsupported native renderer: use the agency identifier and a profile pointer. */ }
  }
  const nf = new Intl.NumberFormat(locale === "fr" ? "fr-FR" : "en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (amount: number) => safe(nf.format(amount));
  const day = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");
  const time = (d: Date) => day(d) + "   " + d.toISOString().slice(11, 16) + " UTC";
  const labels = new Map([
    ["CREDIT", t("Crédit du portefeuille","Wallet credit")],
    ["DEBIT", t("Débit du portefeuille","Wallet debit")],
    ["APPLICATION_CHARGE", t("Frais de dossier","Application charge")],
    ["REFUND", t("Remboursement","Refund")],
    ["COMMERCIAL_DISCOUNT", t("Remise ou remboursement","Discount or refund")],
    ["Commercial discount/refund", t("Remise ou remboursement","Discount or refund")],
    ["COMMERCIAL_SURCHARGE", t("Supplément","Surcharge")],
    ["Commercial surcharge", t("Supplément","Surcharge")],
  ]);
  const kind = (type: string) => labels.get(type) ?? type.replaceAll("_", " ");
  let page: PDFPage;
  const text = (str: string, x: number, y: number, size = 10, heavy = false, color = navy, max = R - x, right = false, numeric = false) => {
    const font = heavy ? bold : regular;
    let value = safe(str) || "—";
    const width = () => font.widthOfTextAtSize(value, size);
    if (width() > max) {
      size = Math.min(size, Math.max(numeric ? 0 : 8, size * max / width() * 0.99));
      if (!numeric && width() > max) {
        value = value.slice(0, Math.ceil(max / 1.6));
        while (value.length > 1 && width() + font.widthOfTextAtSize("…", size) > max) value = value.slice(0, -1);
        value += "…";
      }
    }
    page.drawText(value, { x: right ? x - width() : x, y: A4[1] - y, font, size, color });
  };
  const end = (s: string, x: number, y: number, sz: number, max: number, heavy = false, numeric = false) =>
    text(s, x, y, sz, heavy, navy, max, true, numeric);
  const line = (y: number, strong = false, from = L, to = R) =>
    page.drawLine({start:{x: from, y: A4[1] - y},end:{x: to,y: A4[1] - y},color: strong ? navy : divider,thickness: strong ? 1 : 0.55});
  const cap = (label: string, x: number, y: number, width = R - x) => text(label.toUpperCase(), x, y, 8.1, true, slate, width);
  // For long agency names the identifier and label share the first line,
  // leaving the full printable width for the legal name. Never cut a legal
  // name with an ellipsis, even on continuation pages.
  function agencyLines(value: string) {
    if (!value || bold.widthOfTextAtSize(value, 9.5) <= 257) return null;
    for (const size of [11, 10, 9, 8]) {
      const lines: string[] = [];
      let rest = value;
      while (rest && lines.length < 3) {
        let take = Math.min(rest.length, 260);
        while (take > 1 && bold.widthOfTextAtSize(rest.slice(0, take), size) > R-L-4) take--;
        if (take < rest.length) {
          const split = rest.lastIndexOf(" ", take);
          if (split > take * .65) take = split;
        }
        lines.push(rest.slice(0, take).trim());
        rest = rest.slice(take).trim();
      }
      if (!rest) return { lines, size };
    }
    return { lines: [t("Voir le profil de l’agence", "See agency profile")], size: 10 };
  }
  const wrapped = agencyLines(company);
  const start = (subtitle: string, note?: string) => {
    page = doc.addPage([A4[0], A4[1]]);
    if (logo) {
      const scale = Math.min(52 / logo.width, 42 / logo.height);
      page.drawImage(logo, {x:L, y:A4[1] - 57 - logo.height*scale/2, width:logo.width*scale, height:logo.height*scale});
    }
    const bx = L + (logo ? Math.min(52, logo.width * 42 / logo.height) + 12 : 0);
    text(branding?.name || "ESSAFARIA VISA OS", bx, 54, 12, true, navy, 246);
    text(t("Portail des agences", "Agency portal"), bx, 69, 9, false, slate);
    end(t("Émis le ", "Issued on ") + time(data.generatedAt), R, 55, 9, 194);
    end("visa.essafariavoyages.com", R, 69, 9, 188);
    line(91, true);
    text(title, L, 137, 30, true);
    text(subtitle, L, 160, 11.6, false, slate);
    cap(t("Agence", "Agency"), L, wrapped ? 189 : 203);
    if (wrapped) {
      end(t("Identifiant de l’agence", "Agency identifier") + " · " + data.agency.id, R, 189, 9.5, R-L-80);
      wrapped.lines.forEach((value, i) => text(value, L, 208 + 13 * i, wrapped.size, true));
    } else if (nameArt) {
      const scale = Math.min(0.245, 258/nameArt.width, 29/nameArt.height);
      page.drawImage(nameArt, { x:L, y:A4[1]-222.5-nameArt.height*scale/2, width:nameArt.width*scale, height:nameArt.height*scale });
    } else {
      text(company || t("Voir le profil de l’agence", "See agency profile"), L, 223, 13.5, true, navy, 257);
    }
    if (!wrapped) {
      cap(t("Identifiant de l’agence", "Agency identifier"), 323, 203);
      text(data.agency.id, 323, 223, 10.2, false, navy, 230);
    }
    line(244);
    if (note) text(note, L, 750, 9, true, accent);
  };
  const finish = async () => {
    const pages = doc.getPages();
    for (const [idx, p] of pages.entries()) {
      page = p;
      line(773, true);
      text(t("Document de rapprochement. Ne tient pas lieu de facture.", "For reconciliation only. This document is not an invoice."), L, 796, 9, false, slate, 400);
      end(String(idx + 1).padStart(2, "0") + "   /   " + String(pages.length).padStart(2,"0"), R, 796, 10, 96, true);
    }
    return Buffer.from(await doc.save());
  };
  return { t, money, day, time, kind, text, end, line, cap, start, finish };
}

export async function buildWalletReceiptPdf(input: WalletReceipt, locale: Language = "fr"): Promise<Buffer> {
  const { t, money, time, kind, text, end, line, cap, start, finish } = await stationery(input, locale, true);
  const credit = input.direction === "CREDIT";
  const sum = (n: number) => money(n) + " " + input.currency;
  start(t("Référence  ", "Reference  ") + input.reference);
  cap(credit ? t("Montant crédité","Amount credited") : t("Montant débité","Amount debited"), L, 294);
  text(sum(input.amount), L, 350, 41, true, navy, R-L, false, true);
  text(kind(input.type), L, 380, 13, false, slate);
  line(422, true);
  const details = [
    [t("Opération enregistrée le","Recorded on"),time(input.createdAt)],
    [t("Référence de l’opération","Transaction reference"),input.reference],
    ...(input.applicationReference ? [[t("Dossier associé","Linked application"),input.applicationReference]] : []),
    [t("Solde avant l’opération","Previous balance"),sum(input.balanceBefore)],
    [t("Solde après l’opération","Resulting balance"),sum(input.balanceAfter)],
  ];
  details.forEach((row, i) => {
    const y = 455 + 49*i;
    text(row[0]!, L, y, 10.8, false, slate);
    end(row[1]!, R, y, 11.5, 319, i === details.length-1, true);
    line(y+16);
  });
  text(t("Retrouvez cette opération dans Portefeuille, puis Transactions.", "Find this entry under Wallet, then Transactions."), L, 721, 10, false, slate);
  return finish();
}

export async function buildWalletStatementPdf(statement: WalletStatement, locale: Language = "en"): Promise<Buffer> {
  const { t, money, day, kind, text, end, line, cap, start, finish } = await stationery(statement, locale, false);
  const period = day(statement.from) + "  –  " + day(statement.to) + "   ·   UTC";
  const partial = t("Extrait partiel. Les soldes et totaux portent sur les lignes affichées. Réduisez la période.", "Partial extract. Balances and totals cover the displayed records only. Shorten the date range.");
  for (const section of statement.sections) {
    const count = section.transactions.length;
    const chunks = Math.max(1, Math.ceil(count / 11));
    const ccy = section.currency;
    for (let part = 0; part < chunks; part++) {
      start(period + "   /   " + ccy, statement.truncated ? partial : ccy !== "DZD" ? t("Devise historique présentée séparément, sans conversion.", "Historical currency shown separately without conversion.") : undefined);
      if (!count) {
        text(t("Aucun mouvement sur cette période.", "No transactions in this period."), L, 308, 17, true);
        // The empty-period service returns the current balance, not a historical snapshot.
        cap(t("Solde à la génération du relevé","Balance when generated"), L, 369);
        text(money(section.closingBalance) + " " + ccy, L, 415, 27, true, navy, R-L, false, true);
        continue;
      }
      const columns = [L, 171, 300, 429];
      const summary = [
        [t("Ouverture","Opening"), section.openingBalance],
        [t("Crédits","Credits"), section.totalCredits],
        [t("Débits","Debits"), section.totalDebits],
        [t("Clôture","Closing"), section.closingBalance],
      ] as const;
      summary.forEach(([label, amount], index) => {
        cap(label, columns[index]!, 278, 119);
        text(money(amount), columns[index]!, 305, 16, index === 3, navy, 120, false, true);
      });
      line(328, true);
      cap("Date", L, 351);
      cap(t("Opération","Transaction"),110,351);
      end(t("CRÉDIT","CREDIT"), 386,351,8.3,72,true);
      end(t("DÉBIT","DEBIT"), 463,351,8.3,72,true);
      end(t("SOLDE","BALANCE"), R,351,8.3,86,true);
      line(362);
      const rows = section.transactions.slice(part*11, part*11 + 11);
      rows.forEach((tx, idx) => {
        const y = 378 + 33*idx;
        text(day(tx.createdAt), L, y, 9.2, false, navy, 63);
        text(tx.createdAt.toISOString().slice(11,16), L, y+11, 8.2, false, slate, 63);
        text(kind(tx.type),110,y,9.3,true,navy,195);
        const detail = [tx.applicationRef || (tx.transactionRef ? null : tx.description), tx.transactionRef].filter(Boolean).join("  /  ");
        text(detail || "—",110,y+11,8.2,false,slate,195);
        end(money(tx.amount), tx.direction === "CREDIT" ? 386 : 463, y+4, 9.5, 72, false, true);
        end(money(tx.balanceAfter), R, y+4, 9.5, 85, true, true);
        line(y+17);
      });
    }
  }
  return finish();
}
