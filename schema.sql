-- Volledige eindtoestand van de database (stand 23 nov 2026, na migratie-2026-11-23-bezoeken.sql).
-- Voor een bestaande database: draai de migratie, niet dit bestand.

-- Aanmeldingen: alleen naam, avond, aantal personen en de bron (bv. "flyer"); geen contactgegevens.
CREATE TABLE IF NOT EXISTS aanmeldingen (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  naam TEXT NOT NULL,
  avond TEXT NOT NULL CHECK (avond IN ('23', '24')),
  aantal INTEGER NOT NULL DEFAULT 1 CHECK (aantal BETWEEN 1 AND 10),
  aangemaakt TEXT NOT NULL,
  bron TEXT NOT NULL DEFAULT 'direct' CHECK (length(bron) BETWEEN 1 AND 20)
);

-- Bezoeken: anonieme dagteller per bron. Eén rij per dag (Europe/Amsterdam) per bron, alleen een aantal.
-- Geen IP-adres, user-agent, referrer of andere kenmerken van de bezoeker.
CREATE TABLE IF NOT EXISTS bezoeken (
  datum TEXT NOT NULL,
  bron TEXT NOT NULL CHECK (length(bron) BETWEEN 1 AND 20),
  aantal INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (datum, bron)
);
