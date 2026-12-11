import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { RotateCcw, RotateCw, View } from 'lucide-react'
import type { createTrophyScene, TrophyFinish, TrophyShape } from './trophyScene'
import './trophy-viewer.css'

function initialAngle(shape: TrophyShape) {
  return shape === 'wimbledon-women' ||
    shape === 'pan-medal' ||
    shape === 'meisterschale' ||
    shape === 'ibjjf-medal' ||
    shape === 'marathon-medal' ||
    shape === 'gamification-medal' ||
    shape === 'certificate'
    ? { yaw: -.20, pitch: .06 }
    : { yaw: -.36, pitch: .14 }
}

const turnStep = Math.PI / 8
const fullTurn = Math.PI * 2

type MetallicStops = readonly [highlight: string, bright: string, mid: string, shadow: string, rim: string, stroke: string]

interface FinishPalette {
  primary: MetallicStops
  accent: MetallicStops
  detail: string
  engraving: string
}

const PALETTES: Record<TrophyFinish, MetallicStops> = {
  chrome: ['#ffffff', '#e4e9f0', '#96a0ae', '#434a55', '#d7dfe9', '#303640'],
  silver: ['#ffffff', '#e8edf3', '#a6b0bd', '#555e6a', '#e0e6ee', '#3b424d'],
  gold: ['#fff6cc', '#f6d26c', '#cfa034', '#7a520b', '#f2cf69', '#5a3a05'],
  bronze: ['#ffe5cb', '#d88e55', '#9f5725', '#58290a', '#cf844b', '#411c05'],
  platinum: ['#f9fbff', '#d9e1ec', '#94a0b2', '#525b68', '#cfd9e6', '#38404b'],
  'rose-gold': ['#fff0eb', '#eeb39d', '#c67a61', '#773d2b', '#e5a38e', '#56291b'],
  'chrome-gold': ['#ffffff', '#e4e9f0', '#96a0ae', '#434a55', '#d7dfe9', '#303640'],
}

function resolveFinish(shape: TrophyShape, finish?: TrophyFinish): TrophyFinish {
  if (finish) return finish
  switch (shape) {
    case 'wimbledon-men':
    case 'world-cup':
    case 'larry-obrien':
    case 'pan-medal':
    case 'ibjjf-medal':
    case 'gamification-medal':
      return 'gold'
    case 'marathon-medal':
      return 'platinum'
    case 'host-trophy':
    case 'certificate':
      return 'chrome-gold'
    default:
      return 'chrome'
  }
}

function resolvePalette(shape: TrophyShape, finish?: TrophyFinish): FinishPalette {
  const effective = resolveFinish(shape, finish)
  const primary = PALETTES[effective]
  const accent =
    effective === 'chrome-gold'
      ? PALETTES.gold
      : effective === 'chrome' || effective === 'silver' || effective === 'platinum'
        ? shape === 'wimbledon-women' || shape === 'meisterschale'
          ? PALETTES.gold
          : PALETTES.platinum
        : effective === 'gold' || effective === 'bronze' || effective === 'rose-gold'
          ? primary
          : PALETTES.gold
  const detail = effective === 'bronze' ? '#fff0de' : effective === 'gold' ? '#fff7d4' : '#f4f7fb'
  const engraving =
    effective === 'gold'
      ? '#624006'
      : effective === 'bronze'
        ? '#451e06'
        : effective === 'rose-gold'
          ? '#5b2b1d'
          : '#2b313a'
  return { primary, accent, detail, engraving }
}

function CupArtwork({
  shape,
  mainFill,
  vertFill,
  accentFill,
  darkFill,
  stroke,
  engraving,
}: {
  shape: TrophyShape
  mainFill: string
  vertFill: string
  accentFill: string
  darkFill: string
  stroke: string
  engraving: string
}) {
  switch (shape) {
    case 'ao-men':
      return (
        <g stroke={stroke} strokeWidth="1.8" strokeLinejoin="round">
          {/* Stepped silver base */}
          <path d="M84 202h72l5 12H79z" fill={vertFill} />
          <path d="M92 184h56l6 18H86z" fill={mainFill} />
          <path d="M104 156h32l6 28H98z" fill={vertFill} />
          {/* Double-scroll handles */}
          <path d="M76 92C44 68 38 124 68 142c11 6 20 2 24-4" fill="none" stroke={mainFill} strokeWidth="7.5" strokeLinecap="round" />
          <path d="M164 92c32-24 38 32 8 50-11 6-20 2-24-4" fill="none" stroke={mainFill} strokeWidth="7.5" strokeLinecap="round" />
          <path d="M75 96c-22-14-24 22-4 34" fill="none" stroke={stroke} strokeWidth="1.4" />
          <path d="M165 96c22-14 24 22 4 34" fill="none" stroke={stroke} strokeWidth="1.4" />
          {/* Wide amphora bowl */}
          <path d="M68 78h104l-4 18c-3 36-20 56-48 62-28-6-45-26-48-62z" fill={mainFill} />
          <ellipse cx="120" cy="78" rx="52" ry="9" fill={vertFill} />
          {/* Gadrooning & frieze bands */}
          <path d="M75 104h90" stroke={engraving} strokeWidth="1.4" opacity="0.7" />
          {[90, 102, 114, 126, 138, 150].map(x => (
            <path key={x} d={`M${x} 112v28`} stroke={engraving} strokeWidth="1.4" opacity="0.55" />
          ))}
        </g>
      )

    case 'ao-women':
      return (
        <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          <path d="M84 202h72l4 12H80z" fill={vertFill} />
          <path d="M96 180h48l6 22H90z" fill={mainFill} />
          <path d="M108 148h24l5 32h-34z" fill={vertFill} />
          {/* Curved side handles */}
          <path d="M88 88c-26-14-26 30-4 44" fill="none" stroke={mainFill} strokeWidth="6.5" strokeLinecap="round" />
          <path d="M152 88c26-14 26 30 4 44" fill="none" stroke={mainFill} strokeWidth="6.5" strokeLinecap="round" />
          {/* Slender urn body */}
          <path d="M84 82h72c-4 38-16 62-36 68-20-6-32-30-36-68z" fill={mainFill} />
          {/* Domed lid with twin-handle finial */}
          <path d="M84 82c8-18 22-26 36-26s28 8 36 26z" fill={vertFill} />
          <circle cx="120" cy="48" r="8" fill={mainFill} />
          <path d="M112 48c-7-10-4-18 4-16M128 48c7-10 4-18-4-16" fill="none" stroke={mainFill} strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )

    case 'rg-men':
      return (
        <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          {/* Dark marble square-stepped plinth */}
          <path d="M74 190h92l4 24H70z" fill={darkFill} />
          <path d="M80 174h80l3 16H77z" fill={darkFill} />
          <rect x="82" y="168" width="76" height="7" rx="2" fill={vertFill} />
          {/* Swan-neck handles */}
          <path d="M76 92c-34-8-38 36-10 50 10 5 18 2 22-4" fill="none" stroke={mainFill} strokeWidth="6.8" strokeLinecap="round" />
          <path d="M164 92c34-8 38 36 10 50-10 5-18 2-22-4" fill="none" stroke={mainFill} strokeWidth="6.8" strokeLinecap="round" />
          {/* Wide shallow ribbed bowl + stem */}
          <path d="M106 146h28l5 22h-38z" fill={vertFill} />
          <path d="M62 90h116c-6 36-24 54-58 58-34-4-52-22-58-58z" fill={mainFill} />
          <ellipse cx="120" cy="90" rx="58" ry="9" fill={vertFill} />
          {/* Laurel/acanthus collar relief */}
          <path d="M74 102c18 5 74 5 92 0" fill="none" stroke={engraving} strokeWidth="2.2" strokeDasharray="4 4" />
        </g>
      )

    case 'rg-women':
      return (
        <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          <path d="M78 188h84l4 26H74z" fill={darkFill} />
          <rect x="84" y="182" width="72" height="7" rx="2" fill={vertFill} />
          <path d="M107 152h26l5 30h-36z" fill={vertFill} />
          {/* Sweeping handles */}
          <path d="M86 86c-26 4-28 40-4 52" fill="none" stroke={mainFill} strokeWidth="6" strokeLinecap="round" />
          <path d="M154 86c26 4 28 40 4 52" fill="none" stroke={mainFill} strokeWidth="6" strokeLinecap="round" />
          {/* Tall fluted chalice */}
          <path d="M78 82h84l-6 44c-4 18-16 28-36 30-20-2-32-12-36-30z" fill={mainFill} />
          {/* Domed stepped lid with finial */}
          <path d="M78 82c8-20 22-28 42-28s34 8 42 28z" fill={vertFill} />
          <ellipse cx="120" cy="48" rx="10" ry="7" fill={mainFill} />
          <circle cx="120" cy="36" r="5" fill={vertFill} />
        </g>
      )

    case 'wimbledon-men':
      return (
        <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          {/* Dark marble plinth with silver collar band */}
          <path d="M78 186h84l5 28H73z" fill={darkFill} />
          <rect x="76" y="196" width="88" height="7" rx="2" fill={vertFill} />
          {/* Stem & collar */}
          <path d="M107 152h26l6 34h-38z" fill={mainFill} />
          <ellipse cx="120" cy="156" rx="18" ry="5" fill={accentFill} />
          {/* S-scroll handles */}
          <path d="M86 86c-26-16-30 28-6 44 10 6 16 14 14 22" fill="none" stroke={mainFill} strokeWidth="6" strokeLinecap="round" />
          <path d="M154 86c26-16 30 28 6 44-10 6-16 14-14 22" fill="none" stroke={mainFill} strokeWidth="6" strokeLinecap="round" />
          {/* Polished 18k gold chalice */}
          <path d="M82 82h76l-5 44c-4 18-16 26-33 28-17-2-29-10-33-28z" fill={mainFill} />
          <path d="M82 82c7-16 21-24 38-24s31 8 38 24z" fill={accentFill} />
          {/* Iconic pineapple finial */}
          <ellipse cx="120" cy="44" rx="11" ry="14" fill={mainFill} />
          <path d="M113 38l14 12M127 38l-14 12" stroke={engraving} strokeWidth="1.3" opacity="0.7" />
          <path d="M120 22l-5 10h10zM112 27l6 8-8 2zM128 27l-6 8 8 2z" fill={accentFill} />
        </g>
      )

    case 'us-men':
    case 'us-women': {
      const wide = shape === 'us-women' ? 4 : 0
      return (
        <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          <path d="M84 200h72l5 14H79z" fill={vertFill} />
          <path d="M94 182h52l5 18H89z" fill={mainFill} />
          <path d="M108 152h24l6 30h-36z" fill={vertFill} />
          {/* Double-curl handles */}
          <path d={`M${80 - wide} 88c-30-16-32 32-6 48 10 6 18 2 22-4`} fill="none" stroke={mainFill} strokeWidth="6.2" strokeLinecap="round" />
          <path d={`M${160 + wide} 88c30-16 32 32 6 48-10 6-18 2-22-4`} fill="none" stroke={mainFill} strokeWidth="6.2" strokeLinecap="round" />
          {/* Tall stepped sterling chalice */}
          <path d={`M${76 - wide} 84h${88 + wide * 2}l-6 44c-4 18-17 26-38 28-21-2-34-10-38-28z`} fill={mainFill} />
          {/* Domed cover with urn finial */}
          <path d={`M${76 - wide} 84c9-18 23-26 ${44 + wide}-26s35 8 ${44 + wide} 26z`} fill={vertFill} />
          <ellipse cx="120" cy="48" rx="8" ry="10" fill={mainFill} />
          <circle cx="120" cy="34" r="4.5" fill={vertFill} />
        </g>
      )
    }

    case 'ucl':
      return (
        <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          {/* Dark obsidian & silver stepped plinth */}
          <path d="M80 186h80l5 28H75z" fill={darkFill} />
          <rect x="78" y="196" width="84" height="5" rx="1.5" fill={vertFill} />
          <path d="M104 156h32l6 30H98z" fill={vertFill} />
          {/* Iconic oversized "big ears" upward-sweeping twin handles */}
          <path d="M82 78C46 38 30 78 46 122c10 26 28 40 50 42" fill="none" stroke={mainFill} strokeWidth="8.5" strokeLinecap="round" />
          <path d="M158 78c36-40 52 0 36 44-10 26-28 40-50 42" fill="none" stroke={mainFill} strokeWidth="8.5" strokeLinecap="round" />
          <path d="M78 82c-24-24-36 6-24 36" fill="none" stroke={stroke} strokeWidth="1.3" opacity="0.65" />
          <path d="M162 82c24-24 36 6 24 36" fill="none" stroke={stroke} strokeWidth="1.3" opacity="0.65" />
          {/* Tall mirror-chrome amphora cup with wide flared lip */}
          <path d="M72 60h96l-8 22c-3 40-15 68-40 76-25-8-37-36-40-76z" fill={mainFill} />
          <ellipse cx="120" cy="60" rx="48" ry="8" fill={vertFill} />
          {/* Collar band & star-crest relief */}
          <path d="M83 96h74" stroke={engraving} strokeWidth="1.6" opacity="0.65" />
          <polygon points="120,104 124,114 134,114 126,120 129,130 120,124 111,130 114,120 106,114 116,114" fill={accentFill} />
        </g>
      )

    case 'host-trophy':
      return (
        <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          {/* Dark obsidian stepped plinth + metallic nameplate */}
          <path d="M76 180h88l6 34H70z" fill={darkFill} />
          <rect x="84" y="189" width="72" height="16" rx="3" fill={accentFill} />
          <path d="M94 197h52" stroke={engraving} strokeWidth="1.8" opacity="0.7" />
          {/* Geometric wing-handles */}
          <path d="M98 150L52 60l18-10 26 76z" fill={accentFill} />
          <path d="M142 150l46-90-18-10-26 76z" fill={accentFill} />
          {/* Sleek modern tapered cup */}
          <path d="M76 58h88l-16 86c-3 12-12 20-28 22-16-2-25-10-28-22z" fill={mainFill} />
          <ellipse cx="120" cy="58" rx="44" ry="7" fill={vertFill} />
          <path d="M108 164h24l4 16H104z" fill={vertFill} />
          {/* Front star emblem */}
          <polygon points="120,88 125,99 137,100 128,108 131,120 120,113 109,120 112,108 103,100 115,99" fill={accentFill} />
        </g>
      )

    case 'atp-finals':
      return (
        <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          <path d="M80 186h80l5 26H75z" fill={darkFill} />
          <path d="M112 186C96 130 82 72 90 34l20 12c-4 40 4 94 12 140z" fill={mainFill} />
          <path d="M128 186c16-56 30-114 22-152l-20 12c4 40-4 94-12 140z" fill={vertFill} />
          <path d="M98 186c-20-48-34-98-20-136l16 14c-8 38 2 84 14 122z" fill={vertFill} />
          <path d="M142 186c20-48 34-98 20-136l-16 14c8 38-2 84-14 122z" fill={mainFill} />
        </g>
      )

    case 'cup':
    default:
      return (
        <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
          <path d="M82 190h76l5 24H77z" fill={darkFill} />
          <rect x="82" y="198" width="76" height="6" rx="1.5" fill={vertFill} />
          <path d="M106 150h28l6 40h-40z" fill={vertFill} />
          <path d="M80 74c-30-10-32 34-6 48 10 5 18 2 22-4" fill="none" stroke={mainFill} strokeWidth="6.8" strokeLinecap="round" />
          <path d="M160 74c30-10 32 34 6 48-10 5-18 2-22-4" fill="none" stroke={mainFill} strokeWidth="6.8" strokeLinecap="round" />
          <path d="M74 62h92l-6 54c-4 22-17 34-40 36-23-2-36-14-40-36z" fill={mainFill} />
          <ellipse cx="120" cy="62" rx="46" ry="8" fill={vertFill} />
        </g>
      )
  }
}

export function TrophyImage({
  shape,
  finish,
  label,
}: {
  shape: TrophyShape
  finish?: TrophyFinish
  label?: string
}) {
  const rawUid = useId()
  const uid = 'tv-' + rawUid.replace(/[^a-zA-Z0-9_-]/g, '')
  const palette = resolvePalette(shape, finish)

  const mainFill = `url(#${uid}-main)`
  const vertFill = `url(#${uid}-vert)`
  const accentFill = `url(#${uid}-accent)`
  const darkFill = `url(#${uid}-dark)`
  const greenFill = `url(#${uid}-green)`
  const blueFill = `url(#${uid}-blue)`
  const burgundyFill = `url(#${uid}-burgundy)`

  const stroke = palette.primary[5]
  const engraving = palette.engraving

  function renderShape() {
    switch (shape) {
      case 'wimbledon-women':
        return (
          <g stroke={stroke} strokeWidth="1.7">
            <circle cx="120" cy="120" r="88" fill={mainFill} />
            <circle cx="120" cy="120" r="76" fill="none" stroke={accentFill} strokeWidth="4.5" />
            <circle cx="120" cy="120" r="61" fill={vertFill} />
            <circle cx="120" cy="120" r="46" fill="none" stroke={accentFill} strokeWidth="3.5" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map(deg => {
              const rad = (deg * Math.PI) / 180
              const cx = 120 + Math.cos(rad) * 62
              const cy = 120 + Math.sin(rad) * 62
              return <circle key={deg} cx={cx} cy={cy} r="7.5" fill={accentFill} />
            })}
            {[0, 90, 180, 270].map(deg => {
              const rad = (deg * Math.PI) / 180
              const cx = 120 + Math.cos(rad) * 32
              const cy = 120 + Math.sin(rad) * 32
              return <circle key={deg} cx={cx} cy={cy} r="5.5" fill={accentFill} />
            })}
            <circle cx="120" cy="120" r="14" fill={accentFill} />
            <circle cx="120" cy="120" r="6" fill={palette.detail} stroke="none" opacity="0.65" />
          </g>
        )

      case 'meisterschale':
        return (
          <g stroke={stroke} strokeWidth="1.6">
            {/* Sterling-silver / chrome outer championship salver */}
            <circle cx="120" cy="120" r="90" fill={mainFill} />
            <circle cx="120" cy="120" r="78" fill="none" stroke={vertFill} strokeWidth="6" />
            <circle cx="120" cy="120" r="64" fill={vertFill} />
            <circle cx="120" cy="120" r="50" fill="none" stroke={accentFill} strokeWidth="3.5" />
            <circle cx="120" cy="120" r="36" fill={mainFill} />
            {/* Radial engraved champion plaques */}
            {Array.from({ length: 12 }, (_, idx) => {
              const angle = idx * 30
              return (
                <rect
                  key={idx}
                  x="114"
                  y="36"
                  width="12"
                  height="16"
                  rx="2.5"
                  fill={mainFill}
                  stroke={engraving}
                  strokeWidth="1"
                  transform={`rotate(${angle} 120 120)`}
                />
              )
            })}
            {/* Central green malachite/tourmaline cabochon sunburst framed in 18k gold studs */}
            <circle cx="120" cy="120" r="24" fill={accentFill} />
            {Array.from({ length: 12 }, (_, idx) => {
              const rad = (idx * 30 * Math.PI) / 180
              return <circle key={idx} cx={120 + Math.cos(rad) * 20} cy={120 + Math.sin(rad) * 20} r="2.7" fill={accentFill} stroke={engraving} strokeWidth="0.8" />
            })}
            <circle cx="120" cy="120" r="14" fill={greenFill} stroke={accentFill} strokeWidth="2.5" />
            <ellipse cx="115" cy="115" rx="4.5" ry="3" fill="#b4f5d6" stroke="none" opacity="0.55" />
          </g>
        )

      case 'world-cup':
        return (
          <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
            {/* Base with two deep green malachite bands */}
            <path d="M84 188h72l5 26H79z" fill={mainFill} />
            <rect x="81" y="202" width="78" height="6.5" rx="2" fill={greenFill} />
            <rect x="83" y="191" width="74" height="6.5" rx="2" fill={greenFill} />
            {/* Sculpted spiraling base & sweeping supporting figures */}
            <path d="M94 188c6-34 2-62-16-86-8-11-4-24 10-24 14 0 22 24 32 34 10-10 18-34 32-34 14 0 18 13 10 24-18 24-22 52-16 86z" fill={mainFill} />
            <path d="M98 186c8-28 6-52-8-76M142 186c-8-28-6-52 8-76" fill="none" stroke={engraving} strokeWidth="1.6" opacity="0.65" />
            {/* Raised terrestrial globe with landmass reliefs */}
            <circle cx="120" cy="64" r="34" fill={vertFill} />
            <path d="M100 48c9-6 20-4 24 6 4 8-4 14-12 16-8 2-18-8-12-22z" fill={accentFill} opacity="0.9" />
            <path d="M130 42c10 2 16 14 12 24-3 8-12 10-18 4-5-6-2-22 6-28z" fill={accentFill} opacity="0.9" />
            <path d="M108 74c8-2 16 4 14 14-2 6-10 8-16 2-4-4-2-14 2-16z" fill={accentFill} opacity="0.9" />
          </g>
        )

      case 'larry-obrien':
        return (
          <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
            {/* Stepped obsidian & gold-trimmed plinth */}
            <path d="M74 186h92l6 28H68z" fill={darkFill} />
            <rect x="76" y="192" width="88" height="4" rx="1.5" fill={accentFill} />
            <rect x="82" y="182" width="76" height="5" rx="1.5" fill={mainFill} />
            {/* Tapered angled gold hoop/net column */}
            <path d="M88 182l12-62 42-6 10 68z" fill={vertFill} />
            <path d="M96 122l44-4-16 62-22 2z" fill="none" stroke={engraving} strokeWidth="1.3" opacity="0.65" />
            <path d="M102 122l26 58M136 118l-28 62" stroke={engraving} strokeWidth="1.3" opacity="0.65" />
            {/* Rim ring */}
            <ellipse cx="121" cy="116" rx="28" ry="6" fill={mainFill} />
            {/* Grooved 18k gold basketball */}
            <circle cx="126" cy="70" r="37" fill={mainFill} />
            <path d="M89 70h74" fill="none" stroke={engraving} strokeWidth="2.2" />
            <path d="M126 33v74" fill="none" stroke={engraving} strokeWidth="2.2" />
            <path d="M101 42c16 14 16 42 0 56" fill="none" stroke={engraving} strokeWidth="2" />
            <path d="M151 42c-16 14-16 42 0 56" fill="none" stroke={engraving} strokeWidth="2" />
          </g>
        )

      case 'ibjjf-medal':
        return (
          <g stroke={stroke} strokeWidth="1.6" strokeLinejoin="round">
            {/* Royal-blue V-ribbon + black-belt bar */}
            <path d="M68 24h28l28 62H96z" fill={blueFill} />
            <path d="M172 24h-28l-28 62h28z" fill={blueFill} />
            <rect x="97" y="72" width="46" height="12" rx="2" fill={darkFill} />
            <rect x="115" y="72" width="10" height="12" fill={burgundyFill} />
            {/* Metallic bale clasp */}
            <rect x="109" y="82" width="22" height="14" rx="4" fill={mainFill} />
            {/* Beaded laurel outer rim & brushed inner medallion */}
            <circle cx="120" cy="148" r="56" fill={mainFill} />
            <circle cx="120" cy="148" r="47" fill={vertFill} />
            <circle cx="120" cy="148" r="37" fill={mainFill} />
            {Array.from({ length: 20 }, (_, i) => {
              const rad = (i * 18 * Math.PI) / 180
              return <circle key={i} cx={120 + Math.cos(rad) * 42} cy={148 + Math.sin(rad) * 42} r="2.2" fill={accentFill} stroke="none" />
            })}
            {/* Central championship shield/belt crest */}
            <path d="M104 132h32v18c0 12-16 20-16 20s-16-8-16-20z" fill={accentFill} />
            <rect x="105" y="143" width="30" height="7" fill={darkFill} />
          </g>
        )

      case 'marathon-medal':
        return (
          <g stroke={stroke} strokeWidth="1.6" strokeLinejoin="round">
            {/* Wide slate-blue & burgundy-trimmed V-ribbon */}
            <path d="M64 24h32l28 62H94z" fill={blueFill} />
            <path d="M176 24h-32l-28 62h30z" fill={blueFill} />
            <path d="M64 24h8l29 62h-7z" fill={burgundyFill} />
            <path d="M176 24h-8l-29 62h7z" fill={burgundyFill} />
            <rect x="107" y="80" width="26" height="14" rx="4" fill={mainFill} />
            {/* Chamfered medallion & track rings */}
            <circle cx="120" cy="148" r="57" fill={mainFill} />
            <circle cx="120" cy="148" r="49" fill="none" stroke={engraving} strokeWidth="1.4" strokeDasharray="3 3" />
            <circle cx="120" cy="148" r="43" fill={vertFill} />
            {/* Brandenburg Gate architectural relief */}
            <rect x="90" y="164" width="60" height="6" rx="1" fill={mainFill} />
            {[95, 104, 113, 123, 132, 141].map(x => (
              <rect key={x} x={x} y="136" width="4.5" height="28" fill={mainFill} />
            ))}
            <rect x="91" y="129" width="58" height="7" rx="1" fill={mainFill} />
            <rect x="105" y="122" width="30" height="7" rx="1" fill={accentFill} />
            <path d="M111 122l4-8h10l4 8z" fill={mainFill} />
          </g>
        )

      case 'gamification-medal':
        return (
          <g stroke={stroke} strokeWidth="1.6" strokeLinejoin="round">
            {/* Sporty burgundy & slate-blue V-ribbon */}
            <path d="M68 24h28l28 62H96z" fill={burgundyFill} />
            <path d="M172 24h-28l-28 62h28z" fill={blueFill} />
            <circle cx="120" cy="86" r="8" fill="none" stroke={accentFill} strokeWidth="4" />
            {/* Double-beveled championship medal + laurel studs */}
            <circle cx="120" cy="148" r="57" fill={mainFill} />
            <circle cx="120" cy="148" r="48" fill={accentFill} />
            <circle cx="120" cy="148" r="39" fill={vertFill} />
            {Array.from({ length: 16 }, (_, i) => {
              const rad = (i * 22.5 * Math.PI) / 180
              return <circle key={i} cx={120 + Math.cos(rad) * 43.5} cy={148 + Math.sin(rad) * 43.5} r="2.5" fill={mainFill} stroke="none" />
            })}
            {/* Central star emblem */}
            <polygon
              points="120,122 127,138 145,140 132,152 135,170 120,161 105,170 108,152 95,140 113,138"
              fill={mainFill}
            />
          </g>
        )

      case 'certificate':
        return (
          <g stroke={stroke} strokeWidth="1.6" strokeLinejoin="round">
            {/* Bevelled obsidian backing frame */}
            <rect x="24" y="44" width="192" height="148" rx="11" fill={darkFill} />
            {/* Raised inner metallic plate */}
            <rect x="34" y="54" width="172" height="128" rx="6" fill={mainFill} />
            {/* Inner decorative border */}
            <rect x="43" y="63" width="154" height="110" rx="3" fill="none" stroke={accentFill} strokeWidth="2.5" />
            {/* Corner rosettes */}
            {[[48, 68], [192, 68], [48, 168], [192, 168]].map(([cx, cy], idx) => (
              <circle key={idx} cx={cx} cy={cy} r="3.8" fill={accentFill} />
            ))}
            {/* Engraved certificate lines */}
            <rect x="68" y="82" width="104" height="7" rx="3.5" fill={engraving} opacity="0.72" stroke="none" />
            <rect x="82" y="96" width="76" height="4.5" rx="2.2" fill={accentFill} stroke="none" />
            <rect x="62" y="114" width="116" height="4" rx="2" fill={engraving} opacity="0.45" stroke="none" />
            <rect x="62" y="125" width="92" height="4" rx="2" fill={engraving} opacity="0.45" stroke="none" />
            <rect x="62" y="144" width="54" height="3.5" rx="1.7" fill={engraving} opacity="0.5" stroke="none" />
            {/* Embossed wax/foil seal + ribbon tails */}
            <path d="M159 152l-6 26 9-5 6 7 3-26z" fill={burgundyFill} />
            <path d="M170 152l5 26 6-7 9 5-7-24z" fill={burgundyFill} />
            <circle cx="166" cy="146" r="16" fill={accentFill} />
            <polygon points="166,136 169,143 176,143 170,148 172,155 166,151 160,155 162,148 156,143 163,143" fill={mainFill} />
          </g>
        )

      case 'pan-medal':
        return (
          <g stroke={stroke} strokeWidth="1.6" strokeLinejoin="round">
            <path d="M70 26h28l26 60H96z" fill={blueFill} />
            <path d="M170 26h-28l-26 60h28z" fill={blueFill} />
            <circle cx="120" cy="148" r="56" fill={mainFill} />
            <circle cx="120" cy="148" r="47" fill={vertFill} />
            <circle cx="120" cy="148" r="38" fill={mainFill} />
            <rect x="102" y="132" width="36" height="12" rx="2" fill={accentFill} />
            <rect x="112" y="148" width="16" height="24" rx="2" fill={accentFill} />
          </g>
        )

      case 'shield':
        return (
          <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
            <path d="M84 190h72l4 24H80z" fill={darkFill} />
            <path d="M108 164h24l4 26h-32z" fill={vertFill} />
            <path d="M120 34l54 16v58c0 38-22 60-54 74-32-14-54-36-54-74V50z" fill={mainFill} />
            <path d="M120 48l41 12v46c0 30-16 48-41 60-25-12-41-30-41-60V60z" fill={vertFill} />
            <path d="M96 84l48 42M144 84l-48 42" stroke={engraving} strokeWidth="5.5" strokeLinecap="round" opacity="0.65" />
          </g>
        )

      case 'medal':
        return (
          <g stroke={stroke} strokeWidth="1.7" strokeLinejoin="round">
            <path d="M84 190h72l4 24H80z" fill={darkFill} />
            <path d="M108 164h24l4 26h-32z" fill={vertFill} />
            <circle cx="120" cy="108" r="58" fill={mainFill} />
            <circle cx="120" cy="108" r="47" fill={vertFill} />
            <path d="M98 92l22 18 22-18M98 112l22 18 22-18" fill="none" stroke={engraving} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
          </g>
        )

      default:
        return (
          <CupArtwork
            shape={shape}
            mainFill={mainFill}
            vertFill={vertFill}
            accentFill={accentFill}
            darkFill={darkFill}
            stroke={stroke}
            engraving={engraving}
          />
        )
    }
  }

  return (
    <svg
      viewBox="0 0 240 240"
      className="sp-trophy-svg"
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {label && <title>{label}</title>}
      <defs>
        <linearGradient id={`${uid}-main`} x1="12%" y1="6%" x2="88%" y2="94%">
          <stop offset="0%" stopColor={palette.primary[0]} />
          <stop offset="24%" stopColor={palette.primary[1]} />
          <stop offset="52%" stopColor={palette.primary[2]} />
          <stop offset="76%" stopColor={palette.primary[3]} />
          <stop offset="100%" stopColor={palette.primary[4]} />
        </linearGradient>
        <linearGradient id={`${uid}-vert`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={palette.primary[1]} />
          <stop offset="45%" stopColor={palette.primary[4]} />
          <stop offset="78%" stopColor={palette.primary[2]} />
          <stop offset="100%" stopColor={palette.primary[3]} />
        </linearGradient>
        <linearGradient id={`${uid}-accent`} x1="10%" y1="10%" x2="90%" y2="90%">
          <stop offset="0%" stopColor={palette.accent[0]} />
          <stop offset="30%" stopColor={palette.accent[1]} />
          <stop offset="62%" stopColor={palette.accent[2]} />
          <stop offset="84%" stopColor={palette.accent[3]} />
          <stop offset="100%" stopColor={palette.accent[4]} />
        </linearGradient>
        <linearGradient id={`${uid}-dark`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#4c5059" />
          <stop offset="38%" stopColor="#262930" />
          <stop offset="75%" stopColor="#121418" />
          <stop offset="100%" stopColor="#323640" />
        </linearGradient>
        <linearGradient id={`${uid}-green`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38b282" />
          <stop offset="45%" stopColor="#14734e" />
          <stop offset="82%" stopColor="#083d29" />
          <stop offset="100%" stopColor="#1f8c62" />
        </linearGradient>
        <linearGradient id={`${uid}-blue`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#457bd4" />
          <stop offset="52%" stopColor="#20458a" />
          <stop offset="100%" stopColor="#102552" />
        </linearGradient>
        <linearGradient id={`${uid}-burgundy`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#d1544a" />
          <stop offset="52%" stopColor="#8f2922" />
          <stop offset="100%" stopColor="#521410" />
        </linearGradient>
        <radialGradient id={`${uid}-glow`} cx="50%" cy="46%" r="48%">
          <stop offset="0%" stopColor={palette.detail} stopOpacity="0.22" />
          <stop offset="65%" stopColor={palette.detail} stopOpacity="0.06" />
          <stop offset="100%" stopColor={palette.detail} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="120" cy="116" r="96" fill={`url(#${uid}-glow)`} />
      {renderShape()}
    </svg>
  )
}

export function TrophyViewer({
  shape,
  title,
  finish,
  plaqueLines,
  modelUrl,
}: {
  shape: TrophyShape
  title: string
  finish?: TrophyFinish
  plaqueLines?: readonly string[]
  modelUrl?: string
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<ReturnType<typeof createTrophyScene>>(null)
  const angle = useRef(initialAngle(shape))
  const velocity = useRef({ yaw: 0, pitch: 0 })
  const frame = useRef(0)
  const inertiaFrame = useRef(0)
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const instructions = useId()
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading')
  const [dragging, setDragging] = useState(false)
  const [tilt, setTilt] = useState(() => initialAngle(shape))

  const ready = status === 'ready'
  const fallback = status === 'fallback'
  const interactive = ready || fallback
  const plaqueKey = plaqueLines?.join('\n') ?? ''

  function stopInertia() {
    if (inertiaFrame.current) {
      cancelAnimationFrame(inertiaFrame.current)
      inertiaFrame.current = 0
    }
    velocity.current = { yaw: 0, pitch: 0 }
  }

  function draw() {
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      scene.current?.draw(angle.current.yaw, angle.current.pitch)
    })
  }

  useEffect(() => {
    stopInertia()
    const initial = initialAngle(shape)
    angle.current = initial
    setTilt(initial)
  }, [shape])

  useEffect(() => {
    const element = canvas.current
    if (!element) return
    let active = true

    stopInertia()
    const initial = initialAngle(shape)
    angle.current = initial
    setTilt(initial)

    function setup() {
      const lines = plaqueKey ? plaqueKey.split('\n') : undefined
      void import('./trophyScene')
        .then(({ createTrophyScene }) => {
          if (!active || !element) return
          try {
            scene.current = createTrophyScene(element, shape, finish, lines, modelUrl)
          } catch {
            scene.current = null
          }
          setStatus(scene.current ? 'ready' : 'fallback')
          draw()
        })
        .catch(() => {
          if (active) setStatus('fallback')
        })
    }

    function loseContext(event: Event) {
      event.preventDefault()
      stopInertia()
      scene.current = null
      setStatus('fallback')
    }

    const resize = new ResizeObserver(draw)
    const initialize = requestAnimationFrame(setup)
    resize.observe(element)
    element.addEventListener('webglcontextlost', loseContext)
    element.addEventListener('webglcontextrestored', setup)
    return () => {
      active = false
      stopInertia()
      resize.disconnect()
      cancelAnimationFrame(initialize)
      cancelAnimationFrame(frame.current)
      frame.current = 0
      element.removeEventListener('webglcontextlost', loseContext)
      element.removeEventListener('webglcontextrestored', setup)
      scene.current?.dispose()
      scene.current = null
    }
  }, [shape, finish, plaqueKey, modelUrl])

  function rotate(yaw: number, pitch = 0) {
    angle.current.yaw = (angle.current.yaw + yaw) % fullTurn
    angle.current.pitch = Math.max(-1.06, Math.min(1.06, angle.current.pitch + pitch))
    setTilt({ yaw: angle.current.yaw, pitch: angle.current.pitch })
    draw()
  }

  function reset() {
    stopInertia()
    const initial = initialAngle(shape)
    angle.current = initial
    setTilt(initial)
    draw()
  }

  function keyRotate(event: KeyboardEvent<HTMLElement>) {
    stopInertia()
    switch (event.key) {
      case 'ArrowLeft':
        rotate(-turnStep)
        break
      case 'ArrowRight':
        rotate(turnStep)
        break
      case 'ArrowUp':
        rotate(0, turnStep)
        break
      case 'ArrowDown':
        rotate(0, -turnStep)
        break
      case 'Home':
        reset()
        break
      default:
        return
    }
    event.preventDefault()
  }

  function startDrag(event: PointerEvent<HTMLElement>) {
    if (!interactive || event.button !== 0 || drag.current) return
    stopInertia()
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDragging(true)
  }

  function dragTrophy(event: PointerEvent<HTMLElement>) {
    const point = drag.current
    if (!point || point.id !== event.pointerId) return
    const dyaw = (event.clientX - point.x) * .014
    const dpitch = (event.clientY - point.y) * .010
    velocity.current = {
      yaw: velocity.current.yaw * 0.45 + dyaw * 0.55,
      pitch: velocity.current.pitch * 0.45 + dpitch * 0.55,
    }
    rotate(dyaw, dpitch)
    point.x = event.clientX
    point.y = event.clientY
  }

  function endDrag(event: PointerEvent<HTMLElement>) {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    setDragging(false)
    const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) {
      velocity.current = { yaw: 0, pitch: 0 }
      return
    }
    const glide = () => {
      velocity.current.yaw *= 0.92
      velocity.current.pitch *= 0.88
      if (Math.abs(velocity.current.yaw) < 0.0008 && Math.abs(velocity.current.pitch) < 0.0008) {
        inertiaFrame.current = 0
        velocity.current = { yaw: 0, pitch: 0 }
        return
      }
      rotate(velocity.current.yaw, velocity.current.pitch)
      inertiaFrame.current = requestAnimationFrame(glide)
    }
    if (Math.abs(velocity.current.yaw) > 0.002 || Math.abs(velocity.current.pitch) > 0.002) {
      inertiaFrame.current = requestAnimationFrame(glide)
    }
  }

  const tiltY = Math.sin(tilt.yaw) * 34
  const tiltX = Math.max(-22, Math.min(22, -tilt.pitch * 30))
  const sheenX = 50 + Math.sin(tilt.yaw) * 34
  const sheenY = 38 - Math.sin(tilt.pitch) * 26
  const tiltStyle = {
    '--tilt-x': `${tiltX.toFixed(2)}deg`,
    '--tilt-y': `${tiltY.toFixed(2)}deg`,
    '--sheen-x': `${sheenX.toFixed(1)}%`,
    '--sheen-y': `${sheenY.toFixed(1)}%`,
  } as CSSProperties

  return (
    <figure className="sp-trophy-viewer">
      <div
        className="sp-trophy-stage"
        data-mode={status}
        data-rendered={ready}
        data-fallback={fallback}
        data-dragging={dragging}
      >
        <div
          className="sp-trophy-fallback-stage"
          role={fallback ? 'img' : undefined}
          aria-label={fallback ? `Interaktive Metall-Ansicht: ${title}` : undefined}
          aria-describedby={fallback ? instructions : undefined}
          aria-hidden={fallback ? undefined : true}
          tabIndex={fallback ? 0 : -1}
          onKeyDown={fallback ? keyRotate : undefined}
          onPointerDown={fallback ? startDrag : undefined}
          onPointerMove={fallback ? dragTrophy : undefined}
          onPointerUp={fallback ? endDrag : undefined}
          onPointerCancel={fallback ? endDrag : undefined}
          onLostPointerCapture={fallback ? endDrag : undefined}
        >
          <div className="sp-trophy-tilt-card" style={tiltStyle}>
            <TrophyImage shape={shape} finish={finish} />
            <span className="sp-trophy-sheen" aria-hidden="true" />
          </div>
        </div>
        <canvas
          ref={canvas}
          role={ready ? 'img' : undefined}
          aria-label={ready ? `3D-Ansicht: ${title}` : undefined}
          aria-describedby={ready ? instructions : undefined}
          aria-hidden={ready ? undefined : true}
          tabIndex={ready ? 0 : -1}
          onKeyDown={ready ? keyRotate : undefined}
          onPointerDown={ready ? startDrag : undefined}
          onPointerMove={ready ? dragTrophy : undefined}
          onPointerUp={ready ? endDrag : undefined}
          onPointerCancel={ready ? endDrag : undefined}
          onLostPointerCapture={ready ? endDrag : undefined}
        />
      </div>
      <figcaption className="sp-trophy-controls">
        <p id={instructions}>
          {ready
            ? 'Ziehen oder Pfeiltasten zum Drehen'
            : fallback
              ? 'Metall-Ansicht · Ziehen oder Pfeiltasten zum Drehen'
              : '3D-Ansicht wird geladen …'}
        </p>
        {interactive && (
          <div>
            <button type="button" aria-label="Nach links drehen" onClick={() => rotate(-turnStep)}>
              <RotateCcw size={19} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Nach rechts drehen" onClick={() => rotate(turnStep)}>
              <RotateCw size={19} aria-hidden="true" />
            </button>
            <button type="button" aria-label="Ansicht zurücksetzen" onClick={reset}>
              <View size={19} aria-hidden="true" />
            </button>
          </div>
        )}
      </figcaption>
    </figure>
  )
}
