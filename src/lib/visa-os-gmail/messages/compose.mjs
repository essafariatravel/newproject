import {approved} from './approved.mjs';
import {audienceFor} from './catalog.mjs';
import {clean,destination,lang,OFFLINE,requireFact} from './common.mjs';
import {editorial} from './editorial.mjs';
import {design} from './layout.mjs';

export function composePortalMessage(input,origin=OFFLINE,now=Date.now()) {
  const {type,audience,facts}=input,locale=lang(input.locale);
  requireFact(audience && audience===audienceFor(type) && facts && typeof facts==='object' && !Array.isArray(facts));
  const link=destination(input,origin,now);
  const result=['REGISTRATION_RECEIVED','REGISTRATION_ACTIVATION','ACTIVATION','PASSWORD_RESET'].includes(type)?
    approved(input,locale,link):design(editorial(input,locale),locale,link);
  clean(result.subject);
  requireFact(result.subject.length<=240 && !/data:image|<script|<iframe|<form|\son\w+\s*=\s*"/i.test(result.html));
  return result;
}
