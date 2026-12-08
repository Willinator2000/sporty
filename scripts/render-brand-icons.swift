import AppKit

// Run from the repository root with: swift scripts/render-brand-icons.swift
private struct Palette {
    let background: UInt32
    let foreground: UInt32
}

private let standard = Palette(background: 0x12161C, foreground: 0xFFAD73)
private let tennis = Palette(background: 0x44291F, foreground: 0xFFD4B3)
private let bjj = Palette(background: 0x1C2C47, foreground: 0xC6DCFF)

private func color(_ rgb: UInt32) -> CGColor {
    CGColor(
        srgbRed: CGFloat((rgb >> 16) & 255) / 255,
        green: CGFloat((rgb >> 8) & 255) / 255,
        blue: CGFloat(rgb & 255) / 255,
        alpha: 1
    )
}

// Two opposing bends share the same contour. The open channel keeps them
// distinct after downsampling and the full mark fits inside a maskable icon.
private let lane: CGPath = {
    let path = CGMutablePath()
    path.move(to: CGPoint(x: -31, y: -7))
    path.addCurve(to: CGPoint(x: 2, y: -31), control1: CGPoint(x: -26, y: -22), control2: CGPoint(x: -14, y: -31))
    path.addCurve(to: CGPoint(x: 28, y: -20), control1: CGPoint(x: 12, y: -31), control2: CGPoint(x: 22, y: -27))
    path.addQuadCurve(to: CGPoint(x: 26, y: -16), control: CGPoint(x: 31, y: -16))
    path.addLine(to: CGPoint(x: 0, y: -16))
    path.addCurve(to: CGPoint(x: -15, y: -7), control1: CGPoint(x: -6, y: -16), control2: CGPoint(x: -11, y: -12))
    path.addQuadCurve(to: CGPoint(x: -18, y: -5), control: CGPoint(x: -16, y: -5))
    path.addLine(to: CGPoint(x: -29, y: -5))
    path.addQuadCurve(to: CGPoint(x: -31, y: -7), control: CGPoint(x: -32, y: -5))
    path.closeSubpath()
    return path
}()

private func render(_ file: String, size: Int, palette: Palette, cornerRadius: CGFloat) throws {
    guard let space = CGColorSpace(name: CGColorSpace.sRGB),
          let context = CGContext(
            data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
            space: space, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
          ) else {
        throw CocoaError(.fileWriteUnknown)
    }

    let scale = CGFloat(size) / 100
    context.translateBy(x: 0, y: CGFloat(size))
    context.scaleBy(x: scale, y: -scale)
    let tile = CGRect(x: 0, y: 0, width: 100, height: 100)
    context.setFillColor(color(palette.background))
    context.addPath(CGPath(roundedRect: tile, cornerWidth: cornerRadius, cornerHeight: cornerRadius, transform: nil))
    context.fillPath()

    context.translateBy(x: 50, y: 50)
    context.rotate(by: -.pi / 6)
    context.setFillColor(color(palette.foreground))
    context.addPath(lane)
    context.fillPath()
    context.rotate(by: .pi)
    context.addPath(lane)
    context.fillPath()

    guard let image = context.makeImage(),
          let png = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:]) else {
        throw CocoaError(.fileWriteUnknown)
    }
    try png.write(to: URL(fileURLWithPath: file), options: .atomic)
}

try render("public/images/sporty-icon.png", size: 512, palette: standard, cornerRadius: 23)
try render("public/images/sporty-icon-tennis.png", size: 512, palette: tennis, cornerRadius: 23)
try render("public/images/sporty-icon-bjj.png", size: 512, palette: bjj, cornerRadius: 23)
try render("pilot/public/app-icon-192.png", size: 192, palette: standard, cornerRadius: 0)
try render("pilot/public/app-icon-512.png", size: 512, palette: standard, cornerRadius: 0)
