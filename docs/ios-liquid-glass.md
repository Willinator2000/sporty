# Sportys Navigation unter iOS

Die Web-App verwendet dieselben vier Ziele in jeder Sportwelt: Feed, Runden, Entdecken und Profil. Die mittlere Steuerung öffnet die Sportauswahl. Der aktive Sport bleibt beim Wechsel zwischen den vier Zielen erhalten. Die Auswahl einer anderen Sportart führt zurück in deren Feed.

## SwiftUI-Umsetzung

- Die regulären Ziele in einem `TabView(selection:)` mit `Tab` abbilden. Die Standard-Tab-Leiste erhält unter iOS 26 das Systemmaterial.
- Die Sportauswahl öffnet ein Sheet und behält ihren eigenen Zustand. Soll die Sportauswahl wie im Web exakt mittig zwischen den vier Zielen bleiben, kann eine benutzerdefinierte untere Leiste denselben Zustand verwenden. Benachbarte Liquid-Glass-Elemente dabei in einem `GlassEffectContainer` gruppieren. Für den Sport-Button `.glassEffect(.regular.interactive())` verwenden. Die Auswahl löst keinen Wechsel aus, bis eine Sportart gewählt wurde.
- Bei reduzierter Transparenz eine deckende Fläche für eigene Steuerelemente verwenden. Bei reduzierter Bewegung auf eigene Skalierungs- und Übergangsanimationen verzichten. Safe Area und mindestens 44 × 44 pt große Touch-Ziele berücksichtigen. VoiceOver benennt den aktuellen Sport, den Öffnungszustand der Sportauswahl und das aktive Ziel.
- Im iOS-26-Simulator und auf einem iPhone mit VoiceOver, erhöhter Textgröße und beiden Kontrastmodi prüfen. Für ältere iOS-Versionen steht eine deckende Leiste als Alternative zu eigenen Liquid-Glass-Effekten zur Verfügung.

Diese Übergabe beschreibt die native Umsetzung. Aktuell läuft Sporty als Web-App.

[Apple Human Interface Guidelines: Materials](https://developer.apple.com/design/human-interface-guidelines/materials) · [SwiftUI: Applying Liquid Glass to custom views](https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views)
