# Auth Visualizer lokal starten

Für die Demo brauchst du Node.js ab 22.12, npm und PostgreSQL. Verwende ausschließlich Testkonten. In den Lernpfaden für Basic und JWT kann die Datenansicht eingegebene Passwörter und gültige Tokens anzeigen.

## Entwicklungsumgebung

1. Lege eine leere PostgreSQL-Datenbank namens `auth_vis` an. Die Anwendungsrolle braucht darin ein eigenes, gleichnamiges Schema. Wenn die Rolle `visualizer` schon existiert, führe in dieser Datenbank `CREATE SCHEMA visualizer AUTHORIZATION visualizer;` aus.
2. Erstelle im Projektverzeichnis eine lokale `.env.development`. Ersetze die Platzhalter. Für `JWT_SECRET` eignet sich ein zufälliger Wert aus `openssl rand -hex 32`.
3. Führe die Befehle unterhalb der Konfiguration im Projektverzeichnis aus. Der Entwicklungsmodus synchronisiert die Tabellen automatisch und legt das Admin-Konto an, wenn der Name frei ist.
4. Öffne [localhost auf Port 3411](http://localhost:3411/). Melde dich über das Zahnrad mit dem Demo-Admin an und lade unter **Pictures** ein Testbild hoch. Die geschützte Ressource liefert ohne Bild HTTP 404. Für die Flows kannst du über **Create demo account** ein separates Konto erstellen.

```dotenv
DEVELOPMENT=true
CLIENT_ORIGIN=http://localhost:3411
HOSTNAME=localhost
PORT=3411
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=visualizer
DB_PASSWORD=<lokales Datenbankpasswort>
DEMO_USER_USERNAME=teacher
DEMO_USER_PASSWORD=<lokales Admin-Passwort>
JWT_SECRET=<zufälliger Schlüssel>
```

```sh
npm ci
npm run build
node --env-file=.env.development packages/server/dist/index.js
```

Wenn die Shell bereits `HOSTNAME` exportiert, setze die Variable auch dort auf `localhost`. Vorhandene Umgebungsvariablen haben Vorrang. Der WebAuthn-Hostname enthält weder Protokoll noch Port.

## Passwort und TOTP

Beim ersten Durchlauf scannst du den QR-Code mit einer Authenticator-App oder überträgst den Schlüssel manuell. Nach der ersten erfolgreichen Codeprüfung ist der Faktor registriert. Die Challenge läuft nach drei Minuten ab. Für jeden weiteren Durchlauf brauchst du einen frischen sechsstelligen Code. Nach fünf Fehlversuchen warte drei Minuten.

Der zweite Faktor schützt die eigene Übungsressource `/documents/totp`. Basic, JWT, Passkeys und die Administration bleiben eigenständige Anmeldungen. Temporäre Konten und ihre verknüpften Faktoren werden nach 24 Stunden aufgeräumt.

Setze für eine dauerhafte Installation `TOTP_ENCRYPTION_KEY` auf einen **separaten** Wert aus `openssl rand -hex 32` und bewahre ihn dauerhaft geschützt auf. Ein Wechsel ohne erneute Registrierung macht bestehende Faktoren unlesbar. Nur im Entwicklungsmodus wird bei fehlender Konfiguration ein Schlüssel aus `JWT_SECRET` abgeleitet.

## OpenID Connect mit Keycloak

Das Beispiel wurde mit Keycloak 26.8.4 getestet. Die mitgelieferten Zugangsdaten sind öffentlich und ausschließlich für eine lokale Testinstanz vorgesehen. Kopiere [realm.json](keycloak/realm.json) vor dem ersten Start in das Importverzeichnis einer frischen Keycloak-Installation. Setze dafür `KC_HOME` auf ihr Stammverzeichnis.

```sh
mkdir -p "$KC_HOME/data/import"
cp docs/keycloak/realm.json "$KC_HOME/data/import/visualizer-realm.json"
"$KC_HOME/bin/kc.sh" start-dev --http-host=127.0.0.1 --http-port=8411 --import-realm --hostname=http://127.0.0.1:8411
```

Ergänze die vier Variablen in `.env.development` und starte den App-Server neu.

```dotenv
OIDC_ISSUER=http://127.0.0.1:8411/realms/visualizer
OIDC_CLIENT_ID=visualizer
OIDC_CLIENT_SECRET=local-test-only
OIDC_REDIRECT_URI=http://localhost:3411/oidc/callback
```

Erlaube Pop-ups und melde dich im Keycloak-Fenster mit `student` und `demo-only` an. Der Client verwendet den Authorization Code Flow mit PKCE (S256). Die Zuordnung erfolgt über Issuer und Subject. Für externe Anbieter sind HTTPS, Discovery, ein vertraulicher Client mit Client Secret Basic und eine exakt registrierte Callback-URL nötig. Filtere die Query der Callback-URL auch aus den Logs vorgeschalteter Proxys.

## Bestehende Installation aktualisieren

Lege vor dem Update ein Backup an. Bei `DEVELOPMENT=false` bleiben die bestehenden Tabellen und Admin-Konten erhalten. Lege die neuen Tabellen im Anwendungsschema an, in dem bereits die Tabelle `"user"` liegt. Die Beispielbefehle setzen eine vorhandene Verbindungskonfiguration für psql voraus.

```sh
PGOPTIONS='-c search_path=visualizer' psql -v ON_ERROR_STOP=1 -d auth_vis -1 \
  -f packages/server/migrations/001-totp.sql \
  -f packages/server/migrations/002-oidc.sql
```

Ersetze `visualizer` durch den tatsächlichen Wert von `DB_USERNAME`. Trage die Servervariablen in `.env.production` ein, einschließlich der beiden Demo-Variablen, die die Konfigurationsprüfung verlangt. Verwende eigene Schlüssel, einen HTTPS-Ursprung für `CLIENT_ORIGIN` und den passenden Hostnamen. Starte im Verzeichnis des Laufzeitpakets mit `npm start`. Bereits ausgestellte Login-Tokens aus älteren Versionen erfordern eine erneute Anmeldung.

`GET /features` meldet, ob TOTP und OIDC konfiguriert sind. Ohne die jeweilige Konfiguration bleibt die Diagrammvorschau verfügbar. Interaktive Läufe und ausstehende Anmeldungen liegen im Arbeitsspeicher einer Serverinstanz. Leite HTTP und Socket.IO an dieselbe Instanz. Ein interaktiver Auftrag startet innerhalb von 30 Sekunden nach HTTP 202 und endet spätestens 15 Minuten nach dem Start. Pausen verlängern die Gültigkeit von Tokens und Codes nicht.

## Tests aus dem Quellcode

Führe nach `npm run build` die Befehle `npm run lint` und `npm test` aus. Ohne `TEST_ORIGIN` werden die Integrationstests übersprungen. Für alle Tests starte eine **isolierte** Instanz mit Testbild, TOTP, Keycloak und den oben beschriebenen Einstellungen. Setze in einem zweiten Terminal `TEST_ORIGIN=http://localhost:3411`, `TEST_ADMIN_NAME` und `TEST_ADMIN_PASSWORD` als Umgebungsvariablen und führe dort `npm test` aus. Die Tests legen Konten und Bilder an, ändern Rollen und löschen Testdaten. Temporäre Konten bleiben bis zur Bereinigung erhalten.
