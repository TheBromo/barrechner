import type { Payment } from "./sales-outbox";

/** Every text that the team of a bar sees in the calculator. */
export type CalculatorTexts = {
  /** Language of the texts for screen readers and the browser. */
  lang: string;
  /** Description of the page, for example in search results. */
  description: (bar: string) => string;
  categories: string;
  offline: string;
  /** Labels of the buttons next to a drink. `label` is its name and size. */
  add: (label: string, price: string) => string;
  more: (label: string) => string;
  less: (label: string) => string;
  /** Shown while the order is empty. */
  empty: string;
  drinks: (count: number) => string;
  paid: Record<Payment, string>;
  /** Follows after `paid`. */
  nextGuest: string;
  undo: string;
  back: string;
  close: string;
  bill: string;
  backToMenu: string;
  guestGives: string;
  missing: string;
  exact: string;
  giveBack: string;
  addCash: (amount: string) => string;
  received: string;
  otherAmount: string;
  clearAmount: string;
  showTwint: string;
  payWithTwint: string;
  twintInstruction: string;
  twintQuestion: string;
  info: string;
  privacy: string;
  newPrices: { title: string; text: string; confirm: string };
  feedback: {
    open: string;
    question: string;
    replyHint: string;
    send: string;
    sending: string;
    cancel: string;
    thanks: string;
    connectionError: string;
    /** Replaces the messages of the server, which are in German. Missing if the team reads German. */
    failed?: string;
  };
};

/** The wording of a bar whose owner has not chosen another one. */
export const STANDARD_TEXTS: CalculatorTexts = {
  lang: "de-CH",
  description: (bar) => `Preisrechner für ${bar}`,
  categories: "Kategorien",
  offline: "Kein Internet. Rechnen geht trotzdem.",
  add: (label, price) => `${label} dazu, ${price}`,
  more: (label) => `${label} mehr`,
  less: (label) => `${label} weniger`,
  empty: "Tippe auf ein Getränk",
  drinks: (count) => (count === 1 ? "1 Getränk" : `${count} Getränke`),
  paid: { cash: "Bar bezahlt", card: "Mit Karte bezahlt", twint: "Mit TWINT bezahlt" },
  nextGuest: "Nächster Gast.",
  undo: "Zurückholen",
  back: "Zurück",
  close: "Schliessen",
  bill: "Rechnung",
  backToMenu: "Noch etwas dazu",
  guestGives: "Der Gast gibt",
  missing: "Es fehlen noch",
  exact: "Passt genau",
  giveBack: "Zurückgeben",
  addCash: (amount) => `${amount} Franken dazu`,
  received: "Erhaltener Betrag",
  otherAmount: "Anderer Betrag",
  clearAmount: "Betrag löschen",
  showTwint: "TWINT-Code zeigen",
  payWithTwint: "Mit TWINT bezahlen",
  twintInstruction: "Code scannen und Betrag eingeben",
  twintQuestion: "Zeigt das Handy des Gasts die Zahlung und den richtigen Betrag?",
  info: "Wir werten aus, wie der Rechner genutzt wird, um ihn zu verbessern. Wer die Bar betreibt, sieht die Verkäufe.",
  privacy: "Datenschutz",
  newPrices: { title: "Es gibt neue Preise", text: "Die Bestellung ist jetzt leer. Bitte nochmals eintippen:", confirm: "Verstanden" },
  feedback: {
    open: "Feedback geben",
    question: "Was fehlt, stört oder gefällt dir?",
    replyHint: "Möchtest du eine Antwort? Dann schreib deine E-Mail-Adresse dazu.",
    send: "Senden",
    sending: "Wird gesendet…",
    cancel: "Abbrechen",
    thanks: "Danke! Dein Feedback ist angekommen.",
    connectionError: "Keine Verbindung. Bitte versuche es erneut.",
  },
};

/** Wordings that an owner can choose instead of the standard one. */
export const WORDINGS = ["volksfest", "dorffest", "romandie", "ticino"] as const;
export type Wording = (typeof WORDINGS)[number];

const TEXTS: Record<Wording, CalculatorTexts> = {
  /** A Volksfest in Germany. */
  volksfest: {
    ...STANDARD_TEXTS,
    lang: "de-DE",
    offline: "Kein Netz auf dem Festplatz. Rechnen geht trotzdem.",
    empty: "Was darf’s sein? Getränk antippen",
    nextGuest: "Prost! Der Nächste, bitte!",
    close: "Schließen",
    bill: "Zeche",
    backToMenu: "Noch was dazu",
    missing: "Da fehlen noch",
    exact: "Passt!",
    giveBack: "Rausgeben",
  },
  /** A village festival in German-speaking Switzerland. Longer texts stay in standard German, because dialect is hard to read. */
  dorffest: {
    ...STANDARD_TEXTS,
    lang: "gsw-CH",
    categories: "Kategorie",
    offline: "Keis Netz ufem Festplatz. Rächne gaht trotzdem.",
    add: (label, price) => `${label} derzue, ${price}`,
    more: (label) => `${label} meh`,
    empty: "Was dörfs si? Getränk aatippe",
    drinks: (count) => `${count} Getränk`,
    paid: { cash: "Bar zahlt", card: "Mit Charte zahlt", twint: "Mit TWINT zahlt" },
    nextGuest: "Merci! De Nächscht, bitte!",
    undo: "Zrugghole",
    back: "Zrugg",
    close: "Zuemache",
    bill: "Rächnig",
    backToMenu: "No öppis derzue",
    guestGives: "De Gast git",
    missing: "Es fehlt no",
    exact: "Passt gnau",
    giveBack: "Usegäld",
    addCash: (amount) => `${amount} Franke derzue`,
    received: "Betrag vom Gast",
    otherAmount: "Andere Betrag",
    clearAmount: "Betrag lösche",
    showTwint: "TWINT-Code zeige",
    payWithTwint: "Mit TWINT zahle",
    twintInstruction: "Code scanne und Betrag iigäh",
    twintQuestion: "Zeigt s Handy vom Gast d Zahlig und de richtig Betrag?",
    newPrices: { title: "Es git neui Priise", text: "D Bstellig isch jetzt läär. Bitte nomal iitippe:", confirm: "Verstande" },
  },
  /** A fête villageoise in French-speaking Switzerland. There, "cantine" is the festival tent. */
  romandie: {
    lang: "fr-CH",
    description: (bar) => `Calculateur de prix pour ${bar}`,
    categories: "Catégories",
    offline: "Pas de réseau sous la cantine. Le calcul marche quand même.",
    add: (label, price) => `Ajouter ${label}, ${price}`,
    more: (label) => `${label} en plus`,
    less: (label) => `${label} en moins`,
    empty: "On sert quoi? Touche une boisson",
    drinks: (count) => (count === 1 ? "1 boisson" : `${count} boissons`),
    paid: { cash: "Payé cash", card: "Payé par carte", twint: "Payé avec TWINT" },
    nextGuest: "Santé! Au suivant!",
    undo: "Reprendre",
    back: "Retour",
    close: "Fermer",
    bill: "Addition",
    backToMenu: "Remettre une tournée",
    guestGives: "Le client donne",
    missing: "Il manque encore",
    exact: "Le compte est bon",
    giveBack: "À rendre",
    addCash: (amount) => `Ajouter ${amount} francs`,
    received: "Montant reçu",
    otherAmount: "Autre montant",
    clearAmount: "Effacer le montant",
    showTwint: "Montrer le code TWINT",
    payWithTwint: "Payer avec TWINT",
    twintInstruction: "Scanner le code et saisir le montant",
    twintQuestion: "Le téléphone du client affiche-t-il le paiement et le bon montant?",
    info: "Nous analysons l’utilisation du calculateur pour l’améliorer. Les responsables du bar voient les ventes.",
    privacy: "Protection des données (en allemand)",
    newPrices: { title: "Il y a de nouveaux prix", text: "La commande est maintenant vide. Saisis-la à nouveau:", confirm: "Compris" },
    feedback: {
      open: "Donner un avis",
      question: "Qu’est-ce qui te manque, te dérange ou te plaît?",
      replyHint: "Tu aimerais une réponse? Alors ajoute ton adresse e-mail.",
      send: "Envoyer",
      sending: "Envoi en cours…",
      cancel: "Annuler",
      thanks: "Merci! Ton avis est bien arrivé.",
      connectionError: "Pas de connexion. Essaie encore une fois.",
      failed: "Ton avis n’a pas pu être envoyé. Essaie encore une fois plus tard.",
    },
  },
  /** A festa di paese in Ticino. */
  ticino: {
    lang: "it-CH",
    description: (bar) => `Calcolatore dei prezzi per ${bar}`,
    categories: "Categorie",
    offline: "Niente rete alla festa. Il calcolo funziona lo stesso.",
    add: (label, price) => `Aggiungi ${label}, ${price}`,
    more: (label) => `${label} in più`,
    less: (label) => `${label} in meno`,
    empty: "Cosa prendete? Tocca una bevanda",
    drinks: (count) => (count === 1 ? "1 bevanda" : `${count} bevande`),
    paid: { cash: "Pagato in contanti", card: "Pagato con carta", twint: "Pagato con TWINT" },
    nextGuest: "Salute! Avanti il prossimo!",
    undo: "Riprendi",
    back: "Indietro",
    close: "Chiudi",
    bill: "Conto",
    backToMenu: "Ancora un giro",
    guestGives: "Il cliente dà",
    missing: "Mancano ancora",
    exact: "Conto giusto",
    giveBack: "Resto",
    addCash: (amount) => `Aggiungi ${amount} franchi`,
    received: "Importo ricevuto",
    otherAmount: "Altro importo",
    clearAmount: "Cancella l’importo",
    showTwint: "Mostra il codice TWINT",
    payWithTwint: "Pagare con TWINT",
    twintInstruction: "Scansiona il codice e inserisci l’importo",
    twintQuestion: "Il telefono del cliente mostra il pagamento e l’importo giusto?",
    info: "Analizziamo come viene usato il calcolatore per migliorarlo. Chi gestisce il bar vede le vendite.",
    privacy: "Protezione dei dati (in tedesco)",
    newPrices: { title: "Ci sono prezzi nuovi", text: "L’ordinazione ora è vuota. Inseriscila di nuovo:", confirm: "Capito" },
    feedback: {
      open: "Lascia un commento",
      question: "Cosa ti manca, ti disturba o ti piace?",
      replyHint: "Vuoi una risposta? Allora aggiungi il tuo indirizzo e-mail.",
      send: "Invia",
      sending: "Invio in corso…",
      cancel: "Annulla",
      thanks: "Grazie! Il tuo commento è arrivato.",
      connectionError: "Nessuna connessione. Riprova.",
      failed: "Non è stato possibile inviare il commento. Riprova più tardi.",
    },
  },
};

/** Returns the texts of a bar. Without a choice, these are the standard ones. */
export function calculatorTexts(wording?: Wording): CalculatorTexts {
  return wording ? TEXTS[wording] : STANDARD_TEXTS;
}
