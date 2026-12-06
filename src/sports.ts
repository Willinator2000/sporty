export type Sport = string
export type FeaturedSport = 'tennis' | 'bjj'

export interface SportInfo {
  id: Sport
  label: string
  category: string
  aliases?: string
}

const groups = {
  Rückschlag: [
    ['tennis', 'Tennis'], ['padel', 'Padel'], ['badminton', 'Badminton'],
    ['tischtennis', 'Tischtennis', 'ping pong'], ['squash', 'Squash'],
    ['pickleball', 'Pickleball'], ['racquetball', 'Racquetball'], ['speedminton', 'Crossminton', 'speedminton'],
  ],
  Teamsport: [
    ['fussball', 'Fußball', 'soccer fussball'], ['basketball', 'Basketball'],
    ['volleyball', 'Volleyball'], ['beachvolleyball', 'Beachvolleyball'], ['handball', 'Handball'], ['rugby', 'Rugby'],
    ['football', 'American Football'], ['flag-football', 'Flag Football'], ['eishockey', 'Eishockey'],
    ['hockey', 'Feldhockey'], ['floorball', 'Floorball', 'unihockey'], ['lacrosse', 'Lacrosse'],
    ['baseball', 'Baseball'], ['softball', 'Softball'], ['cricket', 'Cricket'], ['ultimate', 'Ultimate Frisbee'],
    ['netball', 'Netball'], ['korfball', 'Korfball'], ['futsal', 'Futsal'], ['dodgeball', 'Dodgeball', 'völkerball'],
    ['rollhockey', 'Rollhockey'], ['rollstuhl-basketball', 'Rollstuhlbasketball'], ['goalball', 'Goalball'],
  ],
  Kampfsport: [
    ['bjj', 'Brazilian Jiu-Jitsu', 'bjj jiu jitsu grappling'], ['judo', 'Judo'], ['karate', 'Karate'],
    ['boxen', 'Boxen'], ['kickboxen', 'Kickboxen'], ['muay-thai', 'Muay Thai', 'thaiboxen'], ['ringen', 'Ringen'],
    ['mma', 'MMA', 'mixed martial arts'], ['taekwondo', 'Taekwondo'], ['aikido', 'Aikido'],
    ['fechten', 'Fechten'], ['capoeira', 'Capoeira'], ['krav-maga', 'Krav Maga'], ['sambo', 'Sambo'],
    ['kendo', 'Kendo'], ['kung-fu', 'Kung Fu'], ['sumo', 'Sumo'], ['ju-jutsu', 'Ju-Jutsu'],
  ],
  Ausdauer: [
    ['laufen', 'Laufen', 'running jogging marathon trailrunning'], ['radfahren', 'Radfahren', 'cycling bike rennrad'],
    ['mountainbike', 'Mountainbike', 'mtb'], ['triathlon', 'Triathlon'], ['leichtathletik', 'Leichtathletik'],
    ['wandern', 'Wandern', 'hiking trekking'], ['nordic-walking', 'Nordic Walking'], ['orientierungslauf', 'Orientierungslauf'],
    ['duathlon', 'Duathlon'], ['trailrunning', 'Trailrunning', 'berglauf'], ['radsport-bahn', 'Bahnradfahren'],
  ],
  Fitness: [
    ['krafttraining', 'Krafttraining', 'gym fitness'], ['crossfit', 'CrossFit'], ['calisthenics', 'Calisthenics'],
    ['powerlifting', 'Powerlifting', 'kraftdreikampf'], ['gewichtheben', 'Gewichtheben'],
    ['bodybuilding', 'Bodybuilding'], ['yoga', 'Yoga'], ['pilates', 'Pilates'],
    ['hyrox', 'HYROX'], ['turnen', 'Turnen', 'gymnastik'], ['rhythmische-gymnastik', 'Rhythmische Sportgymnastik'],
    ['parkour', 'Parkour'], ['trampolin', 'Trampolinturnen'], ['tanzen', 'Tanzen', 'dance'],
    ['breaking', 'Breaking', 'breakdance'], ['cheerleading', 'Cheerleading'], ['seilspringen', 'Seilspringen'],
  ],
  Wassersport: [
    ['schwimmen', 'Schwimmen', 'swimming'], ['rudern', 'Rudern'], ['kanu', 'Kanu'], ['kajak', 'Kajak'],
    ['segeln', 'Segeln'], ['surfen', 'Surfen'], ['windsurfen', 'Windsurfen'], ['kitesurfen', 'Kitesurfen'],
    ['sup', 'Stand-up-Paddling', 'sup'], ['wasserball', 'Wasserball'], ['tauchen', 'Tauchen'],
    ['wasserspringen', 'Wasserspringen'], ['wakeboard', 'Wakeboarden'], ['freitauchen', 'Freitauchen', 'apnoe'],
  ],
  Outdoor: [
    ['klettern', 'Klettern', 'climbing'], ['bouldern', 'Bouldern'], ['golf', 'Golf'], ['disc-golf', 'Disc Golf'],
    ['skateboard', 'Skateboarding'], ['inline-skaten', 'Inline-Skaten'], ['bmx', 'BMX'],
    ['reiten', 'Reiten', 'pferdesport dressur springen'], ['bogenschiessen', 'Bogenschießen'], ['polo', 'Polo'],
    ['beach-soccer', 'Beach Soccer'], ['sepak-takraw', 'Sepak Takraw'],
  ],
  Wintersport: [
    ['ski', 'Ski Alpin', 'ski fahren'], ['snowboard', 'Snowboarden'], ['skilanglauf', 'Skilanglauf'],
    ['biathlon', 'Biathlon'], ['eiskunstlauf', 'Eiskunstlauf'], ['eisschnelllauf', 'Eisschnelllauf'],
    ['curling', 'Curling'], ['skispringen', 'Skispringen'], ['rodeln', 'Rodeln'], ['eisklettern', 'Eisklettern'],
  ],
  Präzision: [
    ['billard', 'Billard', 'snooker pool'], ['darts', 'Darts'], ['bowling', 'Bowling', 'kegeln'],
    ['boule', 'Boule', 'pétanque petanque'], ['schach', 'Schach'], ['simracing', 'Simracing'], ['esports', 'Esport', 'e sport esports'],
  ],
} as const satisfies Record<string, ReadonlyArray<readonly [string, string, string?]>>

export type SportCategory = keyof typeof groups
export type CatalogSportId = (typeof groups)[SportCategory][number][0]

export const sportsCatalog: SportInfo[] = Object.entries(groups).flatMap(([category, variants]) =>
  variants.map(([id, label, aliases]) => ({ id, label, category, aliases })),
)
export const sportCategories = Object.keys(groups)
export const popularSports = ['tennis', 'bjj', 'fussball', 'laufen', 'krafttraining', 'basketball', 'schwimmen', 'padel']
const catalogById = new Map(sportsCatalog.map((sport) => [sport.id, sport]))
const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replaceAll('ß', 'ss').replace(/[^a-z0-9]+/g, ' ').trim()

export function isFeaturedSport(sport: Sport | null | undefined): sport is FeaturedSport {
  return sport === 'tennis' || sport === 'bjj'
}

export function describeSport(id: Sport): SportInfo {
  const known = catalogById.get(id)
  if (known) return known
  const label = id.startsWith('custom:') ? id.slice('custom:'.length) : id
  return { id, label, category: 'Weitere Sportarten' }
}

export function searchSports(query: string, category: string): SportInfo[] {
  const terms = normalize(query).split(' ').filter(Boolean)
  return sportsCatalog.filter((sport) => {
    if (category && sport.category !== category) return false
    const search = normalize([sport.label, sport.aliases, sport.category].filter(Boolean).join(' '))
    return terms.every((term) => search.includes(term))
  })
}

export function customSportId(label: string): Sport | null {
  const title = label.trim().replace(/\s+/g, ' ')
  if (title.length < 2 || title.length > 60) return null
  const existing = sportsCatalog.find((sport) => normalize(sport.label) === normalize(title))
  return existing?.id ?? 'custom:' + title
}
