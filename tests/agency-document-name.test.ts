import {describe,it,expect} from "vitest";
import {agencyDocumentName} from "../src/app/portal/agency-document-name";
import {agencyFileSize} from "../src/app/portal/applications/agency-file-size";

describe("Agency document labels",()=>{
  it("translates seeded and legacy names across programmes",()=>{
    expect(agencyDocumentName("INSURANCE","Travel Insurance","fr")).toBe("Assurance voyage");
    expect(agencyDocumentName("EMPLOYMENT_CERT","Employment Certificate","fr")).toBe("Attestation de travail");
    expect(agencyDocumentName("MARRIAGE_CERT","Marriage Certificate","fr")).toBe("Acte de mariage");
    expect(agencyDocumentName("OTHER","Travel Insurance","ar")).toBe("تأمين السفر");
    expect(agencyDocumentName("INVITATION_LETTER","Invitation Letter","ar")).toBe("خطاب الدعوة");
    expect(agencyDocumentName("ACCOMMODATION_PROOF","Proof of Accommodation","en")).toBe("Proof of accommodation");
  });
  it("preserves local instructions and translates repeated English defaults",()=>{
    expect(agencyDocumentName("INSURANCE","Travel Insurance","fr"," Assurance Schengen ")).toBe("Assurance Schengen");
    expect(agencyDocumentName("EMPLOYMENT_CERT","Employment Certificate","ar","Employment Certificate")).toBe("شهادة عمل");
    expect(agencyDocumentName("OTHER","Justificatif complémentaire","fr")).toBe("Justificatif complémentaire");
    expect(agencyDocumentName("PHOTO","Passport Photo","fr")).toBe("Photo d’identité");
  });
  it("uses the same file sizes in the register and inspector",()=>{
    expect(agencyFileSize("1.0 KB","fr")).toBe("1 Ko");
    expect(agencyFileSize("1.5 MB","fr")).toBe("1,5 Mo");
    expect(agencyFileSize("210 B","ar")).toBe("210 بايت");
    expect(agencyFileSize("1.5 MB","en")).toBe("1.5 MB");
  });
});
