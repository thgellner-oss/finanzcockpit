# Finanzcockpit

Ein persönliches Dashboard für Finanzen und Vermögen: Gehaltsabrechnungen, Depot, Rückkaufswerte von Versicherungen, Immobilien und Beteiligungen, Verträge und laufende Kosten, Ziele, Steuer-Forecast und ein Assistent („Finny“).

## Starten

```bash
npm install
npm run dev        # Entwicklungsserver auf http://localhost:5173
npm run build      # Produktions-Build nach dist/
```

Beim ersten Start sind Beispieldaten geladen. Unter **Einstellungen → Alles löschen & neu starten** beginnst du mit deinen eigenen Daten.

## Bereiche

| Bereich | Inhalt |
|---|---|
| Übersicht | Nettovermögen mit Verlauf, Aufteilung, Cashflow, Sparquote, Ziele, wichtigste Hinweise |
| Einkommen | Gehaltsabrechnungen (Brutto, Steuern, SV-Beiträge, Netto) mit Diagramm |
| Depot | Positionen, Gewinn/Verlust, Sparpläne, Aufteilung nach Art |
| Vorsorge | Lebens- und Rentenversicherungen mit Rückkaufswert und Ablaufleistung |
| Vermögen | Konten, Immobilien, Beteiligungen u. a. mit Restschulden und Erträgen, Bilanz |
| Verträge & Kosten | Überblick nach Kategorie oder Details-Tabelle; Warnung vor Kündigungsfristen |
| Steuer-Forecast | Schätzung von Erstattung oder Nachzahlung (Tarif § 32a EStG 2025/2026), Rechenweg nachvollziehbar |
| Ziele | Sparziele mit Prognose, ob sie im Plan sind, und Einzahlungen |
| Assistent | Regelbasierter Check-up (offline) und optional Chat mit Claude |

## Datenschutz

Alle Daten liegen nur im `localStorage` des Browsers. Über Export/Import lassen sie sich als JSON sichern.
Der KI-Chat ist optional: Mit einem eigenen Anthropic-API-Schlüssel wird beim Fragen eine Zusammenfassung der Finanzdaten an die Claude-API geschickt (Modell `claude-opus-5-5`).

## Technik

React 19 + TypeScript + Vite, Recharts für Diagramme, lucide-react für Icons, `@anthropic-ai/sdk` (wird erst beim ersten Chat geladen).

- `src/calc.ts` – alle Berechnungen (Vermögen, Cashflow, Fristen, Ziele, Steuer)
- `src/tips.ts` – regelbasierte Tipps und der Finanz-Snapshot für die KI
- `src/ai.ts` – Anbindung an Claude (Streaming)
- `src/store.tsx` – Datenhaltung, Beispieldaten
- `src/pages/*` – die einzelnen Bereiche

## Vom eigenen Tool zum Produkt – Roadmap

1. **Backend & Konten:** Anmeldung, verschlüsselte Speicherung (Ende-zu-Ende oder serverseitig mit Schlüsselverwaltung), Hosting in der EU, DSGVO-Dokumentation (AVV, Löschkonzept).
2. **KI über den Server:** API-Schlüssel nicht mehr im Browser, sondern in einem eigenen Backend-Endpunkt; Nutzungslimits je Tarif.
3. **Automatischer Datenimport:** Kontoanbindung über PSD2/FinTS-Anbieter (z. B. finAPI, Tink), Depotkurse über eine Kurs-API, PDF-Upload der Gehaltsabrechnung mit automatischem Auslesen.
4. **Steuer genauer:** Kinderfreibeträge, Progressionsvorbehalt, Kapitalerträge, Vermietung (Anlage V), Export der Werte für ELSTER.
5. **Erinnerungen:** E-Mail- oder Push-Hinweise zu Kündigungsfristen und zum monatlichen Check-up.
6. **Rechtliches:** Abgrenzung zur Anlage- und Steuerberatung (§ 34f GewO, StBerG) juristisch prüfen lassen und Haftungsausschluss formulieren.
7. **Geschäftsmodell:** Freemium (Basis kostenlos, KI-Assistent und Bankanbindung im Abo), keine Provisionen, damit die Tipps unabhängig bleiben.
