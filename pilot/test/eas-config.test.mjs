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
