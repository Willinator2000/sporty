import { describeSport, type Sport } from './sports'
import { getSportSignal } from './sportSignals'

export type WorldAction = 'feed' | 'matches' | 'training' | 'bookings' | 'lessons' | 'clubs' | 'events' | 'rankings' | 'market' | 'profile'

export type WorldLink = { label: string; detail: string; action: WorldAction }

export type SportWorldConfig = {
  id: string
  title: string
  eyebrow: string
  tagline: string
  tone: 'clay' | 'mat' | 'track' | 'field' | 'court' | 'water' | 'ice' | 'studio' | 'outdoor'
  photo?: string
  layout: 'club' | 'academy' | 'field' | 'studio'
  primary: WorldLink
  links: WorldLink[]
  spotlight: { label: string; title: string; detail: string; action: WorldAction }
  nav: { home: string; matches: string; discover: string; profile: string }
  levelLabel: string
}

type WorldDraft = Omit<SportWorldConfig, 'id' | 'title'>

function link(action: WorldAction, label: string, detail: string): WorldLink {
  return { action, label, detail }
}

const featured: Record<'tennis' | 'bjj', WorldDraft> = {
  tennis: {
    eyebrow: 'Einzel, Doppel & Verein',
    tagline: 'Finde Tennisplätze, ein Match auf deinem Niveau und Ergebnisse aus deiner Tennis-Community.',
    tone: 'clay',
    photo: '/images/tennis-hero.webp',
    layout: 'club',
    primary: link('bookings', 'Tennisplatz finden', 'Hallen- und Außenplätze · Buchung beim Anbieter'),
    links: [
      link('lessons', 'Hallentraining finden', 'Tennis mit Trainer · Termine und Gästepreise in Berlin'),
      link('matches', 'Einzel & Doppel', 'Spielpartner nach Format und Leistungsklasse finden'),
      link('clubs', 'Verein & Mannschaft', 'Vereine und Mannschaftstraining in deiner Nähe entdecken'),
      link('rankings', 'Bestenlisten', 'ATP, WTA und Berlin-Brandenburg'),
      link('market', 'Schläger & Ausrüstung', 'Gebrauchte Ausrüstung und Händler entdecken'),
      link('training', 'Tennistraining planen', 'Aufschlag, Return und Matchtermine festhalten'),
    ],
    spotlight: {
      label: 'Demo-Turnier', title: 'Berlin City Open', detail: 'Einzel auf Sand · Spielplan, Spielstand und Beispielclip', action: 'events',
    },
    nav: { home: 'Tennis', matches: 'Matches', discover: 'Plätze', profile: 'Profil' },
    levelLabel: 'Spielniveau oder LK ergänzen',
  },
  bjj: {
    eyebrow: 'Gi, No-Gi & Open Mats',
    tagline: 'Finde eine Matte für deine nächste Runde, lerne Leute aus anderen Gyms kennen und halte deinen Gürtelgrad fest.',
    tone: 'mat',
    photo: '/images/bjj-hero.webp',
    layout: 'academy',
    primary: link('matches', 'Open Mat finden', 'Trainingspartner und offene Runden für Gi oder No-Gi finden'),
    links: [
      link('clubs', 'Gyms & Academies', 'Finde Gyms mit Gruppentraining für verschiedene Gürtelgrade'),
      link('feed', 'Von der Matte', 'Technikfragen, Clips und Einladungen aus der BJJ-Community'),
      link('market', 'Gi & Ausrüstung', 'Gis, Gürtel und Gesuche im Marktplatz'),
      link('rankings', 'Bestenlisten', 'IBJJF-Ranglisten für Gi und No-Gi'),
      link('training', 'Runden festhalten', 'Techniktraining, Sparring und Wettkämpfe eintragen'),
    ],
    spotlight: {
      label: 'Demo-Turnier', title: 'Berlin Mat Series', detail: 'No-Gi · Begegnungen, Punkte und Beispielclip', action: 'events',
    },
    nav: { home: 'BJJ', matches: 'Open Mats', discover: 'Gyms', profile: 'Profil' },
    levelLabel: 'Niveau oder Gürtel ergänzen',
  },
}

const community: Record<string, WorldDraft> = {
  padel: {
    eyebrow: 'Doppel & Glaswände', tagline: 'Verabrede ein Doppel und tausche dich über Banden, Lobs und dein Spielniveau aus.',
    tone: 'court', layout: 'club', primary: link('matches', 'Doppelrunde finden', 'Tausche Zeit und Spielstärke mit deiner Runde ab'),
    links: [link('feed', 'Rund ums Glas', 'Bandeja, Lob und Position am Netz'), link('training', 'Doppeltermine', 'Runden und Einheiten eintragen'), link('profile', 'Padel-Niveau', 'Spielerfahrung für andere sichtbar machen')],
    spotlight: { label: 'Für deine nächste Runde', title: 'Noch ein Platz im Doppel?', detail: 'Frag nach einer passenden Runde oder verabrede selbst eine.', action: 'matches' },
    nav: { home: 'Padel', matches: 'Doppel', discover: 'Courts', profile: 'Profil' }, levelLabel: 'Padel-Niveau ergänzen',
  },
  fussball: {
    eyebrow: 'Platz, Team & Spieltag', tagline: 'Vom Bolzplatz bis zur Mannschaft. Finde Leute für deine nächste Runde und halte Spieltage fest.',
    tone: 'field', layout: 'field', primary: link('matches', 'Mitkickrunde finden', 'Verabrede Kleinfeld, Halle oder Großfeld'),
    links: [link('feed', 'Von der Seitenlinie', 'Spielszenen, Mannschaftsfragen und Mitspieler suchen'), link('training', 'Spieltag planen', 'Trainingszeiten und Spiele im Kalender'), link('profile', 'Spielerprofil', 'Deine Erfahrung im Fußballprofil')],
    spotlight: { label: 'Mitspielen', title: 'Kleinfeldrunde organisieren', detail: 'Treffpunkt, Uhrzeit und gewünschte Teamgröße in der Einladung nennen.', action: 'matches' },
    nav: { home: 'Fußball', matches: 'Mitkicken', discover: 'Plätze', profile: 'Profil' }, levelLabel: 'Spielniveau ergänzen',
  },
  laufen: {
    eyebrow: 'Straße, Bahn & Trail', tagline: 'Finde eine Laufgruppe für dein Tempo und halte deine nächsten Einheiten fest.',
    tone: 'track', layout: 'field', primary: link('matches', 'Laufgruppe finden', 'Distanz, Zieltempo und Treffpunkt absprechen'),
    links: [link('feed', 'Laufberichte', 'Streckenideen, Gruppen und Erfahrungen'), link('training', 'Laufwoche planen', 'Intervalle, lockere Läufe und lange Läufe eintragen'), link('profile', 'Laufprofil', 'Deine Erfahrung und Ziele festhalten')],
    spotlight: { label: 'Dein Laufplan', title: 'Der nächste lange Lauf', detail: 'Eine Einheit mit Strecke, Dauer und Begleitung vormerken.', action: 'training' },
    nav: { home: 'Laufen', matches: 'Laufgruppen', discover: 'Treffpunkte', profile: 'Profil' }, levelLabel: 'Lauferfahrung ergänzen',
  },
  krafttraining: {
    eyebrow: 'Studio, Langhantel & Technik', tagline: 'Verabrede eine gemeinsame Einheit, teile Technikfragen und behalte deine Studiotermine im Blick.',
    tone: 'studio', layout: 'studio', primary: link('matches', 'Trainingspartner finden', 'Trainiere mit jemandem, dessen Zeit und Erfahrung zu dir passen'),
    links: [link('feed', 'Technik & Austausch', 'Fragen zu Übungen, Ausführung und Equipment'), link('training', 'Einheiten festhalten', 'Übungen, Sätze und Wiederholungen in den Notizen festhalten'), link('profile', 'Trainingsstand', 'Erfahrung und Ziele im Profil ergänzen')],
    spotlight: { label: 'Dein Trainingslog', title: 'Nächste Langhanteleinheit', detail: 'Plane die Einheit und halte deine Übungen und Sätze in den Notizen fest.', action: 'training' },
    nav: { home: 'Kraft', matches: 'Partner', discover: 'Studios', profile: 'Profil' }, levelLabel: 'Trainingserfahrung ergänzen',
  },
  basketball: {
    eyebrow: 'Freiplatz, Halle & 3×3', tagline: 'Finde Leute für ein Pick-up-Game und teile Highlights von deinem Court.',
    tone: 'court', layout: 'field', primary: link('matches', 'Pick-up-Game finden', 'Verabrede eine Runde für 3×3 oder 5 gegen 5'),
    links: [link('feed', 'Vom Court', 'Clips, Spielerfragen und Rundeneinladungen'), link('training', 'Courtzeit planen', 'Wurftraining oder Spieltag eintragen'), link('profile', 'Spielerprofil', 'Erfahrung für Mitspieler sichtbar machen')],
    spotlight: { label: 'Mitspielen', title: '3×3 am Freiplatz', detail: 'Frag in einer Einladung nach Mitspielern und nenne die Spielzeit.', action: 'matches' },
    nav: { home: 'Basketball', matches: 'Pick-up', discover: 'Courts', profile: 'Profil' }, levelLabel: 'Spielniveau ergänzen',
  },
  schwimmen: {
    eyebrow: 'Bahn, Technik & Freiwasser', tagline: 'Verabrede eine Schwimmeinheit und halte Bahnen, Serien oder Freiwassertermine fest.',
    tone: 'water', layout: 'studio', primary: link('matches', 'Schwimmgruppe finden', 'Treffpunkt, Strecke und Schwimmniveau besprechen'),
    links: [link('feed', 'Aus dem Becken', 'Technikfragen, Schwimmlagen und Erfahrungen'), link('training', 'Bahntraining planen', 'Serien, Länge und Dauer notieren'), link('profile', 'Schwimmprofil', 'Deine Schwimmerfahrung ergänzen')],
    spotlight: { label: 'Dein Schwimmplan', title: 'Technikserie auf der Bahn', detail: 'Halte Schwimmstil, Wiederholungen und Trainingsdauer fest.', action: 'training' },
    nav: { home: 'Schwimmen', matches: 'Gruppen', discover: 'Bäder', profile: 'Profil' }, levelLabel: 'Schwimmerfahrung ergänzen',
  },
}

const additional: Record<string, WorldDraft> = {
  badminton: {
    eyebrow: 'Federball, Einzel & Doppel', tagline: 'Finde eine Hallenrunde und teile Tipps für Aufschlag, Clear und Netzspiel.',
    tone: 'court', layout: 'club', primary: link('matches', 'Badmintonrunde finden', 'Einzel oder Doppel mit passender Erfahrung verabreden'),
    links: [link('feed', 'Aus der Halle', 'Schlagtechnik, Beinarbeit und Fragen zur Ausrüstung'), link('training', 'Hallenzeit planen', 'Spiel- und Techniktermine notieren')],
    spotlight: { label: 'Mitspielen', title: 'Doppel mit vier Spielern', detail: 'Nenne Spielstärke, Halle und Zeit in deiner Einladung.', action: 'matches' },
    nav: { home: 'Badminton', matches: 'Runden', discover: 'Hallen', profile: 'Profil' }, levelLabel: 'Spielniveau ergänzen',
  },
  tischtennis: {
    eyebrow: 'Platte, Aufschlag & Spin', tagline: 'Verabrede ein Match an der Platte und tausche dich über Beläge, Aufschläge und Schnitt aus.',
    tone: 'court', layout: 'club', primary: link('matches', 'An die Platte', 'Einzel, Doppel oder offene Runde verabreden'),
    links: [link('feed', 'Spin & Ballwechsel', 'Clips, Aufschlagfragen und Austausch über Beläge'), link('training', 'Plattenzeit planen', 'Vereinstraining und freie Runden eintragen')],
    spotlight: { label: 'Technikaustausch', title: 'Aufschlag und Rückschlag', detail: 'Stell der Community deine Frage zu Schnitt oder Platzierung.', action: 'feed' },
    nav: { home: 'Tischtennis', matches: 'Runden', discover: 'Platten', profile: 'Profil' }, levelLabel: 'Spielerfahrung ergänzen',
  },
  squash: {
    eyebrow: 'Einzelcourt & Beinarbeit', tagline: 'Verabrede ein Match und tausche dich über Länge, T-Position und Ballwahl aus.',
    tone: 'court', layout: 'club', primary: link('matches', 'Squashpartner finden', 'Spielniveau und Courtzeit abstimmen'),
    links: [link('feed', 'Vom Court', 'Matchclips und Diskussionen zu Schlägen und Beinarbeit'), link('training', 'Courtzeit vormerken', 'Match oder Techniktermin festhalten')],
    spotlight: { label: 'Matchplanung', title: 'Eine Runde auf deinem Niveau', detail: 'Gib bei deiner Einladung an, welchen Ball du spielst.', action: 'matches' },
    nav: { home: 'Squash', matches: 'Matches', discover: 'Courts', profile: 'Profil' }, levelLabel: 'Spielniveau ergänzen',
  },
  pickleball: {
    eyebrow: 'Doppel, Kitchen & Dinks', tagline: 'Verabrede ein Doppel und teile Spielideen für kurze Ballwechsel an der Kitchen.',
    tone: 'court', layout: 'club', primary: link('matches', 'Pickleballrunde finden', 'Einzel oder Doppel mit anderen Spielern abstimmen'),
    links: [link('feed', 'Rund um die Kitchen', 'Fragen zu Dinks, Aufschlägen und Regeln'), link('training', 'Runden planen', 'Termine für Spiele und Technik eintragen')],
    spotlight: { label: 'Mitspielen', title: 'Vier Plätze fürs Doppel', detail: 'Organisiere eine Runde mit Treffpunkt und Spielstärke.', action: 'matches' },
    nav: { home: 'Pickleball', matches: 'Doppel', discover: 'Courts', profile: 'Profil' }, levelLabel: 'Spielniveau ergänzen',
  },
  volleyball: {
    eyebrow: 'Halle, Netz & Team', tagline: 'Finde eine Hallenrunde und teile Fragen zu Annahme, Zuspiel und Angriff.',
    tone: 'court', layout: 'field', primary: link('matches', 'Hallenrunde finden', 'Runden für Mixed, Freizeit oder Verein verabreden'),
    links: [link('feed', 'Vom Netz', 'Austausch zu Spielzügen und Mannschaftssuche'), link('training', 'Training und Spieltag', 'Hallentermine und Spiele eintragen')],
    spotlight: { label: 'Mannschaft finden', title: 'Wer übernimmt das Zuspiel?', detail: 'Nenne Position und gewünschtes Niveau in deiner Einladung.', action: 'matches' },
    nav: { home: 'Volleyball', matches: 'Runden', discover: 'Hallen', profile: 'Profil' }, levelLabel: 'Niveau oder Position ergänzen',
  },
  beachvolleyball: {
    eyebrow: 'Sandcourt & Zweierteam', tagline: 'Finde ein Team für eine Runde im Sand und teile Tipps zu Zuspiel, Wind und Abstimmung.',
    tone: 'clay', layout: 'field', primary: link('matches', 'Beachteamer finden', 'Doppel oder freie Sandrunde verabreden'),
    links: [link('feed', 'Aus dem Sand', 'Technik, Spielpartner und Ausrüstung'), link('training', 'Sandzeit planen', 'Training und Spieltermine festhalten')],
    spotlight: { label: 'Mitspielen', title: 'Zwei gegen zwei im Sand', detail: 'Spielniveau und bevorzugten Treffpunkt in die Einladung aufnehmen.', action: 'matches' },
    nav: { home: 'Beach', matches: 'Doppel', discover: 'Plätze', profile: 'Profil' }, levelLabel: 'Beachvolleyball-Niveau ergänzen',
  },
  handball: {
    eyebrow: 'Halle, Kreis & Mannschaft', tagline: 'Finde eine Mannschaft oder offene Runde und teile Spielzüge und Fragen aus dem Hallentraining.',
    tone: 'court', layout: 'field', primary: link('matches', 'Handballrunde finden', 'Offene Einheit oder Teamtermin verabreden'),
    links: [link('feed', 'Von der Hallenlinie', 'Positionsfragen, Teamsuche und Spielszenen'), link('training', 'Spieltag planen', 'Wurftraining und Spiele eintragen')],
    spotlight: { label: 'Für dein Team', title: 'Wurftraining in Kleingruppen', detail: 'Plane eine Einheit für Rückraum, Außen oder Kreis.', action: 'training' },
    nav: { home: 'Handball', matches: 'Mannschaft', discover: 'Hallen', profile: 'Profil' }, levelLabel: 'Niveau oder Position ergänzen',
  },
  eishockey: {
    eyebrow: 'Eiszeit, Team & Puck', tagline: 'Verabrede eine Eisrunde und tausche dich über Ausrüstung, Lauftechnik und Teamaufstellung aus.',
    tone: 'ice', layout: 'field', primary: link('matches', 'Eisrunde finden', 'Zeit, Treffpunkt und Spielniveau abstimmen'),
    links: [link('feed', 'Von der Bande', 'Spielausschnitte, Lauftechnik und Ausrüstungsfragen'), link('training', 'Eiszeit planen', 'Eistraining und Spieltag vormerken')],
    spotlight: { label: 'Dein Eistraining', title: 'Lauftechnik mit Puck', detail: 'Lege eine Einheit für Kantenarbeit und Puckführung an.', action: 'training' },
    nav: { home: 'Eishockey', matches: 'Eisrunden', discover: 'Eishallen', profile: 'Profil' }, levelLabel: 'Niveau oder Position ergänzen',
  },
  judo: {
    eyebrow: 'Dojo, Technik & Randori', tagline: 'Finde Partner für eine Einheit und tausche dich über Wurftechnik, Griffkampf und Randori aus.',
    tone: 'mat', layout: 'academy', primary: link('matches', 'Randori-Partner finden', 'Erfahrung, Gewichtsklasse und Treffpunkt absprechen'),
    links: [link('feed', 'Im Dojo', 'Fragen zu Würfen, Bodentechnik und Training'), link('training', 'Judotraining planen', 'Technikserien und Randori-Termine eintragen'), link('profile', 'Graduierung', 'Erfahrung im Judoprofil ergänzen')],
    spotlight: { label: 'Dein Techniktraining', title: 'Griff und Wurfeingang', detail: 'Plane eine Technikrunde und notiere deine Schwerpunkte.', action: 'training' },
    nav: { home: 'Judo', matches: 'Randori', discover: 'Dojos', profile: 'Profil' }, levelLabel: 'Niveau oder Graduierung ergänzen',
  },
  boxen: {
    eyebrow: 'Ring, Pratzen & Beinarbeit', tagline: 'Verabrede eine Einheit im Gym und tausche dich über Distanz, Pratzenarbeit und Technik aus.',
    tone: 'mat', layout: 'academy', primary: link('matches', 'Trainingspartner finden', 'Passende Partner für Technik- oder Pratzenrunden suchen'),
    links: [link('feed', 'Am Ring', 'Technikfragen, Trainingsberichte und Austausch'), link('training', 'Boxeinheit planen', 'Runden, Pausen und Trainingsschwerpunkte notieren')],
    spotlight: { label: 'Dein Rundenplan', title: 'Pratzen und Beinarbeit', detail: 'Plane eine Einheit mit gemeinsam abgestimmtem Schwerpunkt.', action: 'training' },
    nav: { home: 'Boxen', matches: 'Partner', discover: 'Gyms', profile: 'Profil' }, levelLabel: 'Boxerfahrung ergänzen',
  },
  karate: {
    eyebrow: 'Kihon, Kata & Kumite', tagline: 'Finde Trainingspartner und tausche dich über Grundtechniken, Kata und Kumite aus.',
    tone: 'mat', layout: 'academy', primary: link('matches', 'Karatepartner finden', 'Eine Technik- oder Partnerübung verabreden'),
    links: [link('feed', 'Aus dem Dojo', 'Fragen zu Kata, Stilrichtungen und Training'), link('training', 'Einheiten planen', 'Kihon, Kata und Kumite im Kalender festhalten')],
    spotlight: { label: 'Kata-Praxis', title: 'Eine Kata vertiefen', detail: 'Plane eine Einheit und notiere, an welchen Bewegungen du arbeiten möchtest.', action: 'training' },
    nav: { home: 'Karate', matches: 'Partner', discover: 'Dojos', profile: 'Profil' }, levelLabel: 'Niveau oder Gürtel ergänzen',
  },
  radfahren: {
    eyebrow: 'Ausfahrt, Distanz & Höhenmeter', tagline: 'Verabrede eine Ausfahrt und tausche Routenideen für Rennrad, Gravel oder Alltag aus.',
    tone: 'track', layout: 'field', primary: link('matches', 'Ausfahrt finden', 'Distanz, Zieltempo und Startpunkt mit der Gruppe abstimmen'),
    links: [link('feed', 'Unterwegs', 'Routenideen, Ausrüstung und Berichte von Ausfahrten'), link('training', 'Ausfahrt planen', 'Dauer und Streckenidee für deine nächste Tour notieren')],
    spotlight: { label: 'Gemeinsam fahren', title: 'Gruppenausfahrt verabreden', detail: 'Treffpunkt, Untergrund und ungefähre Distanz nennen.', action: 'matches' },
    nav: { home: 'Radfahren', matches: 'Ausfahrten', discover: 'Treffpunkte', profile: 'Profil' }, levelLabel: 'Fahrerfahrung ergänzen',
  },
  triathlon: {
    eyebrow: 'Schwimmen, Radfahren & Laufen', tagline: 'Finde Trainingspartner für die drei Disziplinen und halte Einzel- und Koppeltermine fest.',
    tone: 'track', layout: 'field', primary: link('matches', 'Trainingsgruppe finden', 'Für Schwimmen, Rad, Lauf oder Koppeltraining verabreden'),
    links: [link('feed', 'Aus der Wechselzone', 'Disziplinen, Wettkampfberichte und Materialfragen'), link('training', 'Koppeltraining planen', 'Zwei Disziplinen als zusammenhängende Einheit notieren')],
    spotlight: { label: 'Für deine Vorbereitung', title: 'Vom Rad direkt in den Lauf', detail: 'Plane ein Koppeltraining mit Dauer und Treffpunkt.', action: 'training' },
    nav: { home: 'Triathlon', matches: 'Gruppen', discover: 'Treffpunkte', profile: 'Profil' }, levelLabel: 'Triathlon-Erfahrung ergänzen',
  },
  bouldern: {
    eyebrow: 'Probleme, Beta & Griffe', tagline: 'Finde Gleichgesinnte für die Halle und tausche dich über Projekte, Bewegungen und Beta aus.',
    tone: 'outdoor', layout: 'academy', primary: link('matches', 'Boulderrunde finden', 'Halle, Uhrzeit und Wunschschwierigkeit abstimmen'),
    links: [link('feed', 'An der Wand', 'Beta, Footage und Fragen zu Griffen und Bewegungen'), link('training', 'Projekte festhalten', 'Versuche und Bewegungsnotizen zur Einheit ergänzen')],
    spotlight: { label: 'Austausch an der Wand', title: 'Beta für dein Projekt', detail: 'Beschreibe die Stelle, an der du festhängst, und frag nach Bewegungsvarianten.', action: 'feed' },
    nav: { home: 'Bouldern', matches: 'Runden', discover: 'Hallen', profile: 'Profil' }, levelLabel: 'Bouldergrad oder Erfahrung ergänzen',
  },
  klettern: {
    eyebrow: 'Seilschaft, Routen & Projekte', tagline: 'Finde Partner für deine nächste Einheit und tausche Erfahrungen zu Routen und Ausrüstung aus.',
    tone: 'outdoor', layout: 'academy', primary: link('matches', 'Seilpartner finden', 'Ort, Klettergrad und gemeinsame Erfahrung abstimmen'),
    links: [link('feed', 'Von der Wand', 'Projektberichte, Routenideen und Ausrüstungsfragen'), link('training', 'Klettereinheit planen', 'Hallen- oder Felstag vormerken und Routen notieren')],
    spotlight: { label: 'Für dein Projekt', title: 'Kletterpartner für die Halle', detail: 'Nenne Treffpunkt, Disziplin und gewohnten Schwierigkeitsgrad.', action: 'matches' },
    nav: { home: 'Klettern', matches: 'Seilschaft', discover: 'Orte', profile: 'Profil' }, levelLabel: 'Klettergrad oder Erfahrung ergänzen',
  },
  yoga: {
    eyebrow: 'Matte, Atmung & Praxis', tagline: 'Verabrede eine gemeinsame Praxis oder tausche dich über Stile und Sequenzen aus.',
    tone: 'studio', layout: 'studio', primary: link('feed', 'Yoga-Community', 'Austausch zu Vinyasa, Hatha und eigener Praxis'),
    links: [link('matches', 'Gemeinsam praktizieren', 'Eine ruhige oder dynamische Einheit verabreden'), link('training', 'Praxis planen', 'Kurse und eigene Einheiten festhalten')],
    spotlight: { label: 'Deine Praxis', title: 'Eine Sequenz vormerken', detail: 'Plane Zeit und Dauer für eine Einheit auf der Matte.', action: 'training' },
    nav: { home: 'Yoga', matches: 'Praxis', discover: 'Studios', profile: 'Profil' }, levelLabel: 'Yoga-Erfahrung ergänzen',
  },
  pilates: {
    eyebrow: 'Matte, Reformer & Kontrolle', tagline: 'Vernetze dich mit Leuten für Matten- oder Reformer-Einheiten und halte deine Praxis fest.',
    tone: 'studio', layout: 'studio', primary: link('feed', 'Pilates-Community', 'Austausch zu Mattenpraxis, Reformer und Bewegungskontrolle'),
    links: [link('matches', 'Gemeinsame Einheit', 'Treffpunkt und gewünschtes Niveau abstimmen'), link('training', 'Pilates planen', 'Studiotermine und Übungseinheiten eintragen')],
    spotlight: { label: 'Dein Wochenplan', title: 'Zeit auf der Matte', detail: 'Halte Dauer und Schwerpunkt deiner nächsten Einheit fest.', action: 'training' },
    nav: { home: 'Pilates', matches: 'Einheiten', discover: 'Studios', profile: 'Profil' }, levelLabel: 'Pilates-Erfahrung ergänzen',
  },
  crossfit: {
    eyebrow: 'Box, WOD & Skalierung', tagline: 'Verabrede ein Workout, tausche dich über Skalierungen aus und halte Einheiten fest.',
    tone: 'studio', layout: 'academy', primary: link('matches', 'Workoutpartner finden', 'Ein gemeinsames WOD auf eurem Niveau verabreden'),
    links: [link('feed', 'Aus der Box', 'WODs, Übungsvarianten und Trainingsfragen teilen'), link('training', 'WOD eintragen', 'Workout, Zeit und Skalierung in den Notizen festhalten')],
    spotlight: { label: 'Gemeinsam trainieren', title: 'Partner-WOD planen', detail: 'In der Einladung Zeit, Ort und geplante Übungen nennen.', action: 'matches' },
    nav: { home: 'CrossFit', matches: 'Partner', discover: 'Boxen', profile: 'Profil' }, levelLabel: 'Trainingserfahrung ergänzen',
  },
  golf: {
    eyebrow: 'Flight, Runde & Handicap', tagline: 'Verabrede einen Flight und tausche dich über Platzstrategie, kurzes Spiel und Ausrüstung aus.',
    tone: 'outdoor', layout: 'club', primary: link('matches', 'Flight finden', '9 oder 18 Löcher mit passender Spielstärke absprechen'),
    links: [link('feed', 'Rund ums Grün', 'Platzberichte, Ausrüstung und Spielfragen'), link('training', 'Golfrunde planen', 'Runde oder Range-Einheit eintragen'), link('profile', 'Golfprofil', 'Deine Spielerfahrung festhalten')],
    spotlight: { label: 'Auf die Runde', title: 'Gemeinsam neun Löcher spielen', detail: 'Nenne Uhrzeit, Platz und Handicap-Spanne im Gesuch.', action: 'matches' },
    nav: { home: 'Golf', matches: 'Flights', discover: 'Plätze', profile: 'Profil' }, levelLabel: 'Spielerfahrung ergänzen',
  },
  schach: {
    eyebrow: 'Partie, Analyse & Bedenkzeit', tagline: 'Finde jemanden für eine Partie und tausche dich über Eröffnungen, Taktik und Endspiele aus.',
    tone: 'studio', layout: 'club', primary: link('matches', 'Partie verabreden', 'Format, Bedenkzeit und Spielstärke abstimmen'),
    links: [link('feed', 'Am Brett', 'Stellungen diskutieren oder nach einer Analyse fragen'), link('training', 'Schachtermine planen', 'Vereinsabend, Partie oder Analyse vormerken')],
    spotlight: { label: 'Partieanalyse', title: 'Eine Stellung besprechen', detail: 'Teile eine Partiefrage mit einem Bild der Stellung.', action: 'feed' },
    nav: { home: 'Schach', matches: 'Partien', discover: 'Treffpunkte', profile: 'Profil' }, levelLabel: 'Spielstärke ergänzen',
  },
}

type CategoryCopy = Pick<SportWorldConfig, 'tone' | 'layout' | 'eyebrow' | 'levelLabel'> & {
  matches: string
  discover: string
  feed: string
  meeting: string
}

const categories: Record<string, CategoryCopy> = {
  Rückschlag: { tone: 'court', layout: 'club', eyebrow: 'Spielpartner & Runden', matches: 'Runden', discover: 'Anlagen', feed: 'Schlagtechnik, Material und Spielpartner', meeting: 'Zeit, Anlage und Spielniveau absprechen', levelLabel: 'Spielniveau ergänzen' },
  Teamsport: { tone: 'field', layout: 'field', eyebrow: 'Mannschaft & Spieltag', matches: 'Mitspielen', discover: 'Spielorte', feed: 'Mannschaften, Spielszenen und Trainingsfragen', meeting: 'Rolle, Treffpunkt und Teamgröße vereinbaren', levelLabel: 'Niveau oder Rolle ergänzen' },
  Kampfsport: { tone: 'mat', layout: 'academy', eyebrow: 'Technik & Partnertraining', matches: 'Partner', discover: 'Trainingsorte', feed: 'Technikfragen, Training und Erfahrungen', meeting: 'Niveau, Schwerpunkt und Treffpunkt absprechen', levelLabel: 'Kampfsporterfahrung ergänzen' },
  Ausdauer: { tone: 'track', layout: 'field', eyebrow: 'Strecke & Gruppe', matches: 'Gruppen', discover: 'Treffpunkte', feed: 'Streckenideen, Ziele und Erfahrungsberichte', meeting: 'Treffpunkt, Tempo und Streckenlänge abstimmen', levelLabel: 'Ausdauererfahrung ergänzen' },
  Fitness: { tone: 'studio', layout: 'studio', eyebrow: 'Übungen & Einheiten', matches: 'Partner', discover: 'Studios', feed: 'Übungsfragen, Bewegungsabläufe und Trainingsberichte', meeting: 'Dauer, Ziel und Trainingsort gemeinsam festlegen', levelLabel: 'Trainingserfahrung ergänzen' },
  Wassersport: { tone: 'water', layout: 'field', eyebrow: 'Einheiten am Wasser', matches: 'Gruppen', discover: 'Reviere', feed: 'Ausrüstung, Reviere und gemeinsame Einheiten', meeting: 'Erfahrung, Treffpunkt und Einheit vereinbaren', levelLabel: 'Erfahrung am Wasser ergänzen' },
  Outdoor: { tone: 'outdoor', layout: 'field', eyebrow: 'Draußen unterwegs', matches: 'Gruppen', discover: 'Treffpunkte', feed: 'Treffpunkte, Ausrüstung und Erfahrungsberichte', meeting: 'Ort, Dauer und Anspruch miteinander abstimmen', levelLabel: 'Outdoor-Erfahrung ergänzen' },
  Wintersport: { tone: 'ice', layout: 'field', eyebrow: 'Schnee, Eis & Training', matches: 'Gruppen', discover: 'Trainingsorte', feed: 'Ausrüstung, Sportorte und gemeinsame Einheiten', meeting: 'Treffpunkt, Termin und Erfahrungsstufe absprechen', levelLabel: 'Wintersporterfahrung ergänzen' },
  Präzision: { tone: 'studio', layout: 'club', eyebrow: 'Technik & Wettkampf', matches: 'Runden', discover: 'Treffpunkte', feed: 'Technikfragen, Ausrüstung und Wettkampferfahrungen', meeting: 'Format, Dauer und Erfahrung absprechen', levelLabel: 'Spielerfahrung ergänzen' },
}

const custom: CategoryCopy = {
  tone: 'studio', layout: 'studio', eyebrow: 'Treffen & Austausch', matches: 'Mitmachen', discover: 'Treffpunkte',
  feed: 'Beiträge, Fragen und Einladungen teilen', meeting: 'Einen Termin mit anderen verabreden', levelLabel: 'Erfahrung ergänzen',
}

const authored = new Map<string, WorldDraft>(Object.entries({ ...featured, ...community, ...additional }))
const categoryCopy = new Map(Object.entries(categories))

export function getSportWorld(sport: Sport): SportWorldConfig {
  const info = describeSport(sport)
  const draft = authored.get(sport)
  if (draft) return { id: sport, title: info.label, ...draft }

  const copy = categoryCopy.get(info.category) ?? custom
  return {
    id: sport,
    title: info.label,
    eyebrow: copy.eyebrow,
    tagline: getSportSignal(sport) ?? copy.feed,
    tone: copy.tone,
    layout: copy.layout,
    primary: link('matches', 'Leute finden', copy.meeting),
    links: [link('feed', 'Community', copy.feed), link('training', 'Termine planen', 'Eigene Einheiten und Termine festhalten'), link('profile', 'Sportprofil', copy.levelLabel)],
    spotlight: { label: 'Gemeinsam aktiv', title: 'Ein Treffen verabreden', detail: copy.meeting, action: 'matches' },
    nav: { home: 'Sportwelt', matches: copy.matches, discover: copy.discover, profile: 'Profil' },
    levelLabel: copy.levelLabel,
  }
}
