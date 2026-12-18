# Datenschutzerklärung

Die Natron Tech AG, Weissenbühlweg 40a, 3007 Bern, Schweiz («wir»), betreibt KubeLab. Wir sind verantwortlich für die Personendaten, um die es auf dieser Seite geht. Die Seite erklärt, welche Daten wir verarbeiten, warum, wer sie erhält und wie lange. Sie folgt dem Schweizer Bundesgesetz über den Datenschutz (DSG) und für Nutzerinnen und Nutzer in der EU der DSGVO. Für alles rund um deine Daten schreib an privacy@kubelab.ch.

## Welche Daten wir erheben

- **Konto:** Name, E-Mail-Adresse und dein GitHub-Konto, wenn du dich mit GitHub anmeldest. Für Passkeys speichern wir, was wir brauchen, um sie zu prüfen. Dein Fingerabdruck oder dein Gesicht verlässt dein Gerät nie.
- **Sessions:** für jede Anmeldung die IP-Adresse, den Browser (User-Agent) und wann die Session zuletzt genutzt wurde.
- **Lernfortschritt:** begonnene und abgeschlossene Übungen, Ergebnisse der Checks, genutzte Hinweise, XP, Badges und Zertifikate. In einem Workshop auch die Hilfeanfragen, die du an die Kursleitung schickst.
- **Lab-Nutzung:** wann deine Labs starten und stoppen und wie lange sie laufen. Damit setzen wir die Limits der Pläne durch.
- **Protokoll der Lab-Zuteilungen:** welche Lab-VM und welche IP-Adresse du von wann bis wann genutzt hast. Wir brauchen es, um Missbrauchsmeldungen zu Traffic von unseren Lab-VMs zu beantworten.
- **Lab-Inhalte:** Dateien und Zustand des Clusters in deinem Lab. Stoppst du ein Lab, speichern wir ein Archiv, damit du später weitermachen kannst.
- **Zahlungen:** Stripe wickelt sie ab. Link, LLC, ein Unternehmen von Stripe, verkauft dir unsere Pläne als Wiederverkäufer. Wir speichern deine Stripe-Kunden-ID, deinen Plan, deine Plätze und Stundenpakete, nie deine Kartennummer. Bei einem Team-Plan erhebt Stripe auch die Rechnungsadresse und die MWST-Nummer.
- **Support- und Workshop-Anfragen:** Nachrichten, die du über «Help» in der App schickst, und die Antworten darauf, E-Mails, die du an den Support schickst, und was du im Formular für Workshop-Anfragen oder auf der Kündigungsseite eingibst. Zu einer Nachricht über «Help» speichern wir die Seite, auf der du warst, die Übung, deinen Plan, Zustand, Grösse und Startzeit deines letzten Labs, deinen Browser und die Fenstergrösse. Was in deinem Terminal oder in deinen Dateien steht, hängen wir nie an. «Help» zeigt dir alles, bevor du sendest. Hängst du einen Screenshot an, entfernt «Help» vor dem Senden den Standort und andere Metadaten. Öffnen können ihn nur du und unser Support-Team, nie der KI-Assistent.
- **Einladungen:** dein Einladungscode und welches Konto dich eingeladen hat. Ein Cookie (`kl_ref`) speichert den Code aus einem Einladungslink 30 Tage lang, bis du dich registrierst. Ein zweites Cookie (`kl_seen`) speichert ein Jahr lang einen Hash der IDs der letzten 10 Konten, die sich in diesem Browser angemeldet haben. Eine Einladung zwischen zwei davon bringt keine Stunden.
- **Newsletter:** wenn du ihn abonnierst, deine E-Mail-Adresse, wann du dich angemeldet und wann du bestätigt hast und welche Ausgaben wir dir wann geschickt haben. Öffnungen und Klicks erfassen wir nicht.
- **Analyse:** Seitenaufrufe ohne Cookies über Plausible und Produkt-Events (zum Beispiel «Check bestanden») in unserer eigenen Datenbank.
- **Server-Logs:** zu jeder Anfrage die Zeit, deine IP-Adresse, die aufgerufene Seite ohne ihre Query-Parameter und den Status der Antwort. Auch unsere Dienste und der Server selbst schreiben Logs über ihre Arbeit. Bevor wir eine Log-Zeile speichern, entfernen wir Anmeldecodes, Tokens und E-Mail-Adressen daraus. Mit den Logs finden wir Fehler und Angriffe. Unser Egress-Proxy protokolliert, mit welchen erlaubten Hosts im Internet sich eine Lab-VM verbindet.
- **Lab-Traffic:** wie viele Daten jedes Lab über unseren Egress-Proxy sendet und empfängt und wie viele Verbindungen und DNS-Abfragen unser Filter ablehnt. Vollständige URLs lesen wir aus diesem Traffic nie. Überschreiten die Zahlen einen Schwellenwert, markieren wir das Lab und speichern bis zu 32 Namen abgelehnter Hosts als Beleg. Müssen wir eine Lab-VM unter Quarantäne stellen, archivieren wir ihre Dateien als Beleg.
- **Missbrauchsprüfung:** Unsere Software prüft automatisch die Zeilen, die du im Lab-Terminal eingibst, etwa Befehle, und die Dateien, die du im Web-Editor speicherst. Sie sucht nach Anzeichen von Missbrauch, zum Beispiel Angriffen auf andere Systeme oder Krypto-Mining. Eine Zeile liest sie so, wie das Terminal sie anzeigt. Findet sie eine verdächtige Zeile, markieren wir das Lab und speichern diese Zeile als Beleg, bei einer Datei auch den Dateinamen. Pro Lab speichern wir höchstens 32 gekürzte Zeilen. Passwörter und Tokens darin maskieren wir, wenn wir sie erkennen. Eine gespeicherte Zeile kann auch die Ausgabe eines Programms sein, das du ausgeführt hast. Nur unsere Admins können diese Zeilen lesen, und ein Admin entscheidet, was passiert. Andere Zeilen speichert die Prüfung nicht.
- **Bot-Schutz:** Einige Formulare nutzen ALTCHA, eine Proof-of-Work-Prüfung, die in deinem Browser und auf unserem Server läuft. Sie setzt kein Cookie und nutzt keine Drittanbieter.

Cookies verwenden wir nur für die Anmeldung, die Sicherheit und die beiden Einladungs-Cookies oben. Für Analyse oder Werbung verwenden wir keine Cookies.

Ohne Name und E-Mail-Adresse können wir kein Konto erstellen. Alles andere ist freiwillig oder entsteht, wenn du KubeLab nutzt.

## Wozu

- **Um KubeLab bereitzustellen** (Vertrag, Art. 6 Abs. 1 lit. b DSGVO): dein Konto, Labs, Fortschritt, Zertifikate, Zahlungen und die E-Mails, die du brauchst, um dein Konto zu nutzen. Streak-Erinnerungen und Workshop-Nachrichten kannst du unter Einstellungen, Benachrichtigungen ausschalten.
- **Um KubeLab sicher zu halten und Missbrauch zu verhindern** (berechtigtes Interesse, Art. 6 Abs. 1 lit. f): Sessions, Server-Logs, das Protokoll der Lab-Zuteilungen, die Traffic-Zahlen der Labs, die Missbrauchsprüfung, Bot-Schutz, die Limits der Pläne und die Prüfung der Einladungen (`kl_seen`). Wir brauchen sie, um Konten zu schützen, Missbrauchsmeldungen zu Traffic von unseren Lab-VMs zu beantworten und früh zu merken, wenn jemand mit einem Lab anderen schadet.
- **Um Support- und Workshop-Anfragen zu beantworten und Kündigungen auszuführen** (Vertrag, rechtliche Pflicht oder berechtigtes Interesse). Ein KI-Assistent (Claude von Anthropic) entwirft Antworten auf Nachrichten an den Support. Er liest nur die Nachricht, die bisherigen Antworten und die Kontodaten, die für die Antwort nötig sind. Ein Mensch prüft jeden Entwurf und sendet ihn. Öffnest du eine Antwort nicht innert 10 Minuten in der App, schicken wir sie dir per E-Mail, wenn deine Adresse bestätigt ist.
- **Um KubeLab zu verbessern** (berechtigtes Interesse): Seitenaufrufe über Plausible und Produkt-Events. So sehen wir, welche Seiten und Übungen funktionieren.
- **Um Buchhaltungsunterlagen aufzubewahren** (rechtliche Verpflichtung, Art. 6 Abs. 1 lit. c): Das Schweizer Recht verlangt, dass wir Rechnungen und Zahlungsbelege aufbewahren.
- **Newsletter** (Einwilligung, Art. 6 Abs. 1 lit. a): Den Newsletter schicken wir erst, wenn du deine Adresse bestätigt hast. Jeder Newsletter enthält einen Link zum Abmelden.

Wir verkaufen keine Daten und zeigen keine Werbung. Wir treffen keine automatisierten Entscheidungen, die rechtliche Wirkung für dich haben.

## Wer deine Daten erhält

- **Dienstleister**, die für uns KubeLab hosten, E-Mails versenden oder Zahlungen entgegennehmen. Sie dürfen die Daten nur für uns verwenden. Siehe [Unterauftragsverarbeiter](/de/legal/subprocessors).
- **Stripe, Link und GitHub** verarbeiten einige Daten auch in eigener Verantwortung, Stripe zum Beispiel zur Betrugsprävention und Link für den Verkauf und die Mehrwertsteuer. Es gelten ihre eigenen Datenschutzerklärungen.
- **Die Kursleitung eines Workshops** sieht von ihren Teilnehmenden den Namen, den Fortschritt im Kurs des Workshops und die Hilfeanfragen. E-Mail-Adressen sieht sie nie.
- **Team-Admins** sehen Name und E-Mail-Adresse aller Mitglieder ihres Teams.
- **Alle mit dem Link** zu einem Zertifikat sehen die Seite des Zertifikats und sein Badge: den Namen auf dem Zertifikat, den Kurs und das Datum. Wir bitten Suchmaschinen, diese Seiten nicht zu indexieren.
- **Behörden**, wenn das Gesetz es verlangt.

## Länder

Wir hosten KubeLab in der EU. Unsere Anbieter verarbeiten Daten in der EU, Stripe, Resend, GitHub und Anthropic auch in den USA. Die Schweiz anerkennt den Datenschutz in den EU-Staaten als angemessen. Für die USA stützen wir uns auf das Swiss-U.S. und das EU-U.S. Data Privacy Framework, wenn der Anbieter danach zertifiziert ist. Sonst stützen wir uns auf die Standardvertragsklauseln der Europäischen Kommission in den Bedingungen des Anbieters zur Auftragsverarbeitung.

## Wie lange

- Konto, Sessions und Fortschritt: bis du dein Konto löschst.
- Gespeicherte Lab-Archive: Wir löschen sie, wenn du dein Konto löschst oder **Neu beginnen** wählst.
- Inaktive Konten: Wir löschen sie nach 24 Monaten ohne Anmeldung oder andere Nutzung, zusammen mit Fortschritt, Zertifikaten und gespeicherten Labs. Wir schreiben dir 30 Tage vorher eine E-Mail. Solange ein bezahlter Plan läuft, löschen wir kein Konto. Gesperrte Konten bewahren wir auf, solange wir sie brauchen, um Missbrauchsfälle zu bearbeiten.
- Lab-VMs: Wir bauen sie aus einem sauberen Image neu auf, bevor jemand anderes sie nutzt.
- Support- und Workshop-Anfragen mit den Antworten darauf: 12 Monate oder bis du dein Konto löschst, je nachdem, was früher eintritt. E-Mails an den Support, die wir als Spam aussortieren: 30 Tage.
- Protokoll der Lab-Zuteilungen: 90 Tage, auch nachdem du dein Konto gelöscht hast.
- Traffic-Zahlen eines Labs: bis 90 Tage, nachdem wir die Lab-VM gelöscht haben. Markierungen und ihre Belege: 90 Tage nach dem letzten auffälligen Traffic oder der letzten verdächtigen Zeile, oder 30 Tage, nachdem wir die Markierung verworfen haben. Dateien einer Lab-VM unter Quarantäne: 90 Tage. Markierungen und diese Dateien bleiben auch, nachdem du dein Konto gelöscht hast.
- Server-Logs: 30 Tage. Das gilt für die Logs der Web-App, des Lab-Gateways, des Egress-Proxys und des Servers selbst. Die Archivkopie, die wir davon aufbewahren: 90 Tage.
- Produkt-Events: Löschst du dein Konto, verlieren sie den Bezug zu dir und zählen nur noch für Statistiken.
- Datenbank-Backups: 30 Tage. Daten, die du löschst, verschwinden aus den Backups, sobald diese ablaufen.
- Zahlungsbelege: 10 Jahre, wie es das Schweizer Buchführungsrecht verlangt (Art. 958f des Obligationenrechts).
- Newsletter: bis du dich abmeldest. Dabei löschen wir deine Adresse und die Liste der Ausgaben, die wir dir geschickt haben. Eine Adresse, die nicht innert 7 Tagen bestätigt wird, löschen wir.

## Deine Rechte

Du kannst fragen, welche Daten wir über dich haben, sie berichtigen oder löschen lassen und eine Kopie in einem gängigen Format erhalten. Unter Einstellungen, Konto kannst du deine Daten selbst herunterladen und dein Konto löschen. Nach der DSGVO kannst du auch verlangen, dass wir die Verarbeitung einschränken. Eine Einwilligung kannst du jederzeit widerrufen. Das berührt die Verarbeitung vor dem Widerruf nicht.

Einer Verarbeitung, die wir auf unser berechtigtes Interesse stützen, kannst du jederzeit widersprechen.

Schreib an privacy@kubelab.ch. Wir können dich bitten, nachzuweisen, wer du bist. Du kannst dich auch bei einer Aufsichtsbehörde beschweren: in der Schweiz beim Eidgenössischen Datenschutz- und Öffentlichkeitsbeauftragten (EDÖB), in der EU bei der Behörde deines Landes.
