export const catalogueLabels = {
  fr: {
    search: "Pays, formule ou code", filters: "Filtres", results: "Formules", visible: "Disponible", blocked: "Actif mais non proposé",
    country: "Pays inactif", category: "Catégorie inactive", currency: "Tarif DZD à vérifier", hidden: "Masqué",
    check: "Afficher les programmes actifs indisponibles aux agences", all: "Toutes les formules", linked: "Pièces associées",
    link: "Voir les formules", access: "Accès agence", required: "Pièces obligatoires actives", details: "Consulter les notes",
    heading: "Catalogue des visas", notes: "Modifier la formule", recent: "Tarif et délai affichés pour les nouvelles demandes.",
    confirm: "Retirer cette pièce de la liste des nouvelles demandes ?",
  },
  en: {
    search: "Country, programme or code", filters: "Filters", results: "Programmes", visible: "Available", blocked: "Active but unavailable",
    country: "Inactive country", category: "Inactive category", currency: "Check DZD price", hidden: "Hidden",
    check: "Show active programmes unavailable to agencies", all: "All programmes", linked: "Linked documents",
    link: "View programmes", access: "Agency access", required: "Active required documents", details: "Read notes",
    heading: "Visa catalogue", notes: "Edit programme", recent: "Prices and processing times for new applications.",
    confirm: "Remove this document from the checklist for new requests?",
  },
  ar: {
    search: "البلد أو البرنامج أو الرمز", filters: "تصفية", results: "البرامج", visible: "متاح", blocked: "نشط وغير متاح",
    country: "البلد غير نشط", category: "الفئة غير نشطة", currency: "تحقق من السعر بالدينار", hidden: "مخفي",
    check: "عرض البرامج النشطة غير المتاحة للوكالات", all: "كل البرامج", linked: "الوثائق المرتبطة",
    link: "عرض البرامج", access: "الإتاحة للوكالات", required: "الوثائق الإلزامية النشطة", details: "قراءة الملاحظات",
    heading: "دليل التأشيرات", notes: "تعديل البرنامج", recent: "الأسعار ومدد المعالجة للطلبات الجديدة.",
    confirm: "هل تريد حذف هذه الوثيقة من قائمة الطلبات الجديدة؟",
  },
} as const;

// Display-only explanation of activeVisaOptions(). Never authorizes a booking.
export function catalogueAccess(
  programme: { active: boolean; currency: string },
  country: { active: boolean } | undefined,
  category: { active: boolean } | undefined,
): "hidden" | "country" | "category" | "currency" | "visible" {
  if (!programme.active) return "hidden";
  if (!country?.active) return "country";
  if (!category?.active) return "category";
  if (programme.currency !== "DZD") return "currency";
  return "visible";
}

export function catalogueText(input: string) {
  return input.normalize("NFD").replace(/\p{M}/gu,"").toLowerCase().trim();
}

// Return to the relevant results without accepting a redirect URL from the request.
export function catalogueQuery(values: Record<string, string | string[] | undefined>) {
  const params = new URLSearchParams();
  for (const key of ["q", "countryId", "categoryId", "documentId", "status", "per", "page", "lang"]) {
    const value = values[key];
    if (typeof value === "string" && value) params.set(key, value);
  }
  const suffix = params.toString();
  return suffix ? "?" + suffix : "";
}
