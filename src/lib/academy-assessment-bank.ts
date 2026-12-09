import {randomInt} from "node:crypto";
import type {Locale} from "@/app/portal/academy/curriculum";
import type {QuestionSet} from "@/app/portal/academy/content-model";
export const ASSESSMENT_VERSION=1;
export const PASS_SCORE=7;
export const builtinAssessmentBank:QuestionSet={
fr:[
{prompt:"Une agence a préparé un brouillon et le client demande sa référence de dépôt. Que lui répondre ?",choices:["Le brouillon vaut dépôt","Le dépôt est confirmé uniquement après soumission","Le dépôt commence au choix du pays"],correct:1},
{prompt:"Le passeport comporte une page tronquée sur le scan. Quelle est la priorité ?",choices:["Obtenir une copie complète et lisible","Modifier le document pour inventer la partie absente","Envoyer la pièce telle quelle"],correct:0},
{prompt:"Le dossier est en cours de traitement, sans décision officielle. Que peut-on annoncer ?",choices:["Le visa est garanti","La décision est négative","Le dossier est en cours, sans garantie de décision"],correct:2},
{prompt:"Le client a payé l’agence mais la recharge du portefeuille est en attente. Que faut-il vérifier ?",choices:["Le crédit est automatiquement disponible","Le solde effectivement crédité et les instructions de recharge","Créer un visa sans vérifier le solde"],correct:1},
{prompt:"Une agence ne souhaite plus recevoir de promotions. Que faire pour ses dossiers en cours ?",choices:["Respecter son choix marketing et maintenir les notifications opérationnelles","Supprimer les dossiers","Ignorer la préférence"],correct:0},
{prompt:"Un voyageur enregistré a renouvelé son passeport. Quelle action est appropriée ?",choices:["Réutiliser l’ancien document sans contrôle","Utiliser le profil d’un autre voyageur","Vérifier et mettre à jour les documents concernés"],correct:2},
{prompt:"Un groupe comporte deux voyageurs dont les noms se ressemblent. Quelle procédure suivre ?",choices:["Fusionner leurs identités","Contrôler séparément leurs identités et pièces","N’utiliser qu’un seul passeport"],correct:1},
{prompt:"Une demande de remplacement de document est reçue. Quelle est la bonne destination du fichier ?",choices:["La demande de correction liée au dossier concerné","Une nouvelle commande sans rapport","Un dossier choisi au hasard"],correct:0}],
en:[
{prompt:"An agency prepared a draft and the customer requests the submission reference. What should you explain?",choices:["The draft counts as submission","Submission is confirmed only after final submission","Submission starts when choosing a country"],correct:1},
{prompt:"A passport scan has a cropped page. What is the priority?",choices:["Obtain a complete, readable copy","Invent the missing part by editing the document","Send the file as it is"],correct:0},
{prompt:"An application is being processed without an official decision. What may you communicate?",choices:["The visa is guaranteed","The decision is negative","It is being processed without a guaranteed outcome"],correct:2},
{prompt:"The customer paid the agency but its wallet top-up is pending. What must be checked?",choices:["The credit is automatically available","The actual credited balance and top-up instructions","Create a visa without checking the balance"],correct:1},
{prompt:"An agency opts out of promotions. What about ongoing applications?",choices:["Respect the marketing choice and maintain operational notifications","Delete the applications","Ignore the preference"],correct:0},
{prompt:"A saved traveller renewed their passport. What is appropriate?",choices:["Reuse the old document without checking","Use another traveller's profile","Review and update the relevant documents"],correct:2},
{prompt:"Two travellers in a group have similar names. What is the correct approach?",choices:["Merge their identities","Check each identity and document separately","Use one passport"],correct:1},
{prompt:"A document replacement is requested. Where should the file go?",choices:["The correction request linked to the relevant application","An unrelated new order","A randomly selected application"],correct:0}],
ar:[
{prompt:"أعدت الوكالة مسودة وطلب العميل مرجع الإيداع. ماذا توضح له؟",choices:["المسودة تعني الإيداع","لا يؤكد الإيداع إلا بعد الإرسال النهائي","يبدأ الإيداع عند اختيار البلد"],correct:1},
{prompt:"توجد صفحة مقتطعة في نسخة جواز السفر. ما الأولوية؟",choices:["الحصول على نسخة كاملة وواضحة","اختلاق الجزء الناقص بتعديل الوثيقة","إرسال الملف كما هو"],correct:0},
{prompt:"الملف قيد المعالجة دون قرار رسمي. ماذا يمكن إبلاغ العميل؟",choices:["التأشيرة مضمونة","القرار سلبي","الملف قيد المعالجة دون ضمان النتيجة"],correct:2},
{prompt:"دفع العميل للوكالة لكن شحن المحفظة معلق. ما الذي يجب التحقق منه؟",choices:["الرصيد متاح تلقائيا","الرصيد المضاف فعليا وتعليمات الشحن","إنشاء طلب دون التحقق من الرصيد"],correct:1},
{prompt:"لا تريد وكالة تلقي العروض الترويجية. ماذا عن ملفاتها الجارية؟",choices:["احترام التفضيل التسويقي والإبقاء على الإشعارات التشغيلية","حذف الملفات","تجاهل التفضيل"],correct:0},
{prompt:"جدد مسافر محفوظ جواز سفره. ما الإجراء المناسب؟",choices:["إعادة استعمال الوثيقة القديمة دون تحقق","استعمال ملف مسافر آخر","مراجعة وتحديث الوثائق المعنية"],correct:2},
{prompt:"يوجد مسافران في مجموعة بأسماء متشابهة. ما الإجراء الصحيح؟",choices:["دمج الهويتين","التحقق من هوية ووثائق كل مسافر على حدة","استعمال جواز واحد"],correct:1},
{prompt:"ورد طلب استبدال وثيقة. أين ترسل الوثيقة؟",choices:["طلب التصحيح المرتبط بالملف المعني","طلب جديد غير مرتبط","ملف عشوائي"],correct:0}]
};
export type Challenge={question:number;order:number[]};
function shuffle<T>(items:readonly T[]):T[]{const a=[...items];for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j]!,a[i]!]}return a}
export function createChallenge(bank:QuestionSet=builtinAssessmentBank):Challenge[]{return shuffle(bank.fr.map((_,i)=>i)).slice(0,8).map(question=>({question,order:shuffle([0,1,2])}))}
export function validChallenge(x:unknown,bank:QuestionSet=builtinAssessmentBank):x is Challenge[]{return Array.isArray(x)&&x.length===8&&new Set(x.map(v=>v?.question)).size===8&&Array.from(x).every(v=>v&&Number.isInteger(v.question)&&v.question>=0&&v.question<bank.fr.length&&Array.isArray(v.order)&&v.order.length===3&&new Set(v.order).size===3&&Array.from(v.order).every((n:unknown)=>n===0||n===1||n===2))}
export function assessmentQuestions(locale:Locale,challenge:Challenge[],bank:QuestionSet=builtinAssessmentBank){if(!validChallenge(challenge,bank))throw new Error("Invalid challenge");return challenge.map(c=>({prompt:bank[locale][c.question]!.prompt,choices:c.order.map(i=>bank[locale][c.question]!.choices[i]!)}))}
export function assessmentScore(locale:Locale,challenge:unknown,answers:unknown,bank:QuestionSet=builtinAssessmentBank):number|null{if(!validChallenge(challenge,bank)||!Array.isArray(answers)||answers.length!==challenge.length||!Array.from(answers).every(x=>x===0||x===1||x===2))return null;return challenge.reduce((n,c,i)=>n+Number(c.order[answers[i]]===bank[locale][c.question]!.correct),0)}
