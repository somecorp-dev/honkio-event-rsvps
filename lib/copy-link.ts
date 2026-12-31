import type { Lang } from '@honkio/app-kit';
import { fill } from './copy';

/** What a guest's own page says, and the place where the team copies its address. */
const en = {
  // In the other language, for those who read that one.
  other: 'Français',
  hello: 'Hi {name},',
  helloNobody: 'Hello,',
  when: 'When',
  where: 'Where',

  question: 'Will you be there?',
  yours: 'Your answer',
  coming: 'You are coming.',
  comingWith_one: 'You are coming, {n} person in all.',
  comingWith_other: 'You are coming, {n} people in all.',
  notComing: 'You are not coming.',
  noAnswer: 'You have not answered.',
  howMany: 'If you are coming, how many people? Count yourself too.',
  howManyNow: 'How many people? Count yourself too.',
  yes: 'Yes, I am coming',
  no: 'No, I can’t come',
  later: 'If your plans change, you can change your answer on this page until the event starts.',
  changed: 'Have your plans changed?',
  saveNumber: 'Save the number of people',
  afterAllNo: 'I can’t come any more',
  afterAllYes: 'I can come after all',

  cancelled: 'This event is cancelled.',
  started: 'This event has started, so answers can no longer be changed here.',
  test: 'This is a trial: the app is in test mode, so your answer does not count.',
  organizes: '{organization} organizes this event. HonkIO delivers its texts.',
  delivers: 'HonkIO delivers the texts about this event.',

  said: {
    yes: 'Your answer is saved: you are coming.',
    yesWith_one: 'Your answer is saved: you are coming, {n} person in all.',
    yesWith_other: 'Your answer is saved: you are coming, {n} people in all.',
    no: 'Your answer is saved: you are not coming.',
    keep: 'If your plans change, open this link again and change it here.',
    newer: 'Your answer was changed after you opened this page, so what you just pressed was not saved. Check the answer below, and change it if it is not right.',
    event: 'The event has changed since you opened this page, so your answer was not saved. Check the day, the time and the place, then answer again.',
    full: 'There are not enough places left at this event, so what you just pressed was not saved. Your answer below has not changed.',
    often: 'Your answer was changed many times in the last hour, so what you just pressed was not saved. Your answer below has not changed. You can change it again in an hour.',
    closed: 'What you just pressed was not saved: this event no longer takes answers.',
    again: 'What you just pressed was not saved. Please choose your answer again.',
    browser: 'Your answer was not saved. This browser can’t send it. Open the link in another browser, or contact whoever invited you.',
  },

  nobody: 'This link does not work',
  nobodyBody: 'Part of it may be missing, or it may be an old one. Open it again from the message it came in. If you have just signed up, first reply YES to our text.',
  nobodyElse: 'If it still does not work, ask whoever invited you.',
  wait: 'Too many links that do not work',
  waitBody: 'This link does not work, and many others opened from your network in the last hour did not either. Open it again from the message it came in, or wait an hour and try again.',
  waitElse: 'If you got a text from us, you can also reply YES or NO to it.',
  paused: 'This page can’t open right now',
  pausedBody: 'Please try again later. If you need to tell us something before then, contact whoever invited you.',

  teamTitle: 'Their own page',
  teamLabel: 'Personal link',
  teamHelp: 'Here the guest sees the event and can change their answer, until it starts. You can copy the link into an email to them. Give it to nobody else: whoever has it can answer in their place.',
  teamTest: 'The app is in test mode: what they answer there now is a test, and does not count when you go live.',
};
type Copy = { [K in keyof typeof en]: (typeof en)[K] extends string ? string : Record<keyof (typeof en)[K], string> };

const fr: Copy = {
  other: 'English',
  hello: 'Bonjour {name},',
  helloNobody: 'Bonjour,',
  when: 'Quand',
  where: 'Lieu',

  question: 'Serez-vous là?',
  yours: 'Votre réponse',
  coming: 'Vous venez.',
  comingWith_one: 'Vous venez, {n} personne en tout.',
  comingWith_other: 'Vous venez, {n} personnes en tout.',
  notComing: 'Vous ne venez pas.',
  noAnswer: 'Vous n’avez pas répondu.',
  howMany: 'Si vous venez, combien de personnes? Comptez-vous aussi.',
  howManyNow: 'Combien de personnes? Comptez-vous aussi.',
  yes: 'Oui, je viens',
  no: 'Non, je ne peux pas venir',
  later: 'Si vos plans changent, vous pouvez modifier votre réponse sur cette page jusqu’au début de l’événement.',
  changed: 'Vos plans ont changé?',
  saveNumber: 'Enregistrer le nombre de personnes',
  afterAllNo: 'Je ne peux plus venir',
  afterAllYes: 'Finalement, je peux venir',

  cancelled: 'Cet événement est annulé.',
  started: 'Cet événement a commencé, donc les réponses ne peuvent plus être modifiées ici.',
  test: 'Ceci est un essai : l’application est en mode test, donc votre réponse ne compte pas.',
  organizes: '{organization} organise cet événement. HonkIO achemine ses textos.',
  delivers: 'HonkIO achemine les textos au sujet de cet événement.',

  said: {
    yes: 'Votre réponse est enregistrée : vous venez.',
    yesWith_one: 'Votre réponse est enregistrée : vous venez, {n} personne en tout.',
    yesWith_other: 'Votre réponse est enregistrée : vous venez, {n} personnes en tout.',
    no: 'Votre réponse est enregistrée : vous ne venez pas.',
    keep: 'Si vos plans changent, ouvrez ce lien de nouveau et modifiez-la ici.',
    newer: 'Votre réponse a changé après l’ouverture de cette page, donc ce que vous venez de choisir n’a pas été enregistré. Vérifiez la réponse plus bas, et modifiez-la si elle n’est pas bonne.',
    event: 'L’événement a changé depuis que vous avez ouvert cette page, donc votre réponse n’a pas été enregistrée. Vérifiez le jour, l’heure et le lieu, puis répondez de nouveau.',
    full: 'Il ne reste plus assez de places à cet événement, donc ce que vous venez de choisir n’a pas été enregistré. Votre réponse plus bas n’a pas changé.',
    often: 'Votre réponse a été modifiée plusieurs fois depuis une heure, donc ce que vous venez de choisir n’a pas été enregistré. Votre réponse plus bas n’a pas changé. Vous pourrez la modifier de nouveau dans une heure.',
    closed: 'Ce que vous venez de choisir n’a pas été enregistré : cet événement ne prend plus de réponses.',
    again: 'Ce que vous venez de choisir n’a pas été enregistré. Choisissez votre réponse de nouveau.',
    browser: 'Votre réponse n’a pas été enregistrée. Ce navigateur ne peut pas l’envoyer. Ouvrez le lien dans un autre navigateur, ou écrivez à la personne qui vous invite.',
  },

  nobody: 'Ce lien ne fonctionne pas',
  nobodyBody: 'Il en manque peut-être une partie, ou c’est un ancien lien. Ouvrez-le de nouveau à partir du message reçu. Si vous venez de vous inscrire, répondez d’abord OUI à notre texto.',
  nobodyElse: 'S’il ne fonctionne toujours pas, demandez à la personne qui vous invite.',
  wait: 'Trop de liens qui ne fonctionnent pas',
  waitBody: 'Ce lien ne fonctionne pas, comme beaucoup d’autres ouverts sur votre réseau depuis une heure. Ouvrez-le de nouveau à partir du message reçu, ou attendez une heure et réessayez.',
  waitElse: 'Si vous avez reçu un texto de notre part, vous pouvez aussi y répondre OUI ou NON.',
  paused: 'Cette page ne peut pas s’ouvrir en ce moment',
  pausedBody: 'Réessayez plus tard. Si vous avez quelque chose à nous dire d’ici là, écrivez à la personne qui vous invite.',

  teamTitle: 'Sa propre page',
  teamLabel: 'Lien personnel',
  teamHelp: 'La personne y voit l’événement et peut modifier sa réponse, jusqu’au début. Vous pouvez copier le lien dans un courriel à son intention. Ne le donnez à personne d’autre : quiconque l’a peut répondre à sa place.',
  teamTest: 'L’application est en mode test : ce que la personne y répond maintenant est un essai, et ne comptera pas en mode réel.',
};

export const LINK: Record<Lang, Copy> = { en, fr };

/** What an answer is, in a sentence. The number is said only where a guest can answer for several. */
export function answerText(lang: Lang, { answer, people, several, saved }: { answer: 'yes' | 'no' | null; people: number | null; several: boolean; saved: boolean }): string {
  const say = LINK[lang];
  if (!answer) return say.noAnswer;
  if (answer === 'no') return saved ? say.said.no : say.notComing;
  const n = people ?? 1;
  if (!several && n === 1) return saved ? say.said.yes : say.coming;
  const one = new Intl.PluralRules(`${lang}-CA`).select(n) === 'one' ? 'one' : 'other';
  return fill(saved ? say.said[`yesWith_${one}`] : say[`comingWith_${one}`], { n });
}
