# SQS – Sidequest-Sonntag

Eine App, um entspannte Sonntage mit deinen Leuten zu planen: Kalender mit roten Sonntagen, Sidequests mit Kosten, Dauer, Entfernung, Kleidung und Mitbringliste, geheime Überraschungen, Zusagen, Gruppenchat, Ankündigungen und Mitteilungen.

- Läuft auf **Android und iPhone** als installierbare Web-App (PWA), ohne App Store.
- Funktioniert **offline**. Alles, was du offline machst, wird nachgeschickt, sobald wieder Netz da ist.
- Hängt von **keinem Anbieter** ab: der Code gehört dir, Server und App kannst du überall selbst betreiben.
- **Kostenlos** betreibbar (siehe unten).

## Datenschutz und Sicherheit

- **Ende-zu-Ende-Verschlüsselung** (AES-256-GCM): alles wird auf dem Handy verschlüsselt. Der Server speichert nur Datensalat und kann weder Namen, Nachrichten noch Termine lesen.
- Der Gruppenschlüssel steckt nur im Einladungslink (hinter dem `#`, wird nie an einen Server geschickt) und wird nach dem Öffnen sofort aus der Adresszeile entfernt.
- Kein Konto, keine E-Mail, keine Telefonnummer, nur ein Spitzname.
- Keine Werbung, kein Tracking, keine fremden Skripte oder Schriften. Der Server protokolliert keine IP-Adressen.
- Strenge Sicherheits-Header (Content-Security-Policy, kein Referrer, keine Einbettung in fremde Seiten).
- **Geheime Sidequests**: Name und Notiz bleiben nur auf dem Handy des Planers, bis er die Überraschung lüftet. Anonyme Einträge tragen keinen Namen.
- Push-Mitteilungen sind leer: Apple bzw. Google erfahren nur, *dass* es Neues gibt. Den Text baut das Handy selbst.

Gut zu wissen: Wer den Einladungslink hat, ist in der Gruppe. Also nur an Leute schicken, die rein sollen. Mitglieder untereinander vertrauen sich (jeder kann z. B. Einträge bearbeiten).

## So läuft es

```
app/      die Handy-App (HTML, CSS, JavaScript, Service Worker für offline)
server/   der Sync-Server (Node.js, keine Abhängigkeiten)
```

Ohne Server funktioniert die App komplett lokal auf einem Handy. Mit Server teilen alle Mitglieder Kalender, Chat und Zusagen in Echtzeit.

## Ausprobieren auf dem eigenen Rechner

Node.js 20 oder neuer installieren, dann:

```bash
node server/server.js
```

und <http://localhost:8080> öffnen.

## Kostenlos online bringen

Für Handys braucht die App **HTTPS**. Drei kostenlose Wege, vom einfachsten an:

### Weg 1: Nur die App, ohne Sync (5 Minuten)

Den Ordner `app/` kostenlos bei **GitHub Pages**, **Cloudflare Pages** oder **Netlify** hochladen. Jeder nutzt die App dann für sich; einzelne Sidequests lassen sich über „Teilen“ per WhatsApp/Signal verschicken. Später in der App unter *Gruppe → Sync-Server* einen Server eintragen, dann wird alles hochgeladen.

### Weg 2: Alter Laptop oder Raspberry Pi zu Hause (kostenlos, ca. 30 Minuten)

1. Node.js installieren und `node server/server.js` starten (oder mit Docker: `docker compose up -d sqs`).
2. Kostenlosen Tunnel einrichten, z. B. **Cloudflare Tunnel** (`cloudflared tunnel --url http://localhost:8080`). Das gibt dir eine HTTPS-Adresse, ohne Router-Einstellungen.
3. Diese Adresse auf dem Handy öffnen und installieren.

Nachteil: Wenn der Rechner aus ist, gibt es keinen Sync (die App läuft trotzdem offline weiter und holt alles nach).

### Weg 3: Dauerhaft kostenloser Server bei Oracle Cloud (ca. 45 Minuten)

Oracle bietet „Always Free“-Server ohne Ablaufdatum. Bei der Anmeldung wird eine Kreditkarte zur Prüfung verlangt, es wird aber nichts abgebucht, solange du bei den Free-Angeboten bleibst.

1. Bei Oracle Cloud einen „Always Free“-Server (Ubuntu) anlegen, Ports 80 und 443 freigeben.
2. Kostenlose Adresse holen, z. B. bei **duckdns.org**, und auf die IP des Servers zeigen lassen.
3. Docker installieren, diesen Ordner hochladen, im `Caddyfile` die Domain eintragen, dann:
   ```bash
   docker compose up -d
   ```
   Caddy besorgt das HTTPS-Zertifikat automatisch.

Durch die Verschlüsselung sieht auch Oracle keine Inhalte.

## Auf dem Handy installieren

- **iPhone (Safari)**: Adresse öffnen → Teilen-Knopf → „Zum Home-Bildschirm“. Wichtig: Auf dem iPhone hat die installierte App einen eigenen Speicher. Darum zuerst installieren und dann den Einladungslink in der App unter „Eingeladen worden?“ einfügen.
- **Android (Chrome)**: Adresse öffnen → Menü → „App installieren“.

Mitteilungen gibt es auf dem iPhone ab iOS 16.4 und nur in der installierten App. Erlaube sie in der App unter *Gruppe → Mitteilungen aktivieren*.

## Was (noch) nicht geht

- Ohne Server kein gemeinsamer Kalender und Chat. Peer-to-Peer ohne Server wäre auf Handys unzuverlässig, weil alle gleichzeitig online sein müssten.
- Push-Mitteilungen laufen technisch immer über Apple/Google; sie bekommen aber keinen Inhalt zu sehen.
- Die Samstags-Erinnerung schickt der Server um 18 Uhr (Zeitzone über `TZ=Europe/Berlin`).
- Kein Eintrag im App Store / Play Store (das kostet Geld und ist für die Nutzung nicht nötig).
