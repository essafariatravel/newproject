// Copy approved for compact lists in Panorama. Keep any subsequently edited
// catalogue name intact, including requirements added after sign-off.
const displayNames = new Map([
  ["Photo d'identité", "Photo d’identité"],
  ["Extrait de casier judiciaire", "Casier judiciaire"],
  ["Attestation de travail OU registre de commerce", "Attestation de travail ou registre de commerce"],
  ["Relevé Bancaire", "Relevé bancaire"],
  ["Passeports groupés (Tout les voyageurs)", "Passeports groupés (tous les voyageurs)"],
  ["Photo d'identité OACI", "Photo d’identité OACI"],
]);
export const panoramaLabel=(title:string)=>displayNames.get(title)??title;
