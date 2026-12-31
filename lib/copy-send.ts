import type { L10n, Lang } from '@honkio/app-kit';
import { fill } from './copy';

/** What the pages say that send invitations and ask again. */
const en = {
  section: 'Invitations',
  sectionHelp: 'The next page shows the text, who gets it, when, and what it costs, before anything goes out.',
  toInvitation: 'Send the invitations',
  toAgain: 'Ask again',
  toEvent: 'Back to the event',

  invitationTitle: 'Send the invitations',
  againTitle: 'Ask again',
  againLead: 'For guests who got their invitation and have not answered. It goes once for each event.',
  over: 'This event has started, so nobody can be asked any more.',
  off: 'This event is cancelled, so nobody can be asked any more.',

  what: 'What will happen',
  who: 'Who gets it',
  invitationWho_one: '{n} guest gets an invitation, in their own language.',
  invitationWho_other: '{n} guests get an invitation, each in their own language.',
  againWho_one: '{n} guest is asked again, in their own language.',
  againWho_other: '{n} guests are asked again, each in their own language.',
  nobody_invitation: 'There is nobody to invite now.',
  nobody_again: 'There is nobody to ask again now.',

  when: 'When',
  today_one: '{n} text goes out now.',
  today_other: '{n} texts go out now, in about {time}.',
  nowhere: 'None today: the earlier invitations have used today’s share.',
  minutes_one: '{n} minute',
  minutes_other: '{n} minutes',
  hours_one: '{n} hour',
  hours_other: '{n} hours',
  day_one: '{day}: {n} text',
  day_other: '{day}: {n} texts',
  andDays_one: 'and {n} more day, until {day}',
  andDays_other: 'and {n} more days, until {day}',
  share: 'Your app may send {limit} texts a day. Invitations take at most {share} of them, so that guests who answer hear back the same day.',
  crowded: 'Your account has sent a lot in the last 24 hours, so some of today’s texts wait until there is room.',

  price: 'Price',
  parts_one: '{n} part',
  parts_other: '{n} parts',
  priced: '{money} for {parts}.',
  unpriced: 'HonkIO’s price is not known right now, so this page can’t say what it costs. It is {parts}. Open this page again in a few minutes to see the price.',
  free: 'HonkIO does not charge this account.',
  partsHelp: 'A long text is sent in several parts, and HonkIO charges for each part.',
  inTest: 'In test mode no phone gets a text and nothing is charged. This is what it would cost live.',

  after: 'Later',
  rest: 'If everyone who has not answered says yes once, it adds about {money} for {what}. Asking again and changes to the event cost extra.',
  restUnpriced: 'If everyone who has not answered says yes once, it adds the price of {what}. Asking again and changes to the event cost extra.',
  rest_replies: 'their replies',
  rest_thanks: 'the thank you texts',
  rest_reminders: 'the reminders',

  leftOut: 'Who does not get it',
  left_optedOut_one: '{n} guest replied STOP, so no text can go to them.',
  left_optedOut_other: '{n} guests replied STOP, so no text can go to them.',
  left_answered_one: '{n} guest has answered already.',
  left_answered_other: '{n} guests have answered already.',
  left_signedUp_one: '{n} person signed up on the public page and has their own text to confirm.',
  left_signedUp_other: '{n} people signed up on the public page and have their own text to confirm.',
  left_look_one: '{n} guest wrote something that is waiting for you to read.',
  left_look_other: '{n} guests wrote something that is waiting for you to read.',
  left_waiting_one: '{n} guest has not had their invitation yet, or it did not get through.',
  left_waiting_other: '{n} guests have not had their invitation yet, or it did not get through.',
  left_already_one: '{n} guest has been asked already.',
  left_already_other: '{n} guests have been asked already.',
  left_lapsed_one: 'The permission to text {n} guest, from the last time they dealt with you, will have ended by the day their text would go.',
  left_lapsed_other: 'The permission to text {n} guests, from the last time they dealt with you, will have ended by the day their text would go.',
  lapsedHelp: 'If they have said yes to your texts, open their page and say there when and how they agreed. If not, ask them first, such as by phone.',
  lapsedMore_one: 'and {n} more',
  lapsedMore_other: 'and {n} more',
  left_tooLate_one: '{n} guest’s turn would come only after the event starts, so they get nothing. Call them, or raise the daily limit in HonkIO.',
  left_tooLate_other: 'The turn of {n} guests would come only after the event starts, so they get nothing. Call them, or raise the daily limit in HonkIO.',

  invitationButton_one: 'Send {n} invitation',
  invitationButton_other: 'Send {n} invitations',
  againButton_one: 'Ask {n} guest again',
  againButton_other: 'Ask {n} guests again',

  text: 'The text',
  sample: 'As one of your guests gets it',
  sampleWith: 'With all its accents',
  samplePlain: 'Without the accents that cost more',
  accents: 'Letters such as ç and ê add {parts} to this send ({money}).',
  accentsUnpriced: 'Letters such as ç and ê add {parts} to this send.',
  plainNow: 'Letters such as ç and ê go out as c and e where that makes a text cheaper. Here it saves {parts} ({money}).',
  plainNowUnpriced: 'Letters such as ç and ê go out as c and e where that makes a text cheaper. Here it saves {parts}.',
  plainNothing: 'Letters such as ç and ê go out as c and e where that makes a text cheaper. Here it changes nothing.',
  lettersHelp: 'This holds for every text about this event. Letters such as é and à cost nothing extra and stay.',
  toPlain: 'Send without those accents',
  toAccents: 'Keep all the accents',
  noOptOut: 'This text does not say how to stop the texts. The law asks for that in a first one: add “Reply STOP to opt out.”',
  settings: 'Change this wording on the settings page',

  wording: 'An invitation of its own for this event',
  wordingHelp: 'Change the words for this event only. It has to name the event, with {{event}}. An empty box takes the wording of the settings page.',
  inEnglish: 'In English',
  inFrench: 'In French',
  saveWording: 'Save this wording',
  suggestion: 'Tell guests how to answer for several',
  suggestionHelp: 'Each guest of this event can answer for up to {n} people, but the invitation does not say how. This one does:',
  replaces: 'It takes the place of the one you wrote for this event.',
  useSuggestion: 'Use this invitation',

  wrote: 'What they wrote',
  otherPhone: 'This came from {phone}, which is not this guest’s number now. It may be someone else.',
  wroteHelp: 'Read it, then say what it means. No text goes out now, and an answer that comes in later still counts.',
  wroteOther: 'Is it no answer at all? Mark it as done',
  onAttention: 'on the page “Needs a look”',
  noWords: 'A message without words.',
  meansPeople: 'How many are coming, if they are',
  meansYes: 'They are coming',
  meansNo: 'They are not coming',

  said: {
    decided: 'The answer is saved. No text went out.',
    decidedLook: 'The answer is saved. They wrote more since then: read that too.',
    decidedChanged: 'This guest wrote or answered again since you opened the page, so nothing was saved. Read the newest first.',
    badMeans: 'Say whether they are coming, and for how many people, from 1 to 99.',
    guestGone: 'This guest is not on the list any more, so nothing was saved.',
    sent_one: '{n} text is on its way.',
    sent_other: '{n} texts are on their way.',
    now_one: '{n} goes out now',
    now_other: '{n} go out now',
    last_one: '{texts} {now}, and the last one on {day}.',
    last_other: '{texts} {now}, and the last ones on {day}.',
    later_one: '{texts} It goes out on {day}.',
    later_other: '{texts} None go out today, and the last ones go out on {day}.',
    elsewhere: 'A colleague just sent them, or you did from another page. Nobody gets it twice.',
    nobodyLeft: 'Nobody was left to text: everyone who can be asked has been. Nobody gets it twice.',
    changed: 'This time nothing was sent: something changed after you opened the page.',
    changed_live: 'The app is live now, so texts reach phones and are charged.',
    changed_test: 'The app is in test mode now, so no phone gets a text.',
    changed_event: 'The name, place or time of the event is different now.',
    changed_guests: 'The number of guests who get the text is different now.',
    changed_who: 'The guests who get the text are not the same now, or the list has something else about one of them.',
    changed_days: 'The texts go out on other days now.',
    changed_words: 'The words of the text are different now.',
    changed_price: 'It costs more now than the page said.',
    changed_priceKnown: 'The price was not known then, and it is now.',
    changedNow: 'This page shows how it is now.',
    changedPress: 'Read it again, then press the button.',
    plain: 'The texts of this event now leave out the accents that cost more.',
    accents: 'The texts of this event now keep all their accents.',
    wording: 'The invitation is saved for this event. Nothing was sent.',
    wordingBack: 'This event uses the invitation of the settings page. Nothing was sent.',
    gone: 'This event was deleted, so nothing was done.',
    unreadable: 'The app could not read this form, so nothing was done. Try again.',
  },
};
type Copy = typeof en;

const fr: Copy = {
  section: 'Invitations',
  sectionHelp: 'La page suivante montre le texto, qui le reçoit, quand, et ce qu’il coûte, avant tout envoi.',
  toInvitation: 'Envoyer les invitations',
  toAgain: 'Relancer',
  toEvent: 'Retour à l’événement',

  invitationTitle: 'Envoyer les invitations',
  againTitle: 'Relancer',
  againLead: 'Pour les personnes qui ont reçu leur invitation et n’ont pas répondu. Une seule relance par événement.',
  over: 'Cet événement a commencé : on ne peut plus inviter ni relancer personne.',
  off: 'Cet événement est annulé : on ne peut plus inviter ni relancer personne.',

  what: 'Ce qui va se passer',
  who: 'Qui le reçoit',
  invitationWho_one: '{n} personne reçoit une invitation, dans sa langue.',
  invitationWho_other: '{n} personnes reçoivent une invitation, chacune dans sa langue.',
  againWho_one: '{n} personne est relancée, dans sa langue.',
  againWho_other: '{n} personnes sont relancées, chacune dans sa langue.',
  nobody_invitation: 'Il n’y a personne à inviter pour l’instant.',
  nobody_again: 'Il n’y a personne à relancer pour l’instant.',

  when: 'Quand',
  today_one: '{n} texto part maintenant.',
  today_other: '{n} textos partent maintenant, en {time} environ.',
  nowhere: 'Aucun aujourd’hui : les invitations précédentes ont pris la part du jour.',
  minutes_one: '{n} minute',
  minutes_other: '{n} minutes',
  hours_one: '{n} heure',
  hours_other: '{n} heures',
  day_one: '{day} : {n} texto',
  day_other: '{day} : {n} textos',
  andDays_one: 'et {n} autre jour, jusqu’au {day}',
  andDays_other: 'et {n} autres jours, jusqu’au {day}',
  share: 'Votre application peut envoyer {limit} textos par jour. Les invitations en prennent au plus {share}, pour que les personnes qui répondent reçoivent leur réponse le jour même.',
  crowded: 'Votre compte a beaucoup envoyé dans les dernières 24 heures : une partie des textos d’aujourd’hui attend qu’il y ait de la place.',

  price: 'Prix',
  parts_one: '{n} segment',
  parts_other: '{n} segments',
  priced: '{money} pour {parts}.',
  unpriced: 'Le prix de HonkIO n’est pas connu en ce moment, donc cette page ne peut pas dire ce que l’envoi coûte. Il compte {parts}. Rouvrez cette page dans quelques minutes pour voir le prix.',
  free: 'HonkIO ne facture pas ce compte.',
  partsHelp: 'Un long texto part en plusieurs segments, et HonkIO facture chaque segment.',
  inTest: 'En mode test, aucun téléphone ne reçoit de texto et rien n’est facturé. C’est ce que l’envoi coûterait en mode réel.',

  after: 'Ensuite',
  rest: 'Si toutes les personnes qui n’ont pas répondu disent oui une fois, il s’ajoute environ {money} pour {what}. Une relance et les changements à l’événement coûtent en plus.',
  restUnpriced: 'Si toutes les personnes qui n’ont pas répondu disent oui une fois, il s’ajoute le prix pour {what}. Une relance et les changements à l’événement coûtent en plus.',
  rest_replies: 'leurs réponses',
  rest_thanks: 'les textos de remerciement',
  rest_reminders: 'les rappels',

  leftOut: 'Qui ne le reçoit pas',
  left_optedOut_one: '{n} personne a répondu ARRET : aucun texto ne peut lui être envoyé.',
  left_optedOut_other: '{n} personnes ont répondu ARRET : aucun texto ne peut leur être envoyé.',
  left_answered_one: '{n} personne a déjà répondu.',
  left_answered_other: '{n} personnes ont déjà répondu.',
  left_signedUp_one: '{n} personne s’est inscrite sur la page publique et a son propre texto pour confirmer.',
  left_signedUp_other: '{n} personnes se sont inscrites sur la page publique et ont leur propre texto pour confirmer.',
  left_look_one: '{n} personne a écrit un message qui attend que vous le lisiez.',
  left_look_other: '{n} personnes ont écrit un message qui attend que vous le lisiez.',
  left_waiting_one: '{n} personne n’a pas encore reçu son invitation, ou elle ne s’est pas rendue.',
  left_waiting_other: '{n} personnes n’ont pas encore reçu leur invitation, ou elle ne s’est pas rendue.',
  left_already_one: '{n} personne a déjà été invitée ou relancée.',
  left_already_other: '{n} personnes ont déjà été invitées ou relancées.',
  left_lapsed_one: 'La permission d’écrire à {n} personne, qui vient de son dernier échange avec vous, aura pris fin le jour où son texto partirait.',
  left_lapsed_other: 'La permission d’écrire à {n} personnes, qui vient de leur dernier échange avec vous, aura pris fin le jour où leur texto partirait.',
  lapsedHelp: 'Si une personne a accepté vos textos, ouvrez sa page et dites-y quand et comment elle a accepté. Sinon, demandez-lui d’abord, par exemple au téléphone.',
  lapsedMore_one: 'et {n} autre',
  lapsedMore_other: 'et {n} autres',
  left_tooLate_one: 'Le tour de {n} personne viendrait seulement après le début de l’événement : elle ne reçoit rien. Appelez-la, ou augmentez la limite par jour dans HonkIO.',
  left_tooLate_other: 'Le tour de {n} personnes viendrait seulement après le début de l’événement : elles ne reçoivent rien. Appelez-les, ou augmentez la limite par jour dans HonkIO.',

  invitationButton_one: 'Envoyer {n} invitation',
  invitationButton_other: 'Envoyer {n} invitations',
  againButton_one: 'Relancer {n} personne',
  againButton_other: 'Relancer {n} personnes',

  text: 'Le texto',
  sample: 'Tel qu’une des personnes invitées le reçoit',
  sampleWith: 'Avec tous ses accents',
  samplePlain: 'Sans les accents qui coûtent plus cher',
  accents: 'Les lettres comme ç et ê ajoutent {parts} à cet envoi ({money}).',
  accentsUnpriced: 'Les lettres comme ç et ê ajoutent {parts} à cet envoi.',
  plainNow: 'Les lettres comme ç et ê partent en c et e là où le texto coûte alors moins cher. Ici, cela économise {parts} ({money}).',
  plainNowUnpriced: 'Les lettres comme ç et ê partent en c et e là où le texto coûte alors moins cher. Ici, cela économise {parts}.',
  plainNothing: 'Les lettres comme ç et ê partent en c et e là où le texto coûte alors moins cher. Ici, cela ne change rien.',
  lettersHelp: 'Cela vaut pour tous les textos sur cet événement. Les lettres comme é et à ne coûtent rien de plus et restent.',
  toPlain: 'Envoyer sans ces accents',
  toAccents: 'Garder tous les accents',
  noOptOut: 'Ce texto ne dit pas comment arrêter les textos. La loi le demande dans un premier texto : ajoutez « Répondez ARRET pour vous désabonner. »',
  settings: 'Modifier ce texte à la page des réglages',

  wording: 'Une invitation propre à cet événement',
  wordingHelp: 'Changez les mots pour cet événement seulement. Le texte doit nommer l’événement, avec {{event}}. Une case vide reprend le texte de la page des réglages.',
  inEnglish: 'En anglais',
  inFrench: 'En français',
  saveWording: 'Enregistrer ce texte',
  suggestion: 'Dites comment répondre pour plusieurs',
  suggestionHelp: 'Chaque personne invitée peut répondre pour {n} personnes au plus, mais l’invitation ne dit pas comment. Celle-ci le dit :',
  replaces: 'Elle remplace celle que vous avez écrite pour cet événement.',
  useSuggestion: 'Utiliser cette invitation',

  wrote: 'Ce que cette personne a écrit',
  otherPhone: 'Ceci vient du {phone}, qui n’est plus le numéro de cette personne. C’est peut-être quelqu’un d’autre.',
  wroteHelp: 'Lisez, puis dites ce que cela veut dire. Aucun texto n’est envoyé maintenant, et une réponse qui arrive plus tard compte quand même.',
  wroteOther: 'Ce n’est pas une réponse? Marquez-la comme réglée',
  onAttention: 'à la page « À vérifier »',
  noWords: 'Un message sans mots.',
  meansPeople: 'Combien de personnes viennent, si c’est oui',
  meansYes: 'Oui, présence confirmée',
  meansNo: 'Non, absence confirmée',

  said: {
    decided: 'La réponse est enregistrée. Aucun texto n’a été envoyé.',
    decidedLook: 'La réponse est enregistrée. Cette personne a écrit autre chose depuis : lisez-le aussi.',
    decidedChanged: 'Cette personne a écrit ou répondu de nouveau depuis que vous avez ouvert la page, donc rien n’a été enregistré. Lisez d’abord le plus récent.',
    badMeans: 'Dites si cette personne vient, et pour combien de personnes, de 1 à 99.',
    guestGone: 'Cette personne n’est plus sur la liste, donc rien n’a été enregistré.',
    sent_one: '{n} texto est en route.',
    sent_other: '{n} textos sont en route.',
    now_one: '{n} part maintenant',
    now_other: '{n} partent maintenant',
    last_one: '{texts} {now}, et le dernier le {day}.',
    last_other: '{texts} {now}, et les derniers le {day}.',
    later_one: '{texts} Il part le {day}.',
    later_other: '{texts} Aucun ne part aujourd’hui, et les derniers partent le {day}.',
    elsewhere: 'Une autre personne de l’équipe vient de les envoyer, ou vous l’avez fait depuis une autre page. Personne ne le reçoit deux fois.',
    nobodyLeft: 'Il ne restait personne à qui écrire : toutes les personnes possibles ont déjà été invitées ou relancées. Personne ne le reçoit deux fois.',
    changed: 'Rien n’est parti cette fois : quelque chose a changé après l’ouverture de la page.',
    changed_live: 'L’application est maintenant en mode réel : les textos se rendent aux téléphones et sont facturés.',
    changed_test: 'L’application est maintenant en mode test : aucun téléphone ne reçoit de texto.',
    changed_event: 'Le nom, le lieu ou l’heure de l’événement est différent maintenant.',
    changed_guests: 'Le nombre de personnes qui reçoivent le texto est différent maintenant.',
    changed_who: 'Les personnes qui reçoivent le texto ne sont plus les mêmes, ou la liste dit autre chose sur l’une d’elles.',
    changed_days: 'Les textos partent maintenant à d’autres jours.',
    changed_words: 'Les mots du texto sont différents maintenant.',
    changed_price: 'L’envoi coûte maintenant plus que ce que la page disait.',
    changed_priceKnown: 'Le prix n’était pas connu alors, et il l’est maintenant.',
    changedNow: 'Cette page montre ce qu’il en est maintenant.',
    changedPress: 'Relisez-la, puis appuyez sur le bouton.',
    plain: 'Les textos de cet événement partent maintenant sans les accents qui coûtent plus cher.',
    accents: 'Les textos de cet événement gardent maintenant tous leurs accents.',
    wording: 'L’invitation est enregistrée pour cet événement. Rien n’a été envoyé.',
    wordingBack: 'Cet événement reprend l’invitation de la page des réglages. Rien n’a été envoyé.',
    gone: 'Cet événement a été supprimé, donc rien n’a été fait.',
    unreadable: 'L’application n’a pas pu lire ce formulaire, donc rien n’a été fait. Réessayez.',
  },
};

export const SEND: Record<Lang, Copy> = { en, fr };

type Keys<Of> = { [K in keyof Of]: K extends `${infer Key}_other` ? Key : never }[keyof Of];
const oneOf = (lang: Lang, n: number) => (new Intl.PluralRules(`${lang}-CA`).select(n) === 'one' ? 'one' : 'other');
/** 1,200 or 1 200, whose space does not break. */
export const numeral = (lang: Lang, n: number): string => new Intl.NumberFormat(`${lang}-CA`).format(n);

/** One of `<key>_one` and `<key>_other`. */
export const sendCount = (lang: Lang, key: Keys<Copy>, n: number, values: Record<string, string> = {}): string =>
  fill(SEND[lang][`${key}_${oneOf(lang, n)}`], { ...values, n: numeral(lang, n) });

export const both = (say: (lang: Lang) => string): L10n => ({ en: say('en'), fr: say('fr') });

/** What the page says after sending. `day`: when the last ones go, if that is not now. */
export const sentText = (lang: Lang, sent: number, now: number, day: string | null): string => {
  const { said } = SEND[lang];
  const texts = fill(said[`sent_${oneOf(lang, sent)}`], { n: numeral(lang, sent) });
  if (!day) return texts;
  if (now === 0) return fill(said[`later_${oneOf(lang, sent)}`], { texts, day });
  return fill(said[`last_${oneOf(lang, sent - now)}`], { texts, now: fill(said[`now_${oneOf(lang, now)}`], { n: numeral(lang, now) }), day });
};

/** Dollars and cents. A fraction of a cent counts as a whole one, so that it never says less than HonkIO charges. */
export const money = (lang: Lang, cents: number): string =>
  new Intl.NumberFormat(`${lang}-CA`, { style: 'currency', currency: 'CAD', currencyDisplay: 'narrowSymbol' }).format(Math.ceil(Math.round(cents * 1000) / 1000) / 100);

/** An invitation that says how to answer for several, for an event where a guest can. Without a letter that costs more, as in messages.ts. */
export function suggested(maxParty: number): L10n {
  const [n, two] = [Math.min(maxParty, 3), maxParty === 2];
  return {
    en: `Hi {{name}}, this is {{organization}}. Are you coming to {{event}} on {{day}} at {{time}}? Reply YES, YES ${n} if you are ${two ? 'two' : 'three'}, or NO. Reply STOP to opt out.`,
    fr: `Bonjour {{name}}, ici {{organization}}. Serez-vous là pour {{event}} le {{day}} à {{time}}? Répondez OUI, OUI ${n} (à ${two ? 'deux' : 'trois'}), NON, ou ARRET pour vous désabonner.`,
  };
}
/** Whether a wording says it already, in its own way: "YES 3", "OUI 2". */
export const saysHowMany = (wording: string): boolean => /(?:YES|OUI)\s*\+?\s*\d/i.test(wording);
