import { countryFlagPath } from "@/lib/country-flag-assets";
import type { CSSProperties } from "react";

const flagStyle: CSSProperties = {
  objectFit: "contain",
  objectPosition: "center",
  flexShrink: 0,
  borderRadius: 1,
  verticalAlign: "middle",
  filter: "none",
  boxShadow: "none",
};

/** Decorative country flag: visible country name is rendered by the caller. */
export function CountryFlag({iso,className="dash-flag"}:{iso?:string|null;className?:string}){
 const src=countryFlagPath(iso);
 const classes="agency-country-flag "+className;
 if(!src)return <svg className={classes} style={flagStyle} aria-hidden="true" viewBox="0 0 26 18" width="26" height="18" fill="none" stroke="#647182" strokeWidth="1.1"><circle cx="13" cy="9" r="7"/><ellipse cx="13" cy="9" rx="3" ry="7"/><path d="M6 9h14"/></svg>;
 return <img className={classes} style={flagStyle} src={src} alt="" aria-hidden="true" width={26} height={18} decoding="async" draggable={false}/>;
}
