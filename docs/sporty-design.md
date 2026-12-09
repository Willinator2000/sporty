# Sporty UI · Feed und Runden

## Referenzen

- [iOS 26 Liquid Glass von Swapnil Bapat](https://www.figma.com/community/file/1514237154489556536) war in der gespeicherten Community-Liste. Die Referenz zeigt den Materialwechsel bei schwebenden Bedienelementen.
- [Liquid Glass · Click & Scroll Effects](https://www.figma.com/community/file/1514283870079351425) dient als Vergleich für die Reaktion auf Scrollen und Antippen.
- [Apple Human Interface Guidelines · Materials](https://developer.apple.com/design/human-interface-guidelines/materials) beschreibt Glas für Navigation und Bedienelemente. Der Inhalt bleibt auf gut lesbaren Flächen.

Die Umsetzung nutzt eigene Sporty-Komponenten und Farben. Die Community-Dateien dienen als visuelle Referenz.

## Testablauf und Farben

Die Rundenübersicht, das Formular und die Detailansicht behalten beim Übergang
denselben Sportkontext. Oben führt der schwebende Button zurück zur Rundenübersicht
oder zu den Sportstätten. In der Vorschau liegt der Fokus auf dem 390-px-Layout
und den Zuständen Neutral, Tennis und BJJ jeweils in Hell und Dunkel.

Der Webcode definiert die Farben in `src/shared-app-theme.css`. Im hellen Modus
ist der Hintergrund neutral `#FAF9F6`, bei Tennis `#FBF8F3` und bei BJJ
`#F4F6FA`. Im dunklen Modus verwenden alle den Hintergrund `#151617`.
Die Navigationsflächen unterstützen reduzierte Transparenz und höheren Kontrast.

## Übergabe an weitere Design-Agenten

Für die Figma-Datei editierbare Frames für Rundenübersicht, Erstellen und
Detailansicht verwenden. Bedienelemente als Komponenten mit Varianten für
Hell/Dunkel und die Sportkontexte anlegen. Einladungslinks, Anzeigenamen und
Orte für Entwürfe mit Demodaten füllen. Andere Agenten verwenden den Frame-Link
mit ihrem eigenen berechtigten Figma-Konto oder der autorisierten Figma-Anbindung.
Die Freigabe auf das Sporty-Projekt begrenzen.
