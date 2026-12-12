import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const root = new URL('../../', import.meta.url)
const read = (rel) => readFileSync(new URL(rel, root), 'utf8')

test('EAS native delivery config stays aligned with iOS Xcode project and Android Gradle package', () => {
  const appJson = JSON.parse(read('app.json'))
  const easJson = JSON.parse(read('eas.json'))
  const pkgJson = JSON.parse(read('package.json'))
  const pbxproj = read('ios/Sporty.xcodeproj/project.pbxproj')
  const gradle = read('android/app/build.gradle.kts')
  const infoPlist = read('ios/Sporty/Info.plist')
  const podfile = read('ios/Podfile')

  // Minimal EAS wrapper — must NOT inject Expo/React Native runtime deps into package.json
  assert.equal(pkgJson.dependencies?.expo, undefined, 'native EAS path must not add expo runtime dep')
  assert.equal(pkgJson.dependencies?.['react-native'], undefined, 'native EAS path must not add react-native dep')

  // Project ID & identifiers match authoritative native configs
  assert.equal(appJson.expo.owner, 'sporty-de')
  assert.equal(appJson.expo.extra.eas.projectId, '45b7ddbc-a492-430d-9e21-33e00e946547')
  assert.equal(appJson.expo.ios.bundleIdentifier, 'de.sporty-app.ios')
  assert.ok(pbxproj.includes('PRODUCT_BUNDLE_IDENTIFIER = "de.sporty-app.ios"'))
  assert.equal(appJson.expo.android.package, 'de.sporty.app')
  assert.ok(gradle.includes('applicationId = "de.sporty.app"'))

  // EAS build profiles target shared Swift scheme, Xcode 27.2 image & remote auto-increment versioning
  assert.equal(easJson.cli.appVersionSource, 'remote')
  assert.equal(easJson.build.base.ios.scheme, 'Sporty')
  assert.equal(easJson.build.base.ios.image, 'macos-tahoe-26.6-xcode-27.2')
  assert.equal(easJson.build.base.android.image, 'latest')
  assert.ok(pbxproj.includes('/* Begin PBXProject section */'), 'project.pbxproj must use standard Xcode sections for EAS parser')
  assert.match(pbxproj, /knownRegions\s*=\s*\(\s*de,\s*en,\s*Base,\s*\);/, 'knownRegions must keep trailing comma for node xcode parser')
  assert.equal(easJson.build.simulator.ios.simulator, true)
  assert.equal(easJson.build.testflight.distribution, 'store')
  assert.equal(easJson.build.testflight.autoIncrement, true)
  assert.equal(easJson.build.testflight.ios.buildConfiguration, 'Release')
  assert.equal(easJson.build.production.distribution, 'store')
  assert.equal(easJson.submit.testflight.android.track, 'internal')

  // Explicit numeric CFBundleVersion so EAS remote autoIncrement updates the archived Info.plist
  assert.match(infoPlist, /<key>CFBundleVersion<\/key>\s*<string>\d+<\/string>/)
  assert.equal(infoPlist.includes('$(CURRENT_PROJECT_VERSION)'), false)

  // Minimal Podfile adapter matches iOS 18.0 deployment target without React Native pods
  assert.match(podfile, /platform :ios,\s*'18\.0'/)
  assert.match(podfile, /target 'Sporty' do/)
  assert.equal(podfile.includes('use_react_native'), false)

  // 1024x1024 AppIcon PNG present
  assert.equal(existsSync(new URL('ios/Sporty/Assets.xcassets/AppIcon.appiconset/Sporty.png', root)), true)
})

test('.easignore excludes secrets, signing keys, and build artifacts from EAS upload archives', () => {
  const easignore = read('.easignore')
  const requiredExclusions = [
    'node_modules/',
    'dist/',
    'pilot/dist/',
    '.env',
    '.env.*',
    '*.p8',
    '*.p12',
    '*.mobileprovision',
    '*.jks',
    '*.keystore',
    '*service-account*.json',
    'ios/Pods/',
    'android/.gradle/',
  ]
  for (const pattern of requiredExclusions) {
    assert.ok(
      easignore.split(/\r?\n/).some((line) => line.trim() === pattern),
      `.easignore must exclude ${pattern}`,
    )
  }
})

test('native iOS app provides Apple Guideline 1.2 UGC reporting, blocking, guidelines consent, and safety info', () => {
  const apiSwift = read('ios/Sporty/SportyAPI.swift')
  const feedSwift = read('ios/Sporty/SportFeedView.swift')
  const appSwift = read('ios/Sporty/SportyApp.swift')

  assert.ok(apiSwift.includes('community/posts/\\(postId)/report'), 'SportyAPI must expose post reporting endpoint')
  assert.ok(apiSwift.includes('community/blocks'), 'SportyAPI must expose user blocking endpoint')
  assert.ok(apiSwift.includes('final class SportySafetyStore'), 'SportyAPI must persist local safety/block/guidelines state')

  assert.ok(feedSwift.includes('Beitrag melden'), 'Feed must allow reporting posts')
  assert.ok(!feedSwift.includes('try? await api.reportPost'), 'Report failures must not be ignored')
  assert.ok(feedSwift.includes('Kommentar ausblenden'), 'Comments sheet must allow hiding comments')
  assert.ok(feedSwift.includes('blockieren'), 'Feed and comments must allow blocking users')
  assert.ok(feedSwift.includes('hasAcceptedGuidelines'), 'Commenting/profile setup must require community guidelines acceptance')

  assert.ok(appSwift.includes('struct SafetyAndInfoView'), 'App must provide in-app Safety, Privacy & Guidelines sheet')
  assert.ok(appSwift.includes('Lokale Sitzung & Daten zurücksetzen'), 'App must let users reset local guest session data')
})

test('native iOS overhaul ships modular SwiftUI architecture, bundled shared data, MapKit, SceneKit PBR 3D trophies, and contextual permissions', () => {
  const pbxproj = read('ios/Sporty.xcodeproj/project.pbxproj')
  const infoPlist = read('ios/Sporty/Info.plist')
  const appSwift = read('ios/Sporty/SportyApp.swift')
  const designSwift = read('ios/Sporty/SportyDesignSystem.swift')
  const stateSwift = read('ios/Sporty/SportyState.swift')
  const feedSwift = read('ios/Sporty/SportFeedView.swift')
  const discoverSwift = read('ios/Sporty/DiscoverPlacesView.swift')
  const profileSwift = read('ios/Sporty/ProfileAndTrophiesView.swift')
  const messagesSwift = read('ios/Sporty/MessagesView.swift')
  const roundsSwift = read('ios/Sporty/RoundViews.swift')

  for (const file of [
    'SportyDesignSystem.swift',
    'SportyState.swift',
    'SportySharedData.swift',
    'ProfileAndTrophiesView.swift',
    'MessagesView.swift',
    'rankings.json',
    'tournaments.json',
    'trophies.json',
    'sport-groups.json',
  ]) {
    assert.ok(pbxproj.includes(file), `project.pbxproj must reference ${file}`)
  }

  for (const key of [
    'NSCalendarsWriteOnlyAccessUsageDescription',
    'NSLocationWhenInUseUsageDescription',
    'NSPhotoLibraryUsageDescription',
  ]) {
    assert.ok(infoPlist.includes(key), `Info.plist must declare ${key}`)
  }

  assert.ok(designSwift.includes('.glassEffect('), 'Design system must use native iOS 26 Liquid Glass with availability check')
  assert.ok(designSwift.includes('accessibilityReduceTransparency'), 'Design system must respect Reduce Transparency')
  assert.ok(designSwift.includes('struct SportyCachedImage'), 'Design system must provide bounded cached image renderer')

  assert.ok(appSwift.includes('FloatingNavBarGlassModifier'), 'App must render 5-slot floating bottom tab bar')
  assert.ok(appSwift.includes('struct SportSwitcherSheet'), 'App must keep Sport Switcher in bottom navigation')
  assert.ok(appSwift.includes('struct SportyOnboardingView'), 'App must provide guest-first onboarding without login wall')
  assert.ok(stateSwift.includes('isDemoMode'), 'App state must support transparent Demo Mode')

  assert.ok(feedSwift.includes('struct CreatePostSheet'), 'Feed must support native post creation')
  assert.ok(feedSwift.includes('struct MediaLightboxView'), 'Feed must support pinch-to-zoom media lightbox')
  assert.ok(feedSwift.includes('onTapGesture(count: 2)'), 'Feed must support double-tap like')

  assert.ok(discoverSwift.includes('import MapKit'), 'Discover must use native MapKit')
  assert.ok(discoverSwift.includes('struct SportyVenueMapView'), 'Discover must provide native clustered MapKit view')

  assert.ok(profileSwift.includes('import SceneKit'), 'Trophy showcase must use native 3D PBR rendering')
  assert.ok(profileSwift.includes('struct Trophy3DStageView'), 'Trophy showcase must provide interactive 3D trophy stage')
  assert.ok(profileSwift.includes('struct ProfileView'), 'App must provide Instagram-inspired Profile view')

  assert.ok(messagesSwift.includes('struct MessagesInboxView'), 'App must separate private DM inbox from public comments')
  assert.ok(messagesSwift.includes('struct DirectChatView'), 'App must provide 1:1 direct message chat')

  assert.ok(roundsSwift.includes('struct ScheduleNextRoundSheet'), 'Rounds must support scheduling follow-up rounds')
  assert.ok(roundsSwift.includes('struct CalendarEventEditorSheet'), 'Rounds must support native EventKit calendar export')
})

test('Swift reads bundled rankings, keeps original ranks in search and accepts link-only sources', {
  skip: process.platform !== 'darwin',
}, async () => {
  const { execFileSync } = await import('node:child_process')
  const swift = read('ios/Sporty/SportySharedData.swift').split('// MARK: - Tournaments')[0]
  const catalog = JSON.parse(read('shared/rankings.json'))
  const rows = Object.values(catalog.sports).flat().reduce((n, b) => n + (b.rows?.length ?? 0), 0)
  execFileSync('swift', ['-'], { cwd: root, input: swift + `
    let data = try Data(contentsOf: URL(fileURLWithPath: "shared/rankings.json"))
    let doc = try JSONDecoder().decode(RankingsDocument.self, from: data)
    let boards = doc.sports.values.flatMap { $0 }
    precondition(boards.reduce(0) { $0 + $1.entries.count } == ${rows})
    for board in boards {
        for (index, row) in board.entries.enumerated() {
            precondition(board.ranks(matching: row.name).contains(index))
        }
    }
    let link = #"{"id":"test","label":"Test","category":"Test","organisation":"Org","source":"Org","href":"https://example.org"}"#
    let board = try JSONDecoder().decode(RankingBoard.self, from: Data(link.utf8))
    precondition(board.entries.isEmpty && board.url != nil)
  ` })
})
