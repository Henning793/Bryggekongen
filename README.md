# Bryggekongen

Bryggebok for allkornbrygging, laget som en mobil webapp (PWA) for Android. Den erstatter papirboka: oppskrifter, logg på bryggedagen, målinger, vurderinger og sammenligning av versjoner av samme øl.

## Funksjoner (v1)

- **Øl og brygg:** hver øl (f.eks. «Lucky Jack APA») har flere brygg. Nytt brygg lages som kopi av det beste eller et valgfritt tidligere brygg.
- **Oppskrift:** malt (navn, EBC, kg), humle og tilsetninger (minutter, alfa %, gram), tørrhumle, gjær, vann, mesk, skylling, kok, gjæring og priming.
- **Beregninger:** estimert OG, IBU (Tinseth) og EBC (Morey), skalering til nytt volum, ABV fra målinger og bryggeeffektivitet lært fra tidligere brygg.
- **Bryggedag:** ett trykk lagrer klokkeslett per steg, koketimer med lyd, vibrasjon og varsel 5 minutter før og ved hver tilsetning, og notat om avvik på hvert steg. Skjermen holdes våken.
- **Gjæring:** tabell med OG, SG og FG, påminnelser om tørrhumling og tapping (kan legges i telefonens kalender), og primingkalkulator.
- **Vurdering:** 1–5 stjerner og fritekst, flere ganger per brygg.
- **Sammenligning:** to brygg side om side, med endrede verdier markert.
- **Import:** ta bilde av en side i bryggeboka, velg et bilde fra biblioteket eller last opp en PDF, så fyller Claude ut oppskriften og du retter før lagring.
- **Offline først:** alt lagres i telefonen og synkes til Supabase når det er nett. Sikkerhetskopi som fil under Innstillinger.

## Utvikling

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # beregningene
npm run build
```

Uten Supabase-variabler kjører appen bare lokalt i nettleseren.

## Oppsett av Supabase

1. Lag et prosjekt på [supabase.com](https://supabase.com) (gratisnivået holder).
2. Kjør `supabase/migrations/20261221000000_init.sql` i SQL Editor.
3. Legg inn e-postadressene som skal ha tilgang:
   ```sql
   insert into public.household_members (email) values ('far@eksempel.no'), ('henning@eksempel.no');
   ```
4. Under **Authentication → URL Configuration**: sett *Site URL* til adressen appen ligger på (f.eks. `https://henning793.github.io/Bryggekongen/`).
5. Under **Authentication → Sign In / Providers**: slå på e-post (magisk lenke). Andre som logger inn, får ikke se noe, fordi tilgang styres av `household_members`.
6. Bildeimport: installer [Supabase CLI](https://supabase.com/docs/guides/cli), så:
   ```bash
   supabase link --project-ref <prosjekt-id>
   supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
   supabase functions deploy import-notebook
   ```
   API-nøkkel lager du på [console.anthropic.com](https://console.anthropic.com). Hver import koster noen få øre.
7. Kopier *Project URL* og *anon public key* fra **Project Settings → API**.

## Publisering (GitHub Pages)

1. Repo → **Settings → Pages → Source: GitHub Actions**.
2. Repo → **Settings → Secrets and variables → Actions → Variables**: legg inn `VITE_SUPABASE_URL` og `VITE_SUPABASE_ANON_KEY` (anon-nøkkelen er offentlig og trygg å bygge inn).
3. Push til `main`. Appen havner på `https://<bruker>.github.io/<repo>/`.
4. Åpne adressen i Chrome på Android og velg **Legg til på startsiden**.

## Teknisk

- React, Vite og TypeScript. PWA med `vite-plugin-pwa`.
- Lokal database: IndexedDB via Dexie. Synk i `src/sync.ts` (siste endring vinner per øl og per brygg).
- Supabase: tabellene `beers` og `brews` lagrer hvert objekt som jsonb, beskyttet med radnivå-tilgang.
- Bildeimport: Supabase Edge Function i `supabase/functions/import-notebook` som kaller Claude (`claude-opus-5-5`) med strukturert JSON-svar.
