"use client";
export function PrintAchievement({label}:{label:string}){return <button className="btn-primary" type="button" onClick={()=>window.print()}>{label}</button>}
