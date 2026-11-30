import type { Sport } from './sports'

export type Ranking = {
  id: string
  label: string
  category: string
  organisation: string
  date?: string
  href: string
  rows?: readonly { name: string; points?: number; club?: string }[]
}

const pointRows = (entries: readonly (readonly [string, number])[]) =>
  entries.map(([name, points]) => ({ name, points }))

function ibjjf(division: 'gi' | 'no-gi', gender: 'male' | 'female', entries: Parameters<typeof pointRows>[0]): Ranking {
  const label = `${division === 'gi' ? 'Gi' : 'No-Gi'} · ${gender === 'male' ? 'Männer' : 'Frauen'}`
  const filters = new URLSearchParams({
    'filters[age_division]': 'adult', 'filters[belt]': 'black',
    'filters[gender]': gender, 'filters[s]': `ranking-geral-${division}`,
  })
  return {
    id: `${division}-${gender}`, label, category: 'Erwachsene · Schwarzgurt · Gewichtsklassenübergreifend',
    organisation: 'IBJJF', date: '30.11.2026', href: `https://ibjjf.com/2026-athletes-ranking?${filters}`,
    rows: pointRows(entries),
  }
}

const tennis = [
  {
    id: 'atp', label: 'ATP-Einzel', category: 'Weltrangliste · Männer', organisation: 'ATP',
    date: '30.11.2026', href: 'https://www.protennislive.com/posting/ramr/singles_entry_numerical.pdf',
    rows: pointRows([
      ['Alexander Zverev', 10350], ['Jannik Sinner', 7950], ['Carlos Alcaraz', 7600],
      ['Ben Shelton', 5570], ['Daniil Medvedev', 4220],
    ]),
  },
  {
    id: 'wta', label: 'WTA-Einzel', category: 'Weltrangliste · Frauen', organisation: 'WTA',
    date: '30.11.2026', href: 'https://wtafiles.wtatennis.com/pdf/rankings/Singles_Numeric.pdf',
    rows: pointRows([
      ['Elena Rybakina', 8099], ['Mirra Andreeva', 7806], ['Aryna Sabalenka', 6685],
      ['Coco Gauff', 6163], ['Jessica Pegula', 6160],
    ]),
  },
  {
    id: 'tvbb', label: 'Berlin-Brandenburg', category: 'TVBB-Rangliste · Herren offen', organisation: 'TVBB',
    date: 'Oktober 2026', href: 'https://tvbb.de/tvbb-rangliste/',
    rows: [
      { name: 'Daniel Masur', club: 'TC SCC Berlin' },
      { name: 'Rudolf Molleker', club: 'TC 1899 Blau-Weiss Berlin' },
      { name: 'Robert Strombach', club: 'LTTC Rot-Weiß Berlin' },
      { name: 'Nino Ehrenschneider', club: 'LTTC Rot-Weiß Berlin' },
      { name: 'Benito Jaron Sanchez Martinez', club: 'TC SCC Berlin' },
    ],
  },
] satisfies Ranking[]

const bjj = [
  ibjjf('gi', 'male', [
    ['Erich Munis dos Santos', 1100], ['Vinicius Liberati', 833], ['Francisco Papasidero', 695],
    ['Tainan Dalpra Costa', 666], ['Diego Oliveira Batista', 654],
  ]),
  ibjjf('gi', 'female', [
    ['Gabrieli Pessanha de Souza Marinho', 2068.5], ['Larissa Dias de Almeida', 1226.5], ['Sarah C. Firme Galvao', 931.5],
    ['Mayssa Caldas Pereira Bastos', 667], ['Olivia Evelyn Schauer', 648],
  ]),
  ibjjf('no-gi', 'male', [
    ['Pawel Kacper Jaworski', 1672.5], ['João Pedro Nicolite Rocha', 724], ['Elder Alexander Cruz Hernandez', 717],
    ['José Julián Espinosa Flores', 625], ['Tarik Hopstock', 580.5],
  ]),
  ibjjf('no-gi', 'female', [
    ['Gabrieli Pessanha de Souza Marinho', 1183.5], ['Elisabeth Ann Clay', 958.5], ['Helena Crevar', 603],
    ['Jaine da Silva Fragoso', 587], ['Gabriele da Silva Schuck', 582.5],
  ]),
]

const swimming = [{ id: 'world-aquatics', label: 'Schwimmen', category: 'Weltranglisten nach Strecke und Schwimmstil',
  organisation: 'World Aquatics', href: 'https://www.worldaquatics.com/swimming/rankings' }]
const climbing = [{ id: 'world-climbing', label: 'Sportklettern', category: 'Weltranglisten für Boulder, Lead und Speed',
  organisation: 'World Climbing', href: 'https://www1.ifsc-climbing.org/rankings/world' }]

export const rankingsBySport: Readonly<Partial<Record<Sport, readonly Ranking[]>>> = {
  tennis, bjj, schwimmen: swimming, klettern: climbing, bouldern: climbing,
}
