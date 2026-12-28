import {createCipheriv, createDecipheriv, createHash, createHmac, randomBytes} from "node:crypto";
import {mailEnvironment} from "./mail-runtime.mjs";

function secret() {
  const key=Buffer.from(mailEnvironment().VISA_OS_GMAIL_QUEUE_KEY??"", "base64url");
  if(key.length!==32)throw Error("MAIL_KEY_UNAVAILABLE");
  return key;
}

export function addressTag(address:string) {
  return createHmac("sha256",secret()).update("address\0"+address.trim().normalize("NFKC").toLowerCase()).digest("hex");
}

export function eventKey(...parts:(string|number|null)[]) {
  const h=createHash("sha256").update(JSON.stringify(["visa-mail-v2",...parts])).digest("hex");
  return [h.slice(0,8),h.slice(8,12),"8"+h.slice(13,16),"a"+h.slice(17,20),h.slice(20,32)].join("-");
}

export function sealLink(token:string,eventId:string) {
  if(!/^[\w-]{43}$/.test(token))throw Error("MAIL_TOKEN_INVALID");
  const iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",secret(),iv);
  cipher.setAAD(Buffer.from("portal-link:v1:"+eventId));
  const body=Buffer.concat([cipher.update(token,"utf8"),cipher.final()]);
  return ["v1",iv.toString("base64url"),body.toString("base64url"),cipher.getAuthTag().toString("base64url")].join(".");
}

export function openLink(sealed:string,eventId:string) {
  const [version,nonce,cipher,tag]=sealed.split(".");
  if(version!=="v1"||!nonce||!cipher||!tag)throw Error("MAIL_LINK_INVALID");
  const decipher=createDecipheriv("aes-256-gcm",secret(),Buffer.from(nonce,"base64url"),{authTagLength:16});
  decipher.setAAD(Buffer.from("portal-link:v1:"+eventId));
  decipher.setAuthTag(Buffer.from(tag,"base64url"));
  const token=Buffer.concat([decipher.update(Buffer.from(cipher,"base64url")),decipher.final()]).toString();
  if(!/^[\w-]{43}$/.test(token))throw Error("MAIL_LINK_INVALID");
  return token;
}
