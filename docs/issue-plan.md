# Umsetzungsplan für die Authentifizierungsflüsse

Ausgangspunkt ist [main bei 1d13257](https://github.com/MiguelKrimp/auth_visualizer/tree/1d13257). Auf dem Branch `v2` sind alle vier Arbeitspakete implementiert. Die folgenden Abschnitte dokumentieren den ursprünglichen Plan. [Einrichtung, Migrationen und Tests](setup.md) beschreiben den aktuellen Stand.

- **#4** Interaktive Anfragen erhalten HTTP 202. Socket.IO übernimmt die Steuerung und liefert das Ergebnis. Normale REST-Aufrufe bleiben synchron.
- **#1** Passwort und TOTP schützen einen separaten Lernpfad. Die Registrierung funktioniert per QR-Code oder manueller Eingabe.
- **#2** Keycloak dient als Testanbieter. Der Server tauscht den Code vor der ersten Pause ein, damit der Code während der Erklärung gültig bleibt. Ohne Anbieter bleibt die Diagrammvorschau verfügbar.
- **#3** Die Administration über das Zahnrad verwaltet Konten, Rollen und Bilder. Sie läuft unabhängig von der Lernansicht.

| Reihenfolge | Arbeitspaket                                                                      | Abhängigkeit                                                   | Umfang          |
| ----------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------- |
| 1           | [#4 Pausen und Timeouts](https://github.com/MiguelKrimp/auth_visualizer/issues/4) | Betrifft alle interaktiven Endpunkte                           | groß            |
| 2           | [#1 Zwei Faktoren](https://github.com/MiguelKrimp/auth_visualizer/issues/1)       | Verwendet die Sitzungssteuerung aus #4                         | mittel bis groß |
| 3           | [#2 OpenID Connect](https://github.com/MiguelKrimp/auth_visualizer/issues/2)      | Braucht zusätzlich einen Redirect und einen dritten Teilnehmer | groß            |
| parallel    | [#3 Administration](https://github.com/MiguelKrimp/auth_visualizer/issues/3)      | Kann unabhängig beginnen. Löschregeln mit #1 und #2 abstimmen. | mittel          |

## 1. Pausierte Anfragen zuverlässig abschließen

In `packages/server/src/api/spySession/SpySession.ts` wartet `step()` auf ein Socket-Ereignis. Währenddessen bleibt die HTTP-Anfrage im Authenticator oder in der Ressource offen. Ein Socket-Heartbeat hält diese HTTP-Verbindung nicht am Leben. Der Broker kann eine unbekannte Sitzung außerdem stillschweigend wie einen Lauf ohne Debugging behandeln.

1. Mit einem kurzen Test-Proxy-Timeout reproduzieren. Lauf-ID, Schrittnummer, Laufzeit und Abbruchgrund messen, ohne Nutzdaten zu protokollieren. Als ersten eigenen PR Listener bei Abbruch und Verbindungsverlust entfernen, parallele Läufe pro Sitzung verhindern und eine maximale Wartezeit einführen.
2. Für den interaktiven Modus einen kurzlebigen Auftrag pro Lauf einführen. Als Pilot die Fachlogik von `CatPicResource` und `AuthenticationMiddleware` von Express-Antworten trennen. Der Start antwortet sofort mit HTTP 202 und einer undurchsichtigen ID. Der normale REST-Pfad bleibt synchron. Beide Wege verwenden dieselben Prüfungen und dieselbe Fachlogik.
3. In `packages/common/src/SpySessionSocketEvents.ts` die Ereignisse für Pause, Fortsetzung, Abbruch, Ergebnis und Fehler mit Lauf-ID und fortlaufender Schrittnummer typisieren. Aufträge an die aktive Sitzung binden. Alte, doppelte und fremde Befehle ablehnen. Ergebnis nur an den zugehörigen Client ausliefern. Bei Disconnect oder Ablauf den Auftrag abbrechen und Daten entfernen. Bei mehreren Serverinstanzen Routing oder gemeinsamen Zustand einplanen.
4. Client-Transport in `api/rest` und `api/spySession` kapseln. Erst Basic, dann JWT und WebAuthn umstellen. Den Fortschritt im Diagramm zeigen und bei abgelaufenen Challenges einen Neustart anbieten. Gültigkeitszeiten von Tokens, TOTP und WebAuthn bleiben unverändert.

**Abnahme** Ein Lauf überlebt eine Pause länger als das HTTP-Limit und liefert genau ein Ergebnis. Abbruch, Verbindungsverlust, falsche Schrittnummer und Ablauf hinterlassen keine wartenden Listener. Ohne Spy-Sitzung gelten weiterhin die bisherigen HTTP-Verträge.

## 2. Passwort und TOTP kombinieren

1. Festlegen, ob 2FA nur für diesen Lernpfad oder kontoweit gilt. Vorschlag für die Demo ist ein separater geschützter Beispielendpunkt mit Nachweis beider Faktoren. Die bestehenden Basic- und JWT-Demos bieten allein keinen kontoweiten zweiten Faktor.
2. In `database/entities` eine TOTP-Registrierung mit verschlüsseltem Secret und letztem verwendeten Zeitschritt ergänzen. Migration und Löschung mit dem Demo-Konto vorsehen. Nach erneuter Passwortprüfung das Secret mit einer gepflegten RFC-6238-Bibliothek erzeugen. QR-Code einmalig zeigen, Registrierung erst nach gültigem Code aktivieren. Kein Secret in Spy-Ereignissen oder Logs.
3. In `api/ressources/login` Start und Bestätigung trennen. Nach der Passwortprüfung nur eine kurzlebige, einmalige Challenge ausgeben. Versuche begrenzen, Code und Zeitschritt atomar prüfen, Wiederverwendung verhindern. Erst dann über `JWTService` einen zweckgebundenen Nachweis ausstellen. Der Beispielendpunkt muss beide Faktoren prüfen.
4. In `common/src/authflow/steps` und `StepIDs` die Schritte für Challenge, Codeprüfung und Ergebnis anlegen. Im Client `StepLabels`, Flow-Konfiguration und Executor ergänzen. Die Authenticator-App als eigenen Teilnehmer anzeigen. Eingabe mit neuer Challenge wiederholbar machen.

**Abnahme** Eine Testuhr deckt Zeitfenstergrenzen ab. Falsche, abgelaufene und doppelt gesendete Codes sowie reine Passwort- oder Standard-JWT-Anfragen liefern keine geschützte Antwort. Der erfolgreiche Fall funktioniert auch mit Pausen.

## 3. OpenID Connect mit einem Anbieter starten

1. Für reproduzierbare lokale Tests zunächst Keycloak mit einem Test-Realm und einem vertraulichen Client verwenden. Issuer, Client-ID, Secret und exakte Callback-URL serverseitig konfigurieren. Weitere Anbieter erst nach erfolgreichem Durchlauf über Discovery ergänzen.
2. Serverseitig mit einer etablierten OIDC-Bibliothek Authorization Code Flow mit PKCE umsetzen. Start und Callback in `ResourceRegister` registrieren. Zufällige Einmalwerte für state, nonce und PKCE an eine kurzlebige Browsersitzung binden. Beim Callback Signatur, Issuer, Audience, Ablauf und nonce prüfen. Benutzer über das Paar Issuer und subject zuordnen. Keine automatische Verknüpfung über E-Mail.
3. Die Anmeldung in einem separaten Fenster starten, damit das Diagramm verbunden bleibt. Nur die Abschlussmeldung an den erwarteten Ursprung und das richtige Fenster senden. Ergebnis einmalig serverseitig abholen. Abbruch und blockierte Pop-ups behandeln. Keine Codes, Tokens oder Secrets im Diagramm oder in URLs der Anwendung weiterreichen.
4. Im gemeinsamen Vertrag Redirect, Callback, Tokenaustausch und Identitätsprüfung modellieren. Die Vorschau und den Live-Verlauf mit Client, Server und Identity Provider anlegen. Den OIDC-Eintrag erst bei vollständiger Konfiguration für Live-Läufe aktivieren.

**Abnahme** Erfolgsfall und Ablehnung mit Test-Realm prüfen. Falscher state, falsche nonce, abgelaufene Antworten, wiederholte Callbacks und ein geschlossenes Fenster enden kontrolliert. Der Provider erhält eine eigene Spur im Diagramm.

## 4. Administration parallel entwickeln

1. `assertAdmin` und `Role.Admin` existieren bereits. `UserResource` erlaubt aktuell öffentliche Registrierung, `CatPicResource` hat schon einen geschützten Upload. Neue `/admin/users`- und `/admin/pictures`-Ressourcen separat registrieren und immer authentifizieren und autorisieren. Spy-Ausgabe für administrative Anfragen unterbinden.
2. Zuerst paginierte Listen mit expliziten Antwortfeldern liefern. Keine Passwort-Hashes, Passkeys oder TOTP-Daten übertragen. Bilder als Metadaten listen und einzeln laden. Danach Benutzer löschen und Rollen ändern, Bilder hochladen, umbenennen und löschen. Letzten Admin und eigenes Konto vor versehentlicher Entfernung schützen. Typ und Größe von Bildern serverseitig prüfen.
3. Eigene geschützte Clientansicht mit Suche, Seitenwechsel, Formularen, Löschbestätigung und Fehlerzuständen erstellen. Erfolgreiche Änderungen ohne vertrauliche Daten protokollieren. Die Benutzerlöschung mit `UserCleanup` und den neuen Daten aus #1 und #2 testen.

**Abnahme** Pro Route anonyme Anfragen mit 401, normale Benutzer mit 403 und Admins mit dem erwarteten Ergebnis testen. Zusätzlich Konflikte, leere Listen, ungültige Uploads und abhängige Datensätze prüfen.

## Gemeinsame Qualitätssicherung

Für jedes Arbeitspaket zuerst Vertrag und Tests, dann Server und schließlich Client integrieren. Vor dem Merge `npm run build` und `npm run lint` ausführen. Für automatisierte Integrationstests eine isolierte PostgreSQL-Datenbank mit Demo-Konto und Bild verwenden. Basic, JWT und WebAuthn jeweils im automatischen und im schrittweisen Modus prüfen. Vorschau, Live-Daten, Abbruch und Wechsel der Methode auf Desktop und Mobilgeräten testen.
