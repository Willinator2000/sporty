const australianOpen = 'https://ausopen.com/articles/news/mystery-missing-lid-stories-ao-trophies'
const rolandGarros = 'https://www.rolandgarros.com/en-us/page/roland-garros-the-trophies-french-open-winners'
const wimbledon = 'https://www.wimbledon.com/en_GB/trophies'
const usOpen = 'https://www.usopen.org/en_US/news/articles/2026-09-12/who_won_the_2026_us_open.html'

export const officialTrophies = [
  { id: 'ao-men-2026', sport: 'tennis', title: 'Australian Open 2026', division: 'Herren-Einzel', original: 'Norman Brookes Challenge Cup', shape: 'ao-men', source: 'Tennis Australia', host: 'ausopen.com', reference: australianOpen },
  { id: 'ao-women-2026', sport: 'tennis', title: 'Australian Open 2026', division: 'Damen-Einzel', original: 'Daphne Akhurst Memorial Cup', shape: 'ao-women', source: 'Tennis Australia', host: 'ausopen.com', reference: australianOpen },
  { id: 'rg-men-2026', sport: 'tennis', title: 'Roland-Garros 2026', division: 'Herren-Einzel', original: 'Coupe des Mousquetaires', shape: 'rg-men', source: 'FFT', host: 'rolandgarros.com', reference: rolandGarros },
  { id: 'rg-women-2026', sport: 'tennis', title: 'Roland-Garros 2026', division: 'Damen-Einzel', original: 'Coupe Suzanne-Lenglen', shape: 'rg-women', source: 'FFT', host: 'rolandgarros.com', reference: rolandGarros },
  { id: 'wimbledon-men-2026', sport: 'tennis', title: 'Wimbledon 2026', division: 'Herren-Einzel', original: 'Gentlemen’s Singles Trophy', shape: 'wimbledon-men', source: 'AELTC', host: 'wimbledon.com', reference: wimbledon },
  { id: 'wimbledon-women-2026', sport: 'tennis', title: 'Wimbledon 2026', division: 'Damen-Einzel', original: 'Venus Rosewater Dish', shape: 'wimbledon-women', source: 'AELTC', host: 'wimbledon.com', reference: wimbledon },
  { id: 'us-men-2026', sport: 'tennis', title: 'US Open 2026', division: 'Herren-Einzel', original: 'US Open Men’s Singles Trophy', shape: 'us-men', source: 'USTA', host: 'usopen.org', reference: usOpen },
  { id: 'us-women-2026', sport: 'tennis', title: 'US Open 2026', division: 'Damen-Einzel', original: 'US Open Women’s Singles Trophy', shape: 'us-women', source: 'USTA', host: 'usopen.org', reference: usOpen },
  { id: 'world-cup-2026', sport: 'fussball', title: 'FIFA-Weltmeisterschaft 2026', division: 'Herren · Nationalmannschaft', original: 'FIFA World Cup Trophy', shape: 'world-cup', source: 'FIFA', host: 'fifa.com', reference: 'https://inside.fifa.com/tournaments/mens/worldcup/2018russia/news/april-1--wc-countdown-74-days-to-go-2934121' },
] as const
