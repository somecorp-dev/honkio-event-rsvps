import type { FillIn, MessageDefinition } from '@honkio/app-kit';

/**
 * Every text the app sends. Settings has them all, in both languages, and an
 * owner can change each.
 *
 * The French is written without ç, ê, ô, î, œ and apostrophes: one of the
 * first five makes the whole text count as more parts. Whatever a title or a
 * place is, the words around it still read well: none agrees with it.
 */

/** As much as a place takes: it can be the web address of a map, which has to fit whole. */
export const LONGEST_PLACE = 120;
export const LONGEST_TITLE = 60;

const FILL_INS: FillIn[] = [
  { name: 'name', sample: { en: 'Marie', fr: 'Marie' } },
  { name: 'event', sample: { en: 'Open house', fr: 'Portes ouvertes' }, longest: LONGEST_TITLE },
  { name: 'day', sample: { en: 'Saturday, January 9', fr: 'samedi 9 janvier' }, longest: 24 },
  { name: 'time', sample: { en: '7:00 pm', fr: '19 h' }, longest: 8 },
  { name: 'place', sample: { en: '12 Main Street', fr: '12, rue Principale' }, longest: LONGEST_PLACE },
  { name: 'people', sample: { en: '3 people', fr: '3 personnes' }, longest: 12 },
  // The app's own address, /r/ and 12 characters. Cut short it would lead nowhere.
  { name: 'link', sample: { en: 'https://rsvp.example.com/r/7kq2mxw4t9hb', fr: 'https://rsvp.example.com/r/7kq2mxw4t9hb' }, longest: 120 },
];

/** For {{limit}}: in the text that asks to confirm a sign-up, and only for an event with a maximum. */
export const LIMITED = { en: 'while places last', fr: '(places limitées)' };

/** Each names the event: a guest invited to two has to see which one it is about, and so does whoever reads the reply. */
const message = (is: Pick<MessageDefinition, 'label' | 'help' | 'default' | 'firstContact'>): MessageDefinition => ({ ...is, fillIns: FILL_INS, mustHave: ['event'] });

export const MESSAGES = {
  invitation: message({
    label: { en: 'Invitation', fr: 'Invitation' },
    help: {
      en: 'Goes to your guests when you send the invitations. If they may bring others, you can add “or YES 3 for three people”.',
      fr: 'Envoyée à vos invités quand vous envoyez les invitations. S’ils peuvent venir à plusieurs, vous pouvez ajouter « ou OUI 3 pour trois personnes ».',
    },
    default: {
      en: 'Hi {{name}}, this is {{organization}}. Are you coming to {{event}} on {{day}} at {{time}}? Reply YES or NO, or STOP to opt out.',
      fr: 'Bonjour {{name}}, ici {{organization}}. Serez-vous là pour {{event}}, le {{day}} à {{time}}? Répondez OUI ou NON, ou ARRET pour vous désabonner.',
    },
    firstContact: true,
  }),
  again: message({
    label: { en: 'Asking again', fr: 'Relance' },
    help: { en: 'Goes once to those who have not answered, when you ask them again.', fr: 'Envoyée une fois aux personnes qui n’ont pas répondu, quand vous les relancez.' },
    default: {
      en: 'Hi {{name}}, this is {{organization}} again. Have you decided about {{event}} on {{day}} at {{time}}? Reply YES or NO, or STOP to opt out.',
      fr: 'Bonjour {{name}}, ici {{organization}}. Avez-vous décidé pour {{event}}, le {{day}} à {{time}}? Répondez OUI ou NON, ou ARRET pour vous désabonner.',
    },
    firstContact: true,
  }),
  // Without a name: whoever typed it may be a stranger, writing to this phone. Nor can an owner put one in.
  confirm: { ...message({
    label: { en: 'Confirm a sign-up', fr: 'Confirmer une inscription' },
    help: { en: 'Goes to whoever signs up on the public page. They get nothing more until they reply YES. It can’t have their name in it: anyone can type a name there with someone else’s number. {{limit}} says that places are limited, only when the event has a maximum.', fr: 'Envoyée à la personne qui s’inscrit sur la page publique. Elle ne reçoit rien d’autre avant d’avoir répondu OUI. Son nom ne peut pas y être : n’importe qui peut y taper un nom avec le numéro d’une autre personne. {{limit}} dit que les places sont limitées, seulement quand l’événement a un maximum.' },
    default: {
      en: 'Hi, this is {{organization}}. Did you sign up for {{event}} on {{day}} at {{time}}? Reply YES to confirm {{limit}}, or STOP to opt out.',
      fr: 'Ici {{organization}}. Voulez-vous une place pour {{event}}, le {{day}} à {{time}}? Répondez OUI {{limit}}, ou ARRET pour vous désabonner.',
    },
    firstContact: true,
  }), fillIns: [...FILL_INS.filter(({ name }) => name !== 'name'), { name: 'limit', sample: LIMITED, longest: 20 }] },
  full: message({
    label: { en: 'The event is full', fr: 'Événement complet' },
    help: {
      en: 'Answers someone who signed up on the public page and says yes when there are not enough places left. Their reply is then under “Needs a look”, where you can let them in.',
      fr: 'Répond à la personne qui s’est inscrite sur la page publique et dit oui quand il ne reste plus assez de places. Sa réponse est ensuite sous « À vérifier », où vous pouvez l’accepter.',
    },
    default: {
      en: 'Hi, this is {{organization}}. There are not enough places left at {{event}}, so your place is not confirmed. We are sorry. Questions: {{contact}}',
      fr: 'Bonjour, ici {{organization}}. Il ne reste plus assez de places pour {{event}} : nous ne pouvons pas confirmer votre place. Questions : {{contact}}',
    },
    firstContact: false,
  }),
  thanks: message({
    label: { en: 'Thank you for a yes', fr: 'Merci pour un oui' },
    help: { en: 'Answers a guest who says yes by text, and repeats for how many people.', fr: 'Répond à la personne qui dit oui par texto, et répète pour combien de personnes.' },
    default: {
      en: 'Thank you {{name}}. We are expecting you at {{event}} on {{day}} at {{time}} ({{people}}). If your plans change, reply NO.',
      fr: 'Merci {{name}}. Nous vous attendons pour {{event}}, le {{day}} à {{time}} ({{people}}). Si vos plans changent, répondez NON.',
    },
    firstContact: false,
  }),
  sorry: message({
    label: { en: 'Answer to a no', fr: 'Réponse à un non' },
    help: { en: 'Answers a guest who says no by text.', fr: 'Répond à la personne qui dit non par texto.' },
    default: {
      en: 'Thank you for telling us, {{name}}. We are sorry you cannot come to {{event}}. If your plans change, reply YES.',
      fr: 'Merci de votre réponse, {{name}}. Dommage que vous ne puissiez pas venir pour {{event}}. Si vos plans changent, répondez OUI.',
    },
    firstContact: false,
  }),
  reminder: message({
    label: { en: 'Reminder', fr: 'Rappel' },
    // On a busy day some go out earlier than planned.
    help: { en: 'Goes to those who are coming, before the event. Keep the date in it and leave out “tomorrow”: with many guests, some reminders go out a day or two earlier.', fr: 'Envoyé avant l’événement aux personnes qui viennent. Gardez-y la date, et n’écrivez pas « demain » : s’il y a beaucoup d’invités, des rappels partent un jour ou deux plus tôt.' },
    // The place ends the text, so that no full stop becomes part of a web address.
    default: {
      en: 'Hi {{name}}, {{organization}} is expecting you on {{day}} at {{time}} for {{event}}. If you cannot come, reply NO. Where: {{place}}',
      fr: 'Bonjour {{name}}, ici {{organization}}. Rappel : {{event}}, le {{day}} à {{time}}. Si vous ne venez plus, répondez NON. Lieu : {{place}}',
    },
    firstContact: false,
  }),
  changed: message({
    label: { en: 'The event has changed', fr: 'Changement' },
    help: { en: 'Goes out when you save another day, time or place and choose to tell your guests.', fr: 'Envoyé quand vous enregistrez un autre jour, une autre heure ou un autre lieu et choisissez d’avertir vos invités.' },
    default: {
      en: 'Hi {{name}}, this is {{organization}}. {{event}} is now on {{day}} at {{time}}. If this changes your answer, reply YES or NO. Where: {{place}}',
      fr: 'Bonjour {{name}}, ici {{organization}}. Changement : {{event}}, le {{day}} à {{time}}. Si votre réponse change, répondez OUI ou NON. Lieu : {{place}}',
    },
    firstContact: false,
  }),
  cancelled: message({
    label: { en: 'The event is cancelled', fr: 'Annulation' },
    help: { en: 'Goes out when you call the event off and choose to tell your guests.', fr: 'Envoyé quand vous annulez l’événement et choisissez d’avertir vos invités.' },
    default: {
      en: 'Hi {{name}}, this is {{organization}}. We have to cancel {{event}} on {{day}} at {{time}}. We are sorry.',
      fr: 'Bonjour {{name}}, ici {{organization}}. Nous devons annuler {{event}}, le {{day}} à {{time}}. Toutes nos excuses.',
    },
    firstContact: false,
  }),
} satisfies Record<string, MessageDefinition>;

export type MessageId = keyof typeof MESSAGES;
