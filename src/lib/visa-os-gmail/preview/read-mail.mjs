// Offline contract reader for the portal's own Gmail payloads, not an inbox MIME parser.
// Never include a message, address, access link or image in assertion failures.
import {Buffer} from 'node:buffer';
import {isStillImage} from '../messages/still-image.mjs';

function check(ok) {
  if (!ok) throw new Error('INVALID_PREVIEW_MIME');
}

function part(source) {
  const separator = source.indexOf('\r\n\r\n');
  check(separator > 0);
  const headers = source.slice(0, separator);
  const body = source.slice(separator + 4);
  check(body && !/^(?:Cc|Bcc|Attachment):/im.test(headers));
  function field(name, required = true) {
    const prefix = name.toLowerCase() + ':';
    const found = headers.split('\r\n').filter(line => line.toLowerCase().startsWith(prefix));
    check(found.length === 1 || (!required && !found.length));
    return found[0]?.slice(prefix.length).trim();
  }
  const type = field('Content-Type');
  const encoding = field('Content-Transfer-Encoding', false);
  const disposition = field('Content-Disposition', false);
  if (!type.startsWith('image/')) check(disposition === undefined);
  return {headers, body, type, encoding, disposition, field};
}

function children(parent, subtype) {
  const matched = /^multipart\/(alternative|related);\s*boundary="([^"\r\n]{1,70})"$/.exec(parent.type);
  check(matched && matched[1] === subtype && parent.encoding === undefined);
  const delimiter = '--' + matched[2];
  const segments = ('\r\n' + parent.body).split('\r\n' + delimiter);
  check(segments.shift() === '' && segments.pop() === '--');
  return segments.map(segment => {
    check(segment.startsWith('\r\n'));
    return part(segment.slice(2));
  });
}

function leaf(node) {
  check(node.encoding === 'base64');
  const lines = node.body.split('\r\n');
  check(lines.every(line => line.length >= 1 && line.length <= 76));
  const data = lines.join('');
  const bytes = Buffer.from(data, 'base64');
  check(bytes.toString('base64') === data);
  return bytes;
}

function content(node, mime) {
  check(node.type === mime + '; charset=UTF-8');
  const value = leaf(node).toString('utf8');
  check(!value.includes('\uFFFD'));
  return value;
}

function picture(node) {
  const id = /^<([a-zA-Z0-9._+@-]+)>$/.exec(node.field('Content-ID'))?.[1];
  check(id && node.disposition === 'inline');
  const mime = node.type;
  const bytes = leaf(node);
  check(isStillImage(mime, bytes));
  return {id, mime, data:bytes.toString('base64')};
}

function checkMarkup(text, html, images) {
  check(!/@(?:-\w+-)?keyframes\b|\banimation(?:-[\w-]+)?\s*:|<(?:video|svg|marquee)\b/i.test(html));
  // Restrict checks to the static, double-quoted markup emitted by this transport.
  check(!/<(?:script|iframe|form|base|object|embed|link)\b|\s(?:on\w+|srcset|background)\s*=|http-equiv\s*=\s*["']?refresh\b|@import\b|url\s*\(/i.test(html));
  const links = text.match(/https?:\/\/\S+/g) ?? [];
  const actions = [...html.matchAll(/<a\b[^>]*?\shref="([^"]+)"[^>]*>/gi)];
  check(links.length <= 1 && actions.length<=1);
  check((html.match(/\bhref\s*=/gi) ?? []).length === actions.length);
  const target=actions[0]?.[1]?.replaceAll('&amp;','&');
  if (target==='mailto:visa@essafariavoyages.com') {
    check(!links.length && text.includes('visa@essafariavoyages.com'));
  } else {
    check(links.length===actions.length && links[0]===target);
    if(target) {
      const uuid='[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}';
      const path='(?:login|forgot-password[?]invitation=renew|ouvrir/(?:(?:dossier|conversation|visa|verification)/'+uuid+'|pieces/'+uuid+'/'+uuid+
        '|recharge/TOP-[0-9]{4}-[0-9]{6}|credit/WLT-[0-9]{4}-[0-9]{6})|(?:activate|reset-access)/[\\w-]{43})';
      check(new RegExp('^https://(?:visa\\.essafariavoyages\\.com|preview\\.example\\.invalid)/'+path+'$').test(target));
    }
  }
  check(!/data:|https?:\/\//i.test(html.replace(/ href="[^"]+"/g,'')));
  const ids = new Set(images.map(image => image.id));
  const sources = [...html.matchAll(/<img\b[^>]*?\ssrc="cid:([^"]+)"[^>]*>/gi)].map(m => m[1]);
  check(ids.size === images.length && sources.length===images.length && new Set(sources).size === ids.size);
  check((html.match(/<img\b/gi) ?? []).length === sources.length);
  check((html.match(/\bsrc\s*=/gi) ?? []).length === sources.length);
  check(sources.every(id => ids.has(id)));
}

export function readMail(raw) {
  check(typeof raw === 'string' && /^[A-Za-z0-9_-]+$/.test(raw));
  const source = Buffer.from(raw, 'base64url').toString('utf8');
  check(source.length <= 284000 && Buffer.from(source).toString('base64url')===raw);
  check(!/(?<!\r)\n|\r(?!\n)/.test(source));
  const root = part(source.replace(/\r\n$/, ''));
  const {headers} = root;
  if (root.type.startsWith('text/plain;')) {
    return {headers, text:content(root, 'text/plain'), html:'', images:[]};
  }
  const alternatives = children(root, 'alternative');
  check(alternatives.length === 2);
  const text = content(alternatives[0], 'text/plain');
  const related = children(alternatives[1], 'related');
  check([3,4,6,7].includes(related.length));
  const html = content(related[0], 'text/html');
  const images = related.slice(1).map(picture);
  checkMarkup(text, html, images);
  return {headers, text, html, images};
}
