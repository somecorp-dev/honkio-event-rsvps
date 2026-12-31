import type { Lang } from '@honkio/app-kit';
import { fill } from './copy';
import { money, numeral, sendCount } from './copy-send';
import type { Dearer, Price } from './waiting';

/** What the pages say of reminders, of an event that changed, and of one that is cancelled. */
const en = {
  toEvent: 'Back to the event',

  remindersOn_one: '{day} at {time}: {n} reminder',
  remindersOn_other: '{day} at {time}: {n} reminders',
  early: 'They don’t all fit in one day, so some go out earlier.',
  crowded: 'Invitations go out on the same days, so some of these texts may wait until there is room.',
  full_one: '{n} guest who is coming gets no reminder: even 3 days don’t have room for everyone. Raise the daily limit in HonkIO, then press the button.',
  full_other: '{n} guests who are coming get no reminder: even 3 days don’t have room for everyone. Raise the daily limit in HonkIO, then press the button.',
  fit: 'Make room for them now',
  lapsed_one: '{n} guest who is coming gets no reminder: your permission to text them ends before it. Call them.',
  lapsed_other: '{n} guests who are coming get no reminder: your permission to text them ends before it. Call them.',

  untold: 'Who doesn’t know yet',
  untoldChanged_one: '{n} guest was asked or answered before the event changed, and has not been told.',
  untoldChanged_other: '{n} guests were asked or answered before the event changed, and have not been told.',
  untoldCancelled_one: '{n} guest knows of this event and has not been told that it is cancelled.',
  untoldCancelled_other: '{n} guests know of this event and have not been told that it is cancelled.',
  waitChanged_one: 'Not told yet: the text about the change to {n} guest still waits to go out. The event starts at {time} on {day}. You can also call them.',
  waitChanged_other: 'Not told yet: the texts about the change to {n} guests still wait to go out. The event starts at {time} on {day}. You can also call them.',
  waitCancelled_one: 'Not told yet: the text to {n} guest that the event is cancelled still waits to go out. It was to start at {time} on {day}. You can also call them.',
  waitCancelled_other: 'Not told yet: the texts to {n} guests that the event is cancelled still wait to go out. It was to start at {time} on {day}. You can also call them.',
  whoWaits: 'See their names',
  toTell: 'See the text and its price',
  rowChanged: 'Not told of the change',
  rowCancelled: 'Not told that it is cancelled',
  rowHelp: 'You can tell them from the event’s page, or call them.',

  dearer_one: 'After this change, {n} invitation or reminder is still to go out, for {now}. {was}',
  dearer_other: 'After this change, {n} invitations and reminders are still to go out, for {now}. {was}',
  dearerWas: 'Before it, that was {was}.',
  dearerNone: 'Without it, none are.',
  price: '{money} for {parts}',
  fitPrice: 'If there is room for all of them, that is {now}.',

  dearerTitle: 'This change costs more',
  dearerLead: 'Nothing is saved yet.',
  tellTitle: 'Tell your guests?',
  tellLead: 'Nothing is saved yet. Some guests know of the event as it was.',
  tellLaterTitle: 'Tell your guests of the change',
  before: 'Before',
  after: 'After your change',
  who: 'Who gets a text?',
  nobody: 'Nobody. I will tell them myself',
  coming_one: 'The {n} guest who is coming or has not answered',
  coming_other: 'The {n} guests who are coming or have not answered',
  all_one: 'The {n} guest who knows, also after a no',
  all_other: 'All {n} guests who know, also those who said no',
  costs: '{money} for {parts}, in about {time}.',
  minutes_one: '{n} minute',
  minutes_other: '{n} minutes',
  hours_one: '{n} hour',
  hours_other: '{n} hours',
  costsOnly: '{money} for {parts}.',
  toWait_one: 'Your app may send {limit} texts a day, and most of today’s are used. So {n} text has to wait. It goes out by {time} on {day}.',
  toWait_other: 'Your app may send {limit} texts a day, and most of today’s are used. So {n} texts have to wait. The last one goes out by {time} on {day}.',
  waits: 'Invitations and reminders that have not gone out yet will have the new details, whatever you choose.',
  sample: 'As one of your guests gets it',
  wording: 'Change this wording on the settings page',
  save: 'Save the event',
  dontSave: 'Don’t save',
  send: 'Send the texts',
  nobodyLeft: 'There is nobody to text now.',

  left: 'Who can’t get it',
  left_optedOut_one: '{n} guest replied STOP. Call them.',
  left_optedOut_other: '{n} guests replied STOP. Call them.',
  left_lapsed_one: 'Your permission to text {n} guest has ended. Call them.',
  left_lapsed_other: 'Your permission to text {n} guests has ended. Call them.',
  left_late_one: 'There is not enough time or room left to text {n} guest before the start. Call them:',
  left_late_other: 'There is not enough time or room left to text {n} guests before the start. Call them:',
  left_unconfirmed_one: '{n} person signed up but has not confirmed, so no other text goes to them.',
  left_unconfirmed_other: '{n} people signed up but have not confirmed, so no other text goes to them.',

  off: 'This event is cancelled. No invitation or reminder goes out any more. Its guest list and answers stay here.',
  offEdit: 'This event is cancelled, so it can’t be changed. To hold it after all, make a copy of it from its page.',
  offList: 'Cancelled',
  over: 'This event has started, so there is nobody left to tell.',
  callOff: 'Cancel this event',
  callOffHelp: 'The next page says what happens, and asks whether to tell your guests.',
  callOffTitle: 'Cancel this event?',
  callOffWhat: 'Texts about it that have not gone out are cancelled. The guest list and the answers stay. A cancelled event can’t be brought back.',
  callOffStarted: 'This event has started, so it can’t be cancelled any more.',
  callOffButton: 'Cancel the event',
  callOffKeep: 'Keep the event',
  callOffNobody: 'Nobody can be told by text now.',
  callOffLaterTitle: 'Tell your guests that it is cancelled',

  said: {
    ask: 'Choose who is told. Nothing is saved yet.',
    uninvited_one: '{n} invitation was taken back: it was about to go out with the old details, or its turn was after the start. That guest is not invited now. You can send it from the event’s page.',
    uninvited_other: '{n} invitations were taken back: they were about to go out with the old details, or their turn was after the start. Those guests are not invited now. You can send them from the event’s page.',
    toWait_one: '{n} of them waits until your daily limit has room again.',
    toWait_other: '{n} of them wait until your daily limit has room again.',
    toldNobody: 'Everyone who can be told has been. Nobody gets it twice.',
    notSaved: 'Nothing was saved or sent: something changed after you opened the page.',
    offAlready: 'This event is cancelled, so nothing was saved.',
    cancelled: 'The event is cancelled.',
    fitted: 'Every guest who can get a reminder has one now.',
    fittedSome: 'There is still not enough room for every reminder.',
  },
};
type Copy = typeof en;

const fr: Copy = {
  toEvent: 'Retour à l’événement',

  remindersOn_one: '{day} à {time} : {n} rappel',
  remindersOn_other: '{day} à {time} : {n} rappels',
  early: 'Un seul jour ne suffit pas pour tous : certains partent plus tôt.',
  crowded: 'Des invitations partent les mêmes jours : certains de ces textos peuvent attendre qu’il y ait de la place.',
  full_one: '{n} personne qui vient ne reçoit pas de rappel : même 3 jours ne suffisent pas pour tout le monde. Augmentez la limite par jour dans HonkIO, puis appuyez sur le bouton.',
  full_other: '{n} personnes qui viennent ne reçoivent pas de rappel : même 3 jours ne suffisent pas pour tout le monde. Augmentez la limite par jour dans HonkIO, puis appuyez sur le bouton.',
  fit: 'Leur faire de la place maintenant',
  lapsed_one: '{n} personne qui vient ne reçoit pas de rappel : votre permission de lui écrire prend fin avant. Appelez-la.',
  lapsed_other: '{n} personnes qui viennent ne reçoivent pas de rappel : votre permission de leur écrire prend fin avant. Appelez-les.',

  untold: 'Qui ne le sait pas encore',
  untoldChanged_one: '{n} personne a été invitée ou a répondu avant le changement, et n’a pas été avertie.',
  untoldChanged_other: '{n} personnes ont été invitées ou ont répondu avant le changement, et n’ont pas été averties.',
  untoldCancelled_one: '{n} personne connaît cet événement et n’a pas été avertie de l’annulation.',
  untoldCancelled_other: '{n} personnes connaissent cet événement et n’ont pas été averties de l’annulation.',
  waitChanged_one: 'Pas encore au courant : le texto sur le changement destiné à {n} personne attend toujours de partir. L’événement commence le {day} à {time}. Vous pouvez aussi l’appeler.',
  waitChanged_other: 'Pas encore au courant : les textos sur le changement destinés à {n} personnes attendent toujours de partir. L’événement commence le {day} à {time}. Vous pouvez aussi les appeler.',
  waitCancelled_one: 'Pas encore au courant : le texto d’annulation destiné à {n} personne attend toujours de partir. L’événement devait commencer le {day} à {time}. Vous pouvez aussi l’appeler.',
  waitCancelled_other: 'Pas encore au courant : les textos d’annulation destinés à {n} personnes attendent toujours de partir. L’événement devait commencer le {day} à {time}. Vous pouvez aussi les appeler.',
  whoWaits: 'Voir leurs noms',
  toTell: 'Voir le texto et son prix',
  rowChanged: 'Pas au courant du changement',
  rowCancelled: 'Pas au courant de l’annulation',
  rowHelp: 'Vous pouvez avertir cette personne à partir de la page de l’événement, ou l’appeler.',

  dearer_one: 'Après ce changement, {n} invitation ou rappel doit encore partir, pour {now}. {was}',
  dearer_other: 'Après ce changement, {n} invitations et rappels doivent encore partir, pour {now}. {was}',
  dearerWas: 'Avant, c’était {was}.',
  dearerNone: 'Sinon, aucun ne part.',
  price: '{money} ({parts})',
  fitPrice: 'S’il y a de la place pour tous, cela coûte {now}.',

  dearerTitle: 'Ce changement coûte plus cher',
  dearerLead: 'Rien n’est encore enregistré.',
  tellTitle: 'Avertir vos invités?',
  tellLead: 'Rien n’est encore enregistré. Des personnes connaissent l’événement tel qu’il était.',
  tellLaterTitle: 'Avertir vos invités du changement',
  before: 'Avant',
  after: 'Après votre changement',
  who: 'Qui reçoit un texto?',
  nobody: 'Personne. Je m’en charge',
  coming_one: 'La personne qui vient ou n’a pas répondu ({n})',
  coming_other: 'Les {n} personnes qui viennent ou n’ont pas répondu',
  all_one: 'La personne qui connaît l’événement ({n}), même après un non',
  all_other: 'Les {n} personnes qui connaissent l’événement, même après un non',
  costs: '{money} pour {parts}, en {time} environ.',
  minutes_one: '{n} minute',
  minutes_other: '{n} minutes',
  hours_one: '{n} heure',
  hours_other: '{n} heures',
  costsOnly: '{money} pour {parts}.',
  toWait_one: 'Votre application peut envoyer {limit} textos par jour, et la plupart sont déjà utilisés. {n} texto doit donc attendre : il part au plus tard le {day} à {time}.',
  toWait_other: 'Votre application peut envoyer {limit} textos par jour, et la plupart sont déjà utilisés. {n} textos doivent donc attendre : le dernier part au plus tard le {day} à {time}.',
  waits: 'Les invitations et les rappels qui ne sont pas encore partis auront les nouveaux détails, quel que soit votre choix.',
  sample: 'Tel qu’une des personnes invitées le reçoit',
  wording: 'Modifier ce texte à la page des réglages',
  save: 'Enregistrer l’événement',
  dontSave: 'Ne pas enregistrer',
  send: 'Envoyer les textos',
  nobodyLeft: 'Il n’y a personne à qui écrire pour l’instant.',

  left: 'Qui ne peut pas le recevoir',
  left_optedOut_one: '{n} personne a répondu ARRET. Appelez-la.',
  left_optedOut_other: '{n} personnes ont répondu ARRET. Appelez-les.',
  left_lapsed_one: 'Votre permission d’écrire à {n} personne a pris fin. Appelez-la.',
  left_lapsed_other: 'Votre permission d’écrire à {n} personnes a pris fin. Appelez-les.',
  left_late_one: 'Il ne reste pas assez de temps ou de place pour écrire à {n} personne avant le début. Appelez-la :',
  left_late_other: 'Il ne reste pas assez de temps ou de place pour écrire à {n} personnes avant le début. Appelez-les :',
  left_unconfirmed_one: '{n} personne s’est inscrite mais n’a pas confirmé : elle ne reçoit aucun autre texto.',
  left_unconfirmed_other: '{n} personnes se sont inscrites mais n’ont pas confirmé : elles ne reçoivent aucun autre texto.',

  off: 'Cet événement est annulé. Aucune invitation ni aucun rappel ne part plus. Sa liste d’invités et les réponses restent ici.',
  offEdit: 'Cet événement est annulé : on ne peut plus le modifier. Pour le tenir quand même, copiez-le à partir de sa page.',
  offList: 'Annulé',
  over: 'Cet événement a commencé : il n’y a plus personne à avertir.',
  callOff: 'Annuler cet événement',
  callOffHelp: 'La page suivante dit ce qui se passe et demande s’il faut avertir vos invités.',
  callOffTitle: 'Annuler cet événement?',
  callOffWhat: 'Les textos à son sujet qui ne sont pas partis sont annulés. La liste d’invités et les réponses restent. Un événement annulé ne peut pas être rétabli.',
  callOffStarted: 'Cet événement a commencé : on ne peut plus l’annuler.',
  callOffButton: 'Annuler l’événement',
  callOffKeep: 'Garder l’événement',
  callOffNobody: 'Personne ne peut être averti par texto pour l’instant.',
  callOffLaterTitle: 'Avertir vos invités de l’annulation',

  said: {
    ask: 'Choisissez qui est averti. Rien n’est encore enregistré.',
    uninvited_one: '{n} invitation a été retirée : elle allait partir avec les anciens détails, ou son tour venait après le début. Cette personne n’est plus invitée. Vous pouvez l’inviter à partir de la page de l’événement.',
    uninvited_other: '{n} invitations ont été retirées : elles allaient partir avec les anciens détails, ou leur tour venait après le début. Ces personnes ne sont plus invitées. Vous pouvez les inviter à partir de la page de l’événement.',
    toWait_one: '{n} attend qu’il y ait de nouveau de la place dans votre limite par jour.',
    toWait_other: '{n} attendent qu’il y ait de nouveau de la place dans votre limite par jour.',
    toldNobody: 'Toutes les personnes possibles ont déjà été averties. Personne ne le reçoit deux fois.',
    notSaved: 'Rien n’a été enregistré ni envoyé : quelque chose a changé après l’ouverture de la page.',
    offAlready: 'Cet événement est annulé, donc rien n’a été enregistré.',
    cancelled: 'L’événement est annulé.',
    fitted: 'Toutes les personnes qui peuvent recevoir un rappel en ont un maintenant.',
    fittedSome: 'Il n’y a toujours pas assez de place pour tous les rappels.',
  },
};

export const CHANGE: Record<Lang, Copy> = { en, fr };

type Keys<Of> = { [K in keyof Of]: K extends `${infer Key}_other` ? Key : never }[keyof Of];
const oneOf = (lang: Lang, n: number) => (new Intl.PluralRules(`${lang}-CA`).select(n) === 'one' ? 'one' : 'other');
/** One of `<key>_one` and `<key>_other`. */
export const changeCount = (lang: Lang, key: Keys<Copy>, n: number, values: Record<string, string> = {}): string => fill(CHANGE[lang][`${key}_${oneOf(lang, n)}`], { ...values, n: numeral(lang, n) });
export const waitText = (lang: Lang, n: number): string => fill(CHANGE[lang].said[`toWait_${oneOf(lang, n)}`], { n: numeral(lang, n) });
export const uninvitedText = (lang: Lang, n: number): string => fill(CHANGE[lang].said[`uninvited_${oneOf(lang, n)}`], { n: numeral(lang, n) });

/** "$1.20 for 40 parts", or the parts alone when HonkIO’s price is not known. */
export const priceText = (lang: Lang, { parts, cents }: Price): string => {
  const some = sendCount(lang, 'parts', parts);
  return cents === null ? some : fill(CHANGE[lang].price, { money: money(lang, cents), parts: some });
};
export const dearerText = (lang: Lang, { count, was, ...now }: Dearer): string =>
  changeCount(lang, 'dearer', count, { now: priceText(lang, now), was: was.parts === 0 ? CHANGE[lang].dearerNone : fill(CHANGE[lang].dearerWas, { was: priceText(lang, was) }) });
