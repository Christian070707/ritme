# Aurelius tribe

Habits, goals en gym PR's voor een kleine groep, met een consistentiescore per maand in plaats van streaks.

Gewone HTML, CSS en JavaScript, zonder build-stap. Zolang `js/config.js` leeg is, staan gegevens alleen op het toestel zelf (localStorage). Ingevuld werkt de app met de groep via Supabase. Meldingen zijn een aparte stap, zie onderaan `supabase/beheer.sql`.

## Lokaal draaien

```
npm start     # opent op http://localhost:8000
npm test      # test de scoreberekening
```

## Online zetten met GitHub Pages

1. Zet deze bestanden in een repository, met `index.html` in de hoofdmap.
2. Ga naar Settings > Pages.
3. Kies bij Source "Deploy from a branch", daarna `main` en `/ (root)`, en sla op.
4. Na een paar minuten staat de app op `https://<gebruikersnaam>.github.io/<repository>/`.

Zet nooit een back-upbestand uit de app in deze repository, want daar staan je gegevens in.

## De score

Per habit: wat je haalde, gedeeld door wat je je tot nu toe voornam.

- 4× per week betekent 4/7 van de verstreken dagen, naar beneden afgerond.
- Meer doen dan gepland levert nooit meer dan 100% op.
- Vandaag telt pas mee zodra je het afvinkt.

## Supabase (in aanbouw)

Aanzetten: voer `supabase/schema.sql` uit, zet "Confirm email" uit, maak een groep met `supabase/beheer.sql` en vul `js/config.js` in. In de map `supabase` staat de database voor de groep:

| Bestand | Inhoud |
|---|---|
| `schema.sql` | tabellen en toegangsregels, één keer uitvoeren in een leeg project |
| `beheer.sql` | groepscode maken of vervangen, iemand verwijderen, wachtwoord herstellen |
| `functions/send-push/` | serverfunctie die een melding stuurt bij een push |
| `checks/` | controles op wie wat mag lezen en wijzigen |

```
npm install         # eenmalig, alleen nodig voor test:db
npm run test:db     # controleert regels en synchronisatie in een tijdelijke database op je computer
npm run test:live   # dezelfde controles tegen het echte project, zie checks/live.js
```

Zet nooit wachtwoorden, de groepscode of de `service_role`-sleutel in deze repository.

## Bestanden

| Bestand | Inhoud |
|---|---|
| `js/score.js` | rekenregels |
| `js/store.js` | opslag op het toestel |
| `js/cloud.js` | opslag voor de groep: kopie op het toestel, wachtrij en overnemen van gegevens |
| `js/remote.js` | de verbinding met Supabase |
| `js/notify.js` | meldingen aan- en uitzetten op dit toestel |
| `js/config.js` | adres en publieke sleutel van Supabase, leeg is uit |
| `js/vendor/` | de Supabase-bibliotheek, vaste versie |
| `js/views.js` | schermen |
| `js/app.js` | knoppen en formulieren |
| `js/demo.js` | verzonnen voorbeeldgroep |
| `sw.js` | laat de app zonder internet openen |
