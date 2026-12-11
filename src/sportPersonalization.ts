import { getSportSignal } from './sportSignals'
import { describeSport, type CatalogSportId, type Sport, type SportCategory } from './sports'

type Hint = readonly [label: string, example: string]
type CategoryDesign = {
  theme: string
  invite: string
  question: string
  firstPost: string
  place: string
  level: string
  format: string
  focus: Hint
  meeting: Hint
  result: Hint
}

const categories = {
  Rückschlag: {
    theme: 'racket', invite: 'Spielpartner suchen', question: 'Frage zum Spiel stellen', place: 'Plätze & Hallen',
    firstPost: 'Zeig eine Übung für den Aufschlag oder frag nach Tipps fürs Netzspiel.',
    level: 'Spielniveau', format: 'Spielform', focus: ['Spielniveau', 'z. B. Einsteiger willkommen'],
    meeting: ['Platz & Zeit', 'z. B. Halle am Samstag'], result: ['Ergebnis', 'z. B. 2:1 nach Sätzen'],
  },
  Teamsport: {
    theme: 'team', invite: 'Mitspieler suchen', question: 'Frage ans Team stellen', place: 'Spielorte',
    firstPost: 'Teile einen Spielzug, den du mit deinem Team trainierst.',
    level: 'Spielniveau', format: 'Spielform', focus: ['Position oder Rolle', 'z. B. Alle Positionen'],
    meeting: ['Treffpunkt & Zeit', 'z. B. Samstag am Platz'], result: ['Spielstand', 'z. B. 3:2'],
  },
  Kampfsport: {
    theme: 'combat', invite: 'Partnertraining verabreden', question: 'Technikfrage stellen', place: 'Trainingsorte',
    firstPost: 'Frag nach einer Technik, die du im Partnertraining übst.',
    level: 'Erfahrung', format: 'Trainingsform', focus: ['Schwerpunkt', 'z. B. Technik für den Einstieg'],
    meeting: ['Trainingsort & Zeit', 'z. B. Dienstag im Verein'], result: ['Beobachtung', 'z. B. Timing verbessert'],
  },
  Ausdauer: {
    theme: 'endurance', invite: 'Gemeinsam trainieren', question: 'Frage zum Training stellen', place: 'Treffpunkte',
    firstPost: 'Teile eine Strecke, die sich für eine gemeinsame Runde eignet.',
    level: 'Erfahrung', format: 'Einheit', focus: ['Tempo oder Belastung', 'z. B. Lockeres Gesprächstempo'],
    meeting: ['Strecke & Treffpunkt', 'z. B. 6 km ab Parkeingang'], result: ['Zeit oder Tempo', 'z. B. 6:00 min/km'],
  },
  Fitness: {
    theme: 'fitness', invite: 'Trainingspartner suchen', question: 'Übungsfrage stellen', place: 'Studios & Anlagen',
    firstPost: 'Tausch dich über eine Übung oder deinen Trainingsaufbau aus.',
    level: 'Trainingsstand', format: 'Einheit', focus: ['Trainingsschwerpunkt', 'z. B. Grundübungen'],
    meeting: ['Studio & Zeit', 'z. B. Dienstag nach Feierabend'], result: ['Umfang', 'z. B. 3 × 8 Wiederholungen'],
  },
  Wassersport: {
    theme: 'water', invite: 'Session verabreden', question: 'Frage zur Einheit stellen', place: 'Reviere & Anlagen',
    firstPost: 'Teile Tipps für eine Einheit oder zeig, wo du gern trainierst.',
    level: 'Erfahrung', format: 'Disziplin', focus: ['Bedingungen oder Ausrüstung', 'z. B. Eigene Ausrüstung vorhanden'],
    meeting: ['Ort & Zeit', 'z. B. Samstag am Vereinssteg'], result: ['Einheit festhalten', 'z. B. 40 Minuten auf dem Wasser'],
  },
  Outdoor: {
    theme: 'outdoor', invite: 'Gemeinsam raus', question: 'Frage zur Tour stellen', place: 'Spots & Treffpunkte',
    firstPost: 'Zeig einen Spot oder erzähl, wie du ein Projekt angegangen bist.',
    level: 'Erfahrung', format: 'Vorhaben', focus: ['Schwierigkeit', 'z. B. Für den Einstieg'],
    meeting: ['Spot & Dauer', 'z. B. Treffpunkt am Eingang, zwei Stunden'], result: ['Ergebnis', 'z. B. Drei Routen ausprobiert'],
  },
  Wintersport: {
    theme: 'winter', invite: 'Gemeinsam los', question: 'Frage zur Einheit stellen', place: 'Gebiete & Eisbahnen',
    firstPost: 'Teile einen Tipp zur Technik oder berichte von den Bedingungen vor Ort.',
    level: 'Könnensstufe', format: 'Disziplin', focus: ['Könnensstufe', 'z. B. Einsteiger willkommen'],
    meeting: ['Gebiet & Treffpunkt', 'z. B. Am Eingang der Eisbahn'], result: ['Einheit festhalten', 'z. B. Technik auf der Eisbahn'],
  },
  Präzision: {
    theme: 'precision', invite: 'Eine Runde verabreden', question: 'Analysefrage stellen', place: 'Spielorte',
    firstPost: 'Teile eine Spielsituation, die du mit anderen analysieren möchtest.',
    level: 'Spielstärke', format: 'Spielart', focus: ['Spielstärke oder Ziel', 'z. B. Locker üben'],
    meeting: ['Ort oder online', 'z. B. Im Vereinsheim'], result: ['Ergebnis', 'z. B. 3:2'],
  },
  'Weitere Sportarten': {
    theme: 'open', invite: 'Treffen verabreden', question: 'Frage stellen', place: 'Trainingsorte',
    firstPost: 'Teil ein Foto oder erzähl von deinem letzten Training.',
    level: 'Erfahrung', format: 'Format', focus: ['Erfahrung', 'z. B. Offen für Einsteiger'],
    meeting: ['Ort & Zeit', 'z. B. Samstag am Treffpunkt'], result: ['Ergebnis', 'z. B. Was gut lief'],
  },
} as const satisfies Record<SportCategory | 'Weitere Sportarten', CategoryDesign>

const formats: Record<CatalogSportId, string> = {
  tennis: 'Einzel|Doppel', padel: 'Doppel|Techniktraining', badminton: 'Einzel|Doppel|Mixed',
  tischtennis: 'Einzel|Doppel|Rundlauf', squash: 'Einzel|Längenspiel', pickleball: 'Doppel|Einzel',
  racquetball: 'Einzel|Doppel', speedminton: 'Einzel|Doppel',
  fussball: 'Kleinfeld|Großfeld|Halle', basketball: '3×3|5 gegen 5|Wurftraining',
  volleyball: '6 gegen 6|Annahmetraining', beachvolleyball: '2 gegen 2|Sideout-Training',
  handball: 'Mannschaftstraining|Kleingruppe|Spiel', rugby: 'Rugby Union|Sevens|Touch',
  football: 'Positionstraining|Teamtraining|Scrimmage', 'flag-football': 'Route Running|5 gegen 5',
  eishockey: 'Freizeithockey|Lauftraining|Scrimmage', hockey: 'Feld|Halle|Kurze Ecken',
  floorball: 'Kleinfeld|Großfeld', lacrosse: 'Field|Box|Sixes', baseball: 'Batting Practice|Fielding|Spiel',
  softball: 'Fastpitch|Slowpitch|Schlagtraining', cricket: 'Net Session|T20|Training',
  ultimate: 'Pickup|Halle|Outdoor', netball: '7 gegen 7|Passspiel|Wurftraining',
  korfball: 'Mixed-Team|Wurftraining', futsal: '5 gegen 5|Rotationstraining', dodgeball: 'Freizeitspiel|Teamtraining',
  rollhockey: 'Teamtraining|Spiel', 'rollstuhl-basketball': 'Teamtraining|Chair Skills|Spiel', goalball: '3 gegen 3|Wurftraining',
  bjj: 'Gi|No-Gi', judo: 'Uchi-komi|Randori|Kata', karate: 'Kihon|Kata|Kumite',
  boxen: 'Pratzen|Sandsack|Sparring', kickboxen: 'Pratzen|Technik|Sparring', 'muay-thai': 'Pratzen|Clinch|Sparring',
  ringen: 'Freistil|Griechisch-römisch|Technik', mma: 'Techniktraining|Grappling|Sparring',
  taekwondo: 'Formen|Pratzen|Wettkampftraining', aikido: 'Ukemi|Partnerübungen', fechten: 'Florett|Degen|Säbel',
  capoeira: 'Roda|Bewegung|Musik', 'krav-maga': 'Grundübungen|Partnertraining',
  sambo: 'Sport-Sambo|Techniktraining', kendo: 'Suburi|Kihon|Keiko', 'kung-fu': 'Formen|Partnerübungen',
  sumo: 'Grundübungen|Ringtraining', 'ju-jutsu': 'Technik|Prüfungsvorbereitung|Randori',
  laufen: 'Locker|Intervalle|Langer Lauf', radfahren: 'Rennradausfahrt|Gravel|Rolle',
  mountainbike: 'Trail|Cross-Country|Pumptrack', triathlon: 'Schwimmen|Rad|Lauf|Koppeltraining',
  leichtathletik: 'Sprint|Mittelstrecke|Sprung|Wurf', wandern: 'Tagestour|Feierabendrunde',
  'nordic-walking': 'Technikrunde|Ausdauerrunde', orientierungslauf: 'Sprint-OL|Wald-OL|Kartenübung',
  duathlon: 'Lauf|Rad|Koppeltraining', trailrunning: 'Flowtrail|Berglauf|Techniklauf', 'radsport-bahn': 'Sprint|Ausdauer|Bahntraining',
  krafttraining: 'Oberkörper|Unterkörper|Ganzkörper', crossfit: 'WOD|Skill|Open Gym', calisthenics: 'Basics|Skills|Kraft',
  powerlifting: 'Kniebeuge|Bankdrücken|Kreuzheben', gewichtheben: 'Reißen|Stoßen|Technik',
  bodybuilding: 'Push|Pull|Beine', yoga: 'Hatha|Vinyasa|Yin', pilates: 'Matte|Reformer',
  hyrox: 'Lauf|Stationen|Simulation', turnen: 'Boden|Geräteturnen|Kraft', 'rhythmische-gymnastik': 'Ball|Band|Reifen|Keulen',
  parkour: 'Basics|Landungen|Lines', trampolin: 'Grundsprünge|Übung', tanzen: 'Technik|Choreografie|Social Dance',
  breaking: 'Toprock|Footwork|Cypher', cheerleading: 'Motions|Stunts|Routine', seilspringen: 'Basics|Speed|Freestyle',
  schwimmen: 'Bahntraining|Freiwasser|Technik', rudern: 'Skull|Riemen|Ergometer', kanu: 'Canadier|Wandertour|Technik',
  kajak: 'Tour|Wildwasser|Slalom', segeln: 'Jolle|Kielboot|Manöver', surfen: 'Longboard|Shortboard|Einsteiger-Session',
  windsurfen: 'Grundkurs|Freeride|Manöver', kitesurfen: 'Grundkurs|Freeride|Foil', sup: 'Tour|Technik|Fitness',
  wasserball: 'Passspiel|Teamtraining|Spiel', tauchen: 'Vereinstraining|Tauchgang', wasserspringen: 'Brett|Turm|Technik',
  wakeboard: 'Seilbahn|Boot|Einsteiger-Session', freitauchen: 'Pooltraining|Freiwassertraining',
  klettern: 'Toprope|Vorstieg|Technik', bouldern: 'Halle|Fels|Technik', golf: 'Driving Range|9 Loch|18 Loch',
  'disc-golf': 'Putting|Übungsrunde|Turnierrunde', skateboard: 'Street|Park|Flatground',
  'inline-skaten': 'Fitness|Speed|Slalom', bmx: 'Race|Park|Flatland', reiten: 'Dressur|Springen|Ausritt',
  bogenschiessen: 'Halle|Platz|Parcours', polo: 'Training|Chukka', 'beach-soccer': 'Freizeitspiel|Technik|Teamtraining',
  'sepak-takraw': 'Regu|Doppel|Technik',
  ski: 'Piste|Technik|Training', snowboard: 'Piste|Park|Technik', skilanglauf: 'Klassisch|Skating',
  biathlon: 'Ski|Rollski|Vereinstraining', eiskunstlauf: 'Einzellauf|Eistanz|Technik', eisschnelllauf: 'Langbahn|Shorttrack|Technik',
  curling: 'Viererteam|Mixed Doubles|Draw-Training', skispringen: 'Schanzentraining|Imitation|Athletik',
  rodeln: 'Naturbahn|Kunstbahn|Starttraining', eisklettern: 'Eisroute|Mixed|Technik',
  billard: '8-Ball|9-Ball|Snooker|Karambolage', darts: '501|Cricket|Doppeltraining', bowling: 'Training|Liga|Freizeitspiel',
  boule: 'Tête-à-tête|Doublette|Triplette', schach: 'Blitz|Schnellschach|Klassisch|Analyse',
  simracing: 'Training|Qualifying|Rennen', esports: 'Ranked|Scrim|Casual',
}

type Special = Partial<Omit<CategoryDesign, 'theme'>> & { online?: boolean }

const special: Partial<Record<CatalogSportId, Special>> = {
  tennis: { level: 'LK', focus: ['Spielniveau oder LK', 'z. B. LK 22 und lockeres Doppel'], result: ['Ergebnis', 'z. B. 6:4, 7:5'] },
  padel: { invite: 'Padel-Doppel verabreden', question: 'Frage zum Doppel stellen' },
  badminton: { invite: 'Badmintonrunde verabreden' },
  tischtennis: { invite: 'Tischtennisrunde verabreden', meeting: ['Platte & Zeit', 'z. B. Samstag an der Parkplatte'] },
  squash: { invite: 'Squashmatch verabreden' },
  pickleball: { invite: 'Pickleball-Doppel verabreden' },
  fussball: { invite: 'Mitkickrunde organisieren', focus: ['Position oder Rolle', 'z. B. Torwart gesucht'], place: 'Fußballplätze' },
  basketball: { invite: 'Pick-up-Game organisieren', place: 'Basketballplätze' },
  volleyball: { invite: 'Hallenrunde organisieren', focus: ['Position oder Rolle', 'z. B. Zuspiel gesucht'] },
  beachvolleyball: { invite: 'Beach-Doppel verabreden', meeting: ['Feld & Zeit', 'z. B. Sandplatz am Sonntag'] },
  eishockey: { invite: 'Eishockeyrunde organisieren', place: 'Eishallen', meeting: ['Eishalle & Eiszeit', 'z. B. Freitagabend in der Halle'] },
  goalball: { focus: ['Rolle und Zugang', 'z. B. Training für Einsteiger und Wege zur Halle'] },
  bjj: { invite: 'BJJ-Training verabreden', place: 'BJJ-Gyms', level: 'Gürtel', focus: ['Technik', 'z. B. Guard Passing'] },
  judo: { invite: 'Randori verabreden', level: 'Gürtel' },
  karate: { invite: 'Dojo-Training verabreden', level: 'Gürtel' },
  taekwondo: { level: 'Gürtel' },
  'ju-jutsu': { level: 'Gürtel' },
  boxen: { invite: 'Boxtraining verabreden', focus: ['Kontaktgrad', 'z. B. Ohne Kontakt oder leichtes Sparring'], place: 'Boxgyms' },
  kickboxen: { focus: ['Kontaktgrad', 'z. B. Technik ohne Kontakt'] },
  'muay-thai': { focus: ['Trainingsschwerpunkt', 'z. B. Pratzen oder Clinch'] },
  fechten: { invite: 'Fechttraining verabreden', format: 'Waffe', result: ['Trefferstand', 'z. B. 5:3'] },
  laufen: { invite: 'Gemeinsamen Lauf planen', question: 'Frage zum Laufen stellen', focus: ['Pace', 'z. B. 6:00 min/km'] },
  radfahren: { invite: 'Ausfahrt verabreden', focus: ['Tempo oder Distanz', 'z. B. 25 km/h oder 50 km'], result: ['Distanz & Höhenmeter', 'z. B. 50 km, 240 hm'] },
  mountainbike: { invite: 'Trailrunde verabreden', meeting: ['Trail & Treffpunkt', 'z. B. Am Einstieg, Sonntagvormittag'] },
  wandern: { invite: 'Wanderung verabreden', focus: ['Distanz & Höhenmeter', 'z. B. 12 km, 280 hm'], meeting: ['Start & Dauer', 'z. B. Bahnhof, vier Stunden'] },
  orientierungslauf: { question: 'Routenwahl besprechen', focus: ['Karte oder Posten', 'z. B. Routenwahl zu Posten 6'] },
  krafttraining: { invite: 'Studioeinheit verabreden', focus: ['Übungen', 'z. B. Kniebeuge und Rudern'], result: ['Sätze, Wdh. & Gewicht', 'z. B. 3 × 8 bei 40 kg'] },
  yoga: { invite: 'Yogaeinheit verabreden', place: 'Yogastudios', focus: ['Stil oder Asanas', 'z. B. Ruhige Hatha-Einheit'], result: ['Übungsdauer', 'z. B. 40 Minuten'] },
  crossfit: { invite: 'WOD verabreden', result: ['Runden oder Zeit', 'z. B. 4 Runden in 12 Minuten'] },
  tanzen: { invite: 'Tanzprobe verabreden', focus: ['Stil oder Schrittfolge', 'z. B. Salsa-Grundschritte'] },
  schwimmen: { invite: 'Schwimmeinheit verabreden', place: 'Schwimmbäder', focus: ['Bahnen oder Distanz', 'z. B. 10 × 100 m'], meeting: ['Bad & Zeit', 'z. B. Samstag im Stadtbad'], result: ['Pace pro 100 m', 'z. B. 2:15 min'], firstPost: 'Teile eine Serie oder frag nach Tipps für deine Schwimmtechnik.' },
  rudern: { invite: 'Rudereinheit verabreden', focus: ['Bootsklasse oder Schlagzahl', 'z. B. Doppelzweier'], result: ['Pace oder Schlagzahl', 'z. B. 20 Schläge/min'] },
  surfen: { invite: 'Surf-Session verabreden', question: 'Frage zum Surfspot stellen', focus: ['Swell & Wind', 'z. B. Nur bei passenden Bedingungen'], meeting: ['Surfspot & Zeit', 'z. B. Vormittags am vereinbarten Strandabschnitt'] },
  segeln: { invite: 'Segelrunde verabreden', focus: ['Boot oder Manöver', 'z. B. Jolle, Wendentraining'], meeting: ['Revier & Steg', 'z. B. Am Vereinssteg'] },
  sup: { invite: 'SUP-Tour verabreden', focus: ['Route & Ausrüstung', 'z. B. Rundtour, eigenes Board'] },
  klettern: { invite: 'Kletterpartner suchen', place: 'Kletterhallen', focus: ['Grad oder Route', 'z. B. UIAA 5'], result: ['Route oder Grad', 'z. B. UIAA 6 im Vorstieg'] },
  bouldern: { invite: 'Boulder-Session verabreden', place: 'Boulderhallen', focus: ['Grad oder Projekt', 'z. B. Fontainebleau 5A'], result: ['Versuche oder Tops', 'z. B. Zwei Tops im dritten Versuch'], firstPost: 'Zeig dein Projekt oder frag, wie andere einen schwierigen Zug lösen.' },
  golf: { invite: 'Golfrunde verabreden', place: 'Golfplätze', focus: ['Handicap oder Ziel', 'z. B. Einsteiger willkommen'], result: ['Score', 'z. B. 46 Schläge auf 9 Loch'] },
  skateboard: { invite: 'Skate-Session verabreden', place: 'Skatespots', focus: ['Line oder Trick', 'z. B. Ollies am Flatground'] },
  ski: { invite: 'Skitag verabreden', focus: ['Piste und Könnensstufe', 'z. B. Blaue Pisten, Einsteiger'] },
  snowboard: { invite: 'Snowboardtag verabreden' },
  skilanglauf: { invite: 'Loipenrunde verabreden', meeting: ['Loipe & Einstieg', 'z. B. Am Loipeneinstieg'], result: ['Distanz & Stil', 'z. B. 10 km Klassisch'] },
  curling: { invite: 'Curlingrunde verabreden', result: ['Ends oder Punkte', 'z. B. 6:4 nach acht Ends'] },
  schach: { invite: 'Schachpartie verabreden', question: 'Stellung zur Analyse teilen', format: 'Bedenkzeit', focus: ['Spielstärke oder Zeitkontrolle', 'z. B. 10+5'], result: ['Ergebnis oder Stellung', 'z. B. ½:½'], firstPost: 'Teile eine knifflige Stellung oder frag nach Ideen fürs Endspiel.' },
  darts: { invite: 'Dartsrunde verabreden', result: ['Legs oder Average', 'z. B. 3:2 Legs'] },
  simracing: { invite: 'Rennen verabreden', question: 'Setup-Frage stellen', focus: ['Strecke & Klasse', 'z. B. Spa im GT3'], meeting: ['Plattform & Uhrzeit', 'z. B. ACC, Samstag 20 Uhr'], result: ['Rundenzeit', 'z. B. 2:19.430'], firstPost: 'Vergleiche Bremspunkte oder frag nach Tipps für dein Setup.', online: true },
  esports: { invite: 'Scrim oder Match verabreden', focus: ['Spiel & Rolle', 'z. B. Valorant, Support'], meeting: ['Plattform & Uhrzeit', 'z. B. Samstag 19 Uhr'], result: ['Match-Ergebnis', 'z. B. 2:1 Maps'], online: true },
}

export function getSportPresentation(sport: Sport) {
  const { category, label } = describeSport(sport)
  const group = Object.hasOwn(categories, category)
    ? categories[category as keyof typeof categories] : categories['Weitere Sportarten']
  const id = sport as CatalogSportId
  return {
    ...group,
    ...(Object.hasOwn(special, sport) ? special[id] : undefined),
    label,
    formats: (Object.hasOwn(formats, sport) ? formats[id] : 'Training|Treffen').split('|'),
    signature: getSportSignal(sport)?.replace(/\.$/, ''),
  }
}

export const coreSportLevels = ['Anfänger', 'Intermediate', 'Fortgeschritten']
const rankLabels: Record<string, { label: string; options: string[] }> = {
  tennis: { label: 'Leistungsklasse (LK)', options: Array.from({ length: 25 }, (_, index) => `LK ${index + 1}`) },
  bjj: { label: 'Gürtelgrad', options: ['Weißgurt', 'Blaugurt', 'Lilagurt', 'Braungurt', 'Schwarzgurt'] },
}

export function sportRank(sport: Sport) {
  return Object.hasOwn(rankLabels, sport) ? rankLabels[sport] : undefined
}
