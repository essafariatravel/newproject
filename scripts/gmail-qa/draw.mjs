// Original static ink drawings for the transactional series. Regenerate on demand
// with the sharp binary already shipped by Next. No renderer in the send path.
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';

const red = '#c92237', navy = '#0b2038', steel = '#5a758e', mist = '#d7e2eb';
const ink = (d, color = navy, w = 2.6, props='') =>
  `<path stroke="${color}" stroke-width="${w}" d="${d}" ${props}/>`;
const dot = (x,y,r=2.6,c=navy) => `<circle fill="${c}" cx="${x}" cy="${y}" r="${r}"/>`;
const circle = (x,y,r,c=navy,w=2.2,props='') =>
  `<circle stroke="${c}" stroke-width="${w}" cx="${x}" cy="${y}" r="${r}" ${props}/>`;
const box = (x,y,w,h,r=5,c=navy,weight=2.6,fill='white') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" stroke="${c}" stroke-width="${weight}" fill="${fill}"/>`;
const group = (t,parts) => `<g transform="${t}">${parts}</g>`;
const repeat = (count,draw) => Array.from({length:count},(_,i)=>draw(i)).join('');
// Swept wings and tail planes leave the fuselage visible even at phone size.
const plane = (x,y,s=.7,angle=0) => group(`translate(${x} ${y}) rotate(${angle}) scale(${s}) translate(4 -7) rotate(45)`,
  '<path fill="#c92237" d="M0-32 C2-32 3.6-28 3.6-23 L3.6-11 25 4 Q26 5 26 6 L26 9 3.4 1 2.6 17 10 23 10 26 0 23 -10 26 -10 23 -2.6 17 -3.4 1 -26 9 -26 6 Q-26 5 -25 4 L-3.6-11 -3.6-23 C-3.6-28 -2-32 0-32Z"/>');
const trail = d=>ink(d,steel,1.35,'stroke-dasharray="3 5"');
const check = (x,y,s=1,c=red) => group(`translate(${x} ${y}) scale(${s})`,ink('M0 12 10 22 32 0',c,4.2));
const speed = (x,y,n=4)=>repeat(n,i=>ink(`M${x-(i%2)*6} ${y+i*6}h${18+(i%2)*6}`,steel,1.1));
const ring = (x,y,r) => circle(x,y,r,steel,1.2,'stroke-dasharray="1 5"')+
  repeat(12,i=>group(`rotate(${i*30} ${x} ${y})`,ink(`M${x} ${y-r}v5`,navy,1.4)));
const clock = (x,y,r) => circle(x,y,r,navy,2.5,'fill="white"')+ring(x,y,r-6)+
  ink(`M${x} ${y-r*.56}V${y}l${r*.38} ${r*.22}`,red,2.8)+dot(x,y,2.6,red);
const wave = (y,slope=0)=>repeat(7,i=>ink(`M7 ${y+i*3} Q46 ${y-25+i*5} 88 ${y+slope+i*2} T171 ${y+slope-i*3}`,mist,1));
const globe=(x,y,r,c=navy)=>circle(x,y,r,c,1.7)+
  `<ellipse cx="${x}" cy="${y}" rx="${r*.44}" ry="${r}" stroke="${c}" stroke-width="1.4"/>`+
  ink(`M${x-r} ${y}h${r*2} M${x-r*.85} ${y-r*.5}q${r*.85} 5 ${r*1.7} 0 M${x-r*.85} ${y+r*.5}q${r*.85} -5 ${r*1.7} 0`,c,1.3);
const ruled = (x,y,n,w=32)=>repeat(n,i=>ink(`M${x} ${y+7*i}h${i===n-1?w*.56:w}`,steel,1.4));
const sun = (x,y,r)=>repeat(10,i=>group(`rotate(${i*36} ${x} ${y})`,ink(`M${x} ${y-r}v-${i%2?3:7}`,red,1.6)));
const ticket=ink('M26 50H151V72A9 9 0 0 0 151 90V111H26V90A9 9 0 0 0 26 72Z',navy,2.6,'fill="white"')+
  ink('M113 51V110',steel,1.4,'stroke-dasharray="3 4"')+repeat(7,i=>ink(`M${120+i*3.3} 63v35`,navy,i%3?1:2.3))+
  ruled(43,83,3,52)+ink('M43 65H75',navy,3);
const wallet=box(35,49,104,75,9)+ink('M136 64H44a7 7 0 0 1 0-14H101',navy,2.4)+
  ink('M140 84h-22a10 10 0 0 0 0 20h22Z',navy,2,'fill="white"')+dot(118,94,3,red)+
  ink('M43 74v42h86',steel,1.1,'stroke-dasharray="2 4"');
const bill=ink('M47 62 95 21 123 53 113 62Z',navy,2.4,'fill="white"')+ink('M59 62 94 32 111 52 100 62',steel,1.4)+ink('M78 62a10 10 0 1 1 19 0',navy,1.7);
const sheet=ink('M47 24H101L126 49V133H47Z M101 24V49H126',navy,2.6,'fill="white"')+ink('M61 43H84',navy,3)+ruled(61,61,3,50);
const drawings={
  ready:wave(97)+ink('M47 123V34H116V123 M47 123H126 M57 119V45H105V119 M68 121V51L105 44V119Z',navy,2.7,'fill="white"')+
    repeat(6,i=>ink(`M${72+i*4} 57l0 55`,mist,1))+dot(96,84)+circle(121,92,24,navy,2.5,'fill="white"')+check(109,84,.79)+plane(128,31,.59,15),
  secure:ring(88,80,63)+circle(88,80,54,mist,1.4)+ink('M65 69V55a23 23 0 0 1 46 0V69 M72 69V55a16 16 0 0 1 32 0V69',navy,2.4)+
    box(53,67,70,51,7)+repeat(4,i=>dot(66+i*14.5,93,3.4,i===3?red:navy))+ink('M65 105H110',steel,1.3),
  receipt:wave(85)+group('rotate(-8 87 79)',ink('M41 24H125V132L118 126 111 132 104 126 97 132 90 126 83 132 76 126 69 132 62 126 55 132 48 126 41 132Z',navy,2.4,'fill="white"')+
    ink('M54 43H88',navy,3)+ruled(54,57,3,53)+trail('M42 84h82')+repeat(16,i=>ink(`M${54+i*3.75} 95v17`,navy,i%4?1:2.4)))+
    circle(126,95,22,red,2.6,'fill="white"')+check(115,87,.74),
  note:trail('M11 105Q25 131 58 113 T156 62')+box(31,49,103,68,6)+ink('M32 53 78 86Q83 89 88 86L133 53 M34 113 69 81M130 113 97 81')+
    ink('M76 25H143Q150 25 150 32V58Q150 65 143 65H105L87 77V65H76Q69 65 69 58V32Q69 25 76 25Z',navy,2.4,'fill="white"')+repeat(3,i=>dot(93+i*16,45,3.3,red)),
  approved:group('rotate(-12 88 78)',circle(88,78,49)+ring(88,78,43)+circle(88,78,33,navy,1.5)+check(69,64,1.25)+
    speed(7,69)+speed(143,69))+plane(137,33,.5,18),
  refused:group('rotate(5 86 77)',sheet+ink('M61 91H111M61 99H90',navy,1.7)+ink('M61 117H81',red,3.6))+
    ink('M26 115h12v24h95',steel,1.4)+speed(135,70,3),
  replace:group('rotate(-9 74 90)',box(33,44,69,87,3,steel,1.9)+ruled(43,62,4,40))+
    box(72,24,69,88,3)+circle(106,51,11,navy,1.8)+ink('M87 75q19-21 38 0',navy,2)+ruled(87,88,2,39)+
    ink('M85 127h49l-9-9M134 127l-9 9M67 36H37l9-9M37 36l9 9',red,2.7),
  cancelled:group('rotate(-11 87 79)',ticket)+circle(119,103,24,red,2.5,'fill="white"')+ink('M110 94l18 18M128 94l-18 18',red,3.1),
  continues:group('rotate(6 88 80)',ticket)+trail('M44 33Q101 3 148 39')+plane(124,28,.62,68)+ink('M49 129h74l-9-8m9 8-9 8',red,2.5),
  credited:wallet+bill+circle(136,55,19,red,2.2,'fill="white"')+ink('M127 55h18M136 46v18',red,2.8),
  declined:wave(93)+group('rotate(-9 84 80)',box(31,46,108,70,6)+ink('M31 64H139',navy,8)+ruled(46,87,2,44))+
    ink('M146 103A31 31 0 0 1 96 130M96 130h15M96 130l2 14',red,3),
  review:sheet+circle(110,94,26,navy,3,'fill="white"')+ink('M129 113l19 19',navy,6)+ruled(95,87,3,29)+ink('M94 101h18',red,2.5),
  visa:wave(106)+group('rotate(-10 82 79)',box(46,23,78,110,7)+ink('M55 24V131M72 44H107',navy,2)+globe(90,78,21)+ruled(73,112,1,57))+
    circle(125,106,23,red,2.8,'fill="white"')+check(114,99,.73)+sun(143,31,10),
  missing:box(39,31,86,104,6)+box(63,23,38,16,4)+dot(82,30,3)+repeat(3,i=>box(52,54+23*i,11,11,1,navy,1.7)+ruled(72,59+23*i,1,55))+
    check(51,53,.44)+clock(126,108,27),
  refund:wallet+ink('M123 37Q82 1 41 38M41 38l2-15M41 38h16',red,3)+group('translate(4 2)',globe(69,91,16)),
  reminder:circle(82,81,56,steel,1.4,'stroke-dasharray="1.5 6"')+clock(82,81,43)+plane(124,35,.75,52)+trail('M30 65Q48 8 108 26'),
  first:repeat(9,i=>ink(`M11 ${124-i*4}C66 ${134-i*5} 103 ${93-i*3} 132 45`,i===4?navy:steel,i===4?2:1))+
    ink('M22 131H158',navy,1.8)+plane(128,47,1.12,-2)+sun(53,53,12)+dot(53,53,3,red)+dot(85,31,1.8,steel)+dot(126,99,2,steel)
};

// The thin curves belong to one family of flight paths. Three milestones
// get a panoramic illustration instead of stretching a small service symbol.
const pathlines=(f,n=6)=>repeat(n,i=>ink(f(i),i===0?steel:'#b5c7d6',i===0?1.9:1.05));
const horizon=(x,y)=>ink(`M${x} ${y}h138 m12 0h26 m8 0h10`,steel,1.3);
const gate=ink('M141 115V68L218 32V115M141 68H218M141 115H339M262 115V32L339 68V115M262 68H339',navy,2.8)+
  repeat(4,i=>ink(`M${152+i*16} 75v40M${280+i*16} 75v40`,steel,1.5))+
  ink('M153 61L207 36M273 36L327 61M207 40V115 M273 40V115',navy,1.9)+
  ink('M234 93L193 136M246 93L287 136',steel,1.6)+
  ink('M240 100V129',navy,2,'stroke-dasharray="5 7"');
const scenes={
  ready:horizon(31,115)+group('translate(480 0) scale(-1 1)',horizon(31,115))+
    pathlines(i=>`M19 ${82+i*3} Q68 ${52+i*2} 141 ${87+i*3}`,4)+
    pathlines(i=>`M339 ${87+i*3}Q412 ${52+i*2} 461 ${82+i*3}`,4)+gate+
    trail('M239 83C240 28 246 20 295 24')+plane(311,30,.82,23)+dot(30,115,2,red)+dot(450,115,2,red),
  visa:pathlines(i=>`M7 ${112-i*3}Q81 ${51-i*3} 176 ${82+i*3}T473 ${78-i*4}`,6)+
    trail('M26 106Q72 18 183 43M268 52Q339 112 393 49')+
    circle(31,97,4,red,2.2,'fill="white"')+plane(394,47,.78,5)+
    group('translate(143 -7) scale(1.05)',drawings.visa),
  first:ink('M25 113H455',mist,1.7)+horizon(73,113)+
    circle(280,83,28,red,1.7)+ink('M280 48V40M247 58l-7-6M271 50l-3-9M298 53l5-9M310 64l8-4',red,1.5)+
    ink('M199 113L251 76L278 91L322 67L414 113Z',steel,1.9,'fill="white"')+
    ink('M249 78l-14 19M322 69l-12 19-5-3-33 27M330 73l25 25-5-1 24 15',mist,1.6)+
    pathlines(i=>`M22 ${99+i*4}C147 ${141-i*3} 268 ${74+i*6} 371 39`,8)+
    ink('M46 125h86m11 0h113m12 0h32',steel,1)+plane(374,40,1.26,21)+
    trail('M415 52Q442 65 445 94')+dot(445,98,2.5,red)
};
const accents={
  thread:group('translate(-11 26) scale(.89)',drawings.note)+
    ink('M52 44V31Q52 25 59 25H138Q145 25 145 32V59Q145 66 138 66H129',steel,2.2)+
    ink('M70 40H106',red,3),
  partial:group('translate(-4 8)',wallet+bill)+
    circle(137,56,22,navy,2.3,'fill="white"')+ink('M137 41a15 15 0 0 1 0 30Z',red,1.6,'fill="'+red+'"')+
    ink('M137 41a15 15 0 0 0 0 30',steel,1.5,'stroke-dasharray="2 4"'),
  returned:group('rotate(-10 54 55) translate(9 -2) scale(.72)',ticket)+
    group('translate(42 38) scale(.82)',wallet)+ink('M139 77Q161 36 123 29M123 29l9-8M123 29l6 12',red,3.4),
  renew:box(25,48,106,68,5)+ink('M25 50L76 86Q79 88 82 86L131 50M27 114L65 79M129 114L95 79',navy,2.45)+
    circle(125,49,27,navy,2.5,'fill="white"')+ink('M139 49a14 14 0 1 1-9-13M138 49l-8-8m8 8 6-9',red,3)+speed(7,77,3)
};
const pictures={};
for(const [name,drawing] of Object.entries({...drawings,...scenes,...accents})){
  const [width,height,w,h]=name in scenes?[960,288,480,144]:[440,400,176,160];
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${w} ${h}" fill="none" stroke-linejoin="round" stroke-linecap="round">${drawing}</svg>`;
  const png=await sharp(Buffer.from(svg)).png({palette:true,colours:128,compressionLevel:9}).toBuffer();
  pictures[name]={mime:'image/png',data:png.toString('base64')};
}
await writeFile('src/lib/visa-os-gmail/messages/ink.mjs','// Generated by scripts/gmail-qa/draw.mjs. Static CID images only.\nexport const ink = '+JSON.stringify(pictures,null,2)+';\n');
