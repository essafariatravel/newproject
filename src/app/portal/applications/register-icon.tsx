const paths={
  star:"M12 3l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3-5.8 3 1.1-6.5-4.7-4.6 6.5-.9L12 3Z",
  ledger:"M4 4h16v16H4zM4 9h16m-12 5h3m4 0h1",
  download:"M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",

  approved:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM8 12l3 3 5-6",
  declined:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM9 9l6 6m0-6-6 6",
  required:"M6 3h8l5 5v13H5V3h1Zm6 5v5m0 3v.5",
  checking:"M3 8V4h4m10 0h4v4M3 16v4h4m10 0h4v-4M14 11a3 3 0 1 0-6 0 3 3 0 0 0 6 0Zm-1 2 3 3",
  waiting:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2",
  embassy:"M3 8l9-5 9 5H3Zm3 4v5m6-5v5m6-5v5M3 21h18",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6",
  sort:"M12 4v16m-6-6 6 6 6-6",both:"M8 10l4-4 4 4M8 14l4 4 4-4",
  filters:"M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4h4v4H8ZM14 10h4v4h-4ZM6 16h4v4H6Z",
  compact:"M3 5h18M3 10h18M3 15h18M3 20h18",normal:"M3 5h18M3 12h18M3 19h18",
  copy:"M9 8h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2ZM3 15V5a2 2 0 0 1 2-2h10",
  close:"M6 6l12 12M6 18 18 6",upload:"M12 16V3m-5 5 5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5",
  back:"M20 12H4m6-6-6 6 6 6",
  next:"M4 12h16m-6-6 6 6-6 6",check:"m4 12 5 5L20 6",more:"M5 12h.1M12 12h.1M19 12h.1",
  file:"M6 3h8l5 5v13H5V3h1Zm7 0v6h6M9 13h6m-6 4h4",
  history:"M3 12a9 9 0 1 0 2-6L3 9m0-5v5h5m4-2v6l3 2",open:"M6 18 18 6M7 6h11v11",
  message:"M4 4h16v13H9l-5 4V4Zm4 5h8m-8 4h5",
};
export function Mark({name}:{name:keyof typeof paths}){
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name==="more"?3.6:1.7} strokeLinecap="round" strokeLinejoin="round" data-mark={name}><path d={paths[name]}/></svg>;
}
