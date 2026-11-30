import type { Sport } from './sports'

export const cities = ['Berlin', 'London', 'Paris', 'Barcelona', 'New York', 'São Paulo', 'Tokyo'] as const
export type City = typeof cities[number]

export const cityCenters: Record<City, [number, number]> = {
  Berlin: [52.52, 13.405], London: [51.507, -0.128], Paris: [48.857, 2.352],
  Barcelona: [41.387, 2.17], 'New York': [40.713, -74.006],
  'São Paulo': [-23.55, -46.633], Tokyo: [35.676, 139.65],
}

export const sourceCheckDate = '30.11.2026'
export const berlinFacilities = 'https://sportstaetten.berlin.de/'
export const berlinAddressSource = 'https://daten.berlin.de/datensaetze/adressen-berlin-wfs-634ab8ba'

export type VenueTag = 'Halle' | 'Draußen' | 'Gi' | 'No-Gi' | 'Open Mat' | 'Probetraining'
export type Venue = {
  id: string
  name: string
  sports: readonly Sport[]
  city: City
  district: string
  address: string
  position: [number, number]
  description: string
  tags: readonly VenueTag[]
  source: string
  booking?: { href: string; label: string }
  club?: boolean
}

// Locations are official Berlin address points. Programme and booking details come from the operators.
export const venues: readonly Venue[] = [
  {
    id: 'treptower-teufel', name: 'Treptower Teufel TC', sports: ['tennis'], city: 'Berlin',
    district: 'Baumschulenweg', address: 'Köpenicker Landstraße 186, 12437 Berlin', position: [52.471388, 13.485476],
    description: 'Tennisverein mit Außen- und Hallenplätzen. Gastbuchungen nach Saison und Platz.',
    tags: ['Halle', 'Draußen'], club: true, source: 'https://www.treptower-teufel.de/kontakt/',
    booking: { href: 'https://www.treptower-teufel.de/buchung/', label: 'Platzbuchung' },
  },
  {
    id: 'btc-gropiusstadt', name: 'BTC Gropiusstadt', sports: ['tennis'], city: 'Berlin',
    district: 'Rudow', address: 'Matthäusweg 8, 12355 Berlin', position: [52.419405, 13.470354],
    description: 'Sechs Sandplätze im Freien und zwei Teppichplätze in der Halle. Buchung auch für Gäste.',
    tags: ['Halle', 'Draußen'], club: true, source: 'https://btc-gropiusstadt.de/',
    booking: { href: 'https://btc-gropiusstadt.ebusy.de/', label: 'Platzbuchung' },
  },
  {
    id: 'itc-berlin', name: 'Internationaler Tennis-Club Berlin', sports: ['tennis'], city: 'Berlin',
    district: 'Tegel', address: 'Kurt-Schumacher-Damm 160a, 13405 Berlin', position: [52.556572, 13.305389],
    description: 'Gastbuchungen für den Außen-Sandplatz 5.',
    tags: ['Draußen'], club: true, source: 'https://itc-berlin.com/platzbuchung/',
    booking: { href: 'https://itc-berlin.com/platzbuchung/', label: 'Platzbuchung' },
  },
  {
    id: 'spok-tennis', name: 'spok Tennis', sports: ['tennis'], city: 'Berlin',
    district: 'Niederschönhausen', address: 'Nordendstraße 56, 13156 Berlin', position: [52.588974, 13.390741],
    description: 'Sieben Sandplätze und zwei Hallenplätze. Buchung auch ohne Mitgliedschaft.',
    tags: ['Halle', 'Draußen'], source: 'https://spok.de/sport-freizeit/tennis/',
    booking: { href: 'https://www.eversports.de/widget/w/twi5ad', label: 'Platzbuchung' },
  },
  {
    id: 'sv-reinickendorf-tennis', name: 'SV Reinickendorf 1896 Tennis', sports: ['tennis'], city: 'Berlin',
    district: 'Tegel', address: 'Finnentroper Weg 38a, 13507 Berlin', position: [52.571483, 13.284560],
    description: 'Sechs Sandplätze. Zwei Plätze haben saisonal eine Traglufthalle.',
    tags: ['Halle', 'Draußen'], club: true, source: 'https://sv-reinickendorf.de/tennis.html',
    booking: { href: 'https://tennis-svr.ebusy.de/', label: 'Platzbuchung' },
  },
  {
    id: 'bjj-dojo', name: 'BJJ Dojo Berlin', sports: ['bjj'], city: 'Berlin',
    district: 'Kreuzberg', address: 'Bergmannstraße 5, 10961 Berlin', position: [52.489667, 13.388763],
    description: 'Gi- und No-Gi-Kurse sowie Open Mat. Der Eingang liegt im 2. Stock von Gebäude 5.',
    tags: ['Gi', 'No-Gi', 'Open Mat', 'Probetraining'], source: 'https://bjj.berlin/en/visitors-bjj-berlin/',
    booking: { href: 'https://bjj.berlin/probetraining/', label: 'Probetraining' },
  },
  {
    id: 'fenriz', name: 'Fenriz Gym / Gracie Academy', sports: ['bjj'], city: 'Berlin',
    district: 'Kreuzberg', address: 'Lobeckstraße 36, 10969 Berlin', position: [52.503723, 13.407642],
    description: 'BJJ-Kurse, Probetraining und Open Mat mit vorheriger Reservierung.',
    tags: ['Open Mat', 'Probetraining'], source: 'https://www.fenriz-gym.com/events/gracie-academy-berlin-open-mat',
    booking: { href: 'https://www.fenriz-gym.com/kursplan', label: 'Kursplan' },
  },
  {
    id: 'bjj-akademie', name: 'BJJ Akademie Berlin', sports: ['bjj'], city: 'Berlin',
    district: 'Schöneberg', address: 'Hauptstraße 103, 10827 Berlin', position: [52.479880, 13.346229],
    description: 'Open Mat im Gi. Externe Gäste brauchen ein laufendes BJJ-Training und mindestens einen lilafarbenen Gürtel.',
    tags: ['Gi', 'Open Mat'], source: 'https://bjjberlin.de/',
    booking: { href: 'https://bjjberlin.de/page/open-mat', label: 'Open Mat' },
  },
  {
    id: 'hilti-bjj', name: 'Hilti BJJ Berlin', sports: ['bjj'], city: 'Berlin',
    district: 'Wedding', address: 'Oudenarder Straße 16, 13347 Berlin', position: [52.553337, 13.360579],
    description: 'Kurse für Einsteiger und Wettkampftraining. Wegen eines angekündigten Umzugs die Betreiberseite prüfen.',
    tags: ['Gi', 'No-Gi', 'Open Mat', 'Probetraining'], source: 'https://hiltibjj.de/index.html',
    booking: { href: 'https://www.hiltibjj.de/stundenplan.html', label: 'Kursplan' },
  },
  {
    id: 'fightzone', name: 'Fightzone Berlin / Checkmat', sports: ['bjj'], city: 'Berlin',
    district: 'Rummelsburg', address: 'Marktstraße 6, 10317 Berlin', position: [52.503462, 13.473074],
    description: 'Gi und No-Gi im Victoria-Center nahe Ostkreuz. Probetraining auf Anfrage.',
    tags: ['Gi', 'No-Gi', 'Probetraining'], source: 'https://www.fightzone-berlin.de/',
  },
  {
    id: 'spitfire', name: 'Spitfire Gym Berlin', sports: ['bjj'], city: 'Berlin',
    district: 'Wedding', address: 'Müllerstraße 46, 13349 Berlin', position: [52.551776, 13.350104],
    description: 'Gi- und No-Gi-Kurse. Zugang über die Ungarnstraße.',
    tags: ['Gi', 'No-Gi', 'Probetraining'], source: 'https://spitfire.berlin/bjj-und-nogi/',
    booking: { href: 'https://spitfire.berlin/probetraining/', label: 'Probetraining' },
  },
  {
    id: 'stadtbad-mitte', name: 'Stadtbad Mitte „James Simon“', sports: ['schwimmen'], city: 'Berlin',
    district: 'Mitte', address: 'Gartenstraße 5, 10115 Berlin', position: [52.529642, 13.392590],
    description: '50-Meter-Becken mit öffentlichen Schwimmzeiten.', tags: ['Halle'],
    source: 'https://www.berlinerbaeder.de/baeder/detail/stadtbad-mitte-james-simon/',
  },
  {
    id: 'stadtbad-neukoelln', name: 'Stadtbad Neukölln', sports: ['schwimmen'], city: 'Berlin',
    district: 'Neukölln', address: 'Ganghoferstraße 3, 12043 Berlin', position: [52.478753, 13.439926],
    description: '25-Meter-Becken in der großen Halle. Öffentliche Zeiten beim Betreiber.', tags: ['Halle'],
    source: 'https://www.berlinerbaeder.de/baeder/detail/stadtbad-neukoelln/',
  },
  {
    id: 'europasportpark', name: 'Schwimm- und Sprunghalle im Europasportpark', sports: ['schwimmen'], city: 'Berlin',
    district: 'Prenzlauer Berg', address: 'Paul-Heyse-Straße 26, 10407 Berlin', position: [52.531145, 13.450729],
    description: 'Öffentliches 50-Meter-Becken mit eigenem Schwimmzeitenplan.', tags: ['Halle'],
    source: 'https://www.berlinerbaeder.de/baeder/detail/schwimm-und-sprunghalle-im-europasportpark-sse/',
  },
  {
    id: 'magic-mountain', name: 'Magic Mountain Kletterhalle', sports: ['klettern', 'bouldern'], city: 'Berlin',
    district: 'Gesundbrunnen', address: 'Böttgerstraße 20, 13357 Berlin', position: [52.548533, 13.382056],
    description: 'Seilklettern und Bouldern. Tageskarten beim Betreiber.', tags: ['Halle'], source: 'https://www.magicmountain.de/kontakt/',
    booking: { href: 'https://www.magicmountain.de/faqs/', label: 'Besuch planen' },
  },
  {
    id: 'berta-block', name: 'Berta Block Boulderhalle', sports: ['bouldern'], city: 'Berlin',
    district: 'Pankow', address: 'Mühlenstraße 62, 13187 Berlin', position: [52.563313, 13.409349],
    description: 'Indoor-Boulderhalle mit Informationen zum ersten Besuch auf der Betreiberseite.', tags: ['Halle'],
    source: 'https://www.bertablock.de/',
  },
  {
    id: 'boulderklub', name: 'Boulderklub Kreuzberg', sports: ['bouldern'], city: 'Berlin',
    district: 'Kreuzberg', address: 'Ohlauer Straße 38, 10999 Berlin', position: [52.494752, 13.429246],
    description: 'Indoor-Bouldern und Einführungskurse.', tags: ['Halle'], source: 'https://boulderklub.de/',
  },
]

export type Equipment = {
  id: string
  sport: 'tennis' | 'bjj'
  name: string
  label: string
  type: 'racket' | 'ball' | 'shoe' | 'grip' | 'gi' | 'shirt' | 'shorts'
  description: string
  vendor: string
  href: string
}

export const equipment: readonly Equipment[] = [
  { id: 'tennis-essential', sport: 'tennis', name: 'Essential Tennisschläger', label: 'Schläger', type: 'racket',
    description: 'Besaiteter Freizeitschläger für erwachsene Einsteiger.', vendor: 'Decathlon',
    href: 'https://www.decathlon.de/p/tennisschlager-erwachsene-essential-grau-blau/347893/c364m8808879' },
  { id: 'tennis-tb160', sport: 'tennis', name: 'Artengo TB160 · 3 Stück', label: 'Tennisbälle', type: 'ball',
    description: 'Drucklose Trainingsbälle für den Einstieg.', vendor: 'Decathlon',
    href: 'https://www.decathlon.de/p/tennisbaelle-tb160-3-gelb/327414/m8600512' },
  { id: 'tennis-asics-clay', sport: 'tennis', name: 'ASICS GEL-DEDICATE 9 CLAY', label: 'Sandplatzschuhe', type: 'shoe',
    description: 'Tennisschuh mit Sandplatzprofil und seitlicher Stabilität.', vendor: 'ASICS',
    href: 'https://www.asics.com/de/de-de/gel-dedicate-9-clay/p/1042A314-101.html' },
  { id: 'tennis-overgrip', sport: 'tennis', name: 'Wilson Pro Overgrip', label: 'Griffbänder', type: 'grip',
    description: 'Drei Griffbänder, um die äußere Grifffläche zu erneuern.', vendor: 'Tennis-Point',
    href: 'https://www.tennis-point.de/products/wilson-pro-overgrip-3er-pack-weiss-00766201605000' },
  { id: 'bjj-white-450', sport: 'bjj', name: 'BJJ-Kimono 450 g/m²', label: 'Gi', type: 'gi',
    description: 'Weißer Pearl-Weave-Gi mit verstärkten Partien und Größentabelle.', vendor: 'Decathlon',
    href: 'https://www.decathlon.de/p/kimono-brasilianisches-jiu-jitsu-450-g-m2-weiss/306318/c227m8920529' },
  { id: 'bjj-asami', sport: 'bjj', name: 'Asami Damen-BJJ-Gi', label: 'Gi', type: 'gi',
    description: 'Weißer Pearl-Weave-Gi im Damenschnitt.', vendor: 'Ground Game',
    href: 'https://groundgame.com/en-eu/products/womens-bjj-gi-asami-white' },
  { id: 'bjj-rashguard', sport: 'bjj', name: 'Langarm-Rashguard für Grappling', label: 'No-Gi', type: 'shirt',
    description: 'Eng anliegendes Langarmshirt für das No-Gi-Training.', vendor: 'Decathlon',
    href: 'https://www.decathlon.de/p/langarmshirt-rashguard-mma-grappling-herren-schwarz-gelb/367636/c382c347m8950090' },
  { id: 'bjj-shorts', sport: 'bjj', name: 'Strapazierfähige MMA-Shorts', label: 'No-Gi', type: 'shorts',
    description: 'Grappling-Shorts ohne Taschen und mit Stretch im Schritt.', vendor: 'Decathlon',
    href: 'https://www.decathlon.de/p/mma-shortsherren-strapazierfahig-schwarz-gelb/359594/c381c347m8920250' },
]
