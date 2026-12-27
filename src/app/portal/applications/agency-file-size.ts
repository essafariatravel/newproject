/** Localize the existing binary thresholds consistently in the agency workspace. */
export function agencyFileSize(formatted:string,locale:"fr"|"en"|"ar") {
  const parts=/^(\d+(?:\.\d+)?) (B|KB|MB)$/.exec(formatted);
  if(!parts)return formatted;
  const units={fr:["o","Ko","Mo"],en:["B","KB","MB"],ar:["بايت","ك.ب","م.ب"]};
  const value=new Intl.NumberFormat(locale==="ar"?"ar-DZ":locale,{maximumFractionDigits:1}).format(Number(parts[1]));
  return value+" "+units[locale][parts[2]==="B"?0:parts[2]==="KB"?1:2];
}
