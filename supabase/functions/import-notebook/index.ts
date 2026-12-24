// Supabase Edge Function: leser et bilde av en side i bryggeboka, eller en PDF, med Claude
// og returnerer oppskrift, logg og målinger som JSON.
//
// Deploy:  supabase functions deploy import-notebook
// Nøkkel:  supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
import Anthropic from 'npm:@anthropic-ai/sdk';
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const num = { anyOf: [{ type: 'number' }, { type: 'null' }] };
const str = { type: 'string' };
const obj = (properties: Record<string, unknown>) => ({
  type: 'object',
  properties,
  required: Object.keys(properties),
  additionalProperties: false,
});

const schema = obj({
  beerName: str,
  style: str,
  brewNumber: num,
  date: { ...str, description: 'Bryggedato som YYYY-MM-DD, eller tom streng' },
  startTime: { ...str, description: 'HH:MM, eller tom streng' },
  batchLiters: num,
  malts: { type: 'array', items: obj({ name: str, ebc: num, kg: { type: 'number' } }) },
  yeast: str,
  mashWater: num,
  spargeWater: num,
  totalWater: num,
  mashTemp: num,
  mashMinutes: num,
  spargeTemp: num,
  spargeMinutes: num,
  boilMinutes: num,
  hops: { type: 'array', items: obj({ name: str, alpha: num, grams: { type: 'number' }, minutes: { type: 'number' } }) },
  dryHops: { type: 'array', items: obj({ day: { type: 'number' }, name: str, grams: { type: 'number' } }) },
  primingGramsPerLiter: num,
  stepTimes: {
    type: 'array',
    description: 'Klokkeslett som er notert for steg på bryggedagen',
    items: obj({ step: { type: 'string', enum: ['mash', 'sparge', 'boil', 'hop', 'other'] }, label: str, time: str, hopIndex: num }),
  },
  gravity: {
    type: 'array',
    items: obj({ date: str, label: str, kind: { type: 'string', enum: ['OG', 'SG', 'FG'] }, value: { type: 'number' } }),
  },
  footnotes: { type: 'array', items: str },
  uncertain: { type: 'array', description: 'Navn på felt som var vanskelige å lese', items: str },
});

const SYSTEM = `Du leser oppskrifter for allkornbrygging og gjør dem om til strukturerte data. Oftest er det en håndskrevet side fra en norsk bryggebok, men det kan også være en trykt oppskrift eller en PDF, på norsk eller engelsk.

Slik er sidene i bryggeboka vanligvis bygget opp:
- Øverst: ølnavn (ofte med nummer, f.eks. "Brown ale Nr 16"), dato (f.eks. 9/9-26 = 2026-09-09) og starttid (f.eks. 09⁰⁰).
- Malt med navn, EBC og kg. Gram (f.eks. havregryn 100 g) gjøres om til kg (0,1).
- Gjær, meskevann, skyllevann og totalt vann i liter. "Mesket korn" er ikke vann; ignorer det.
- En tidslinje med "Start mesk 66 °C kl 10:15 ✓", "skylling 10 min 78 °C kl 11:20", "start kok 60 min kl 11:35".
- Humletilsetninger: minutter før kokslutt, sort, alfasyre i prosent og gram. Protafloc, gjærnæring og antiskum er tilsetninger uten alfa (alpha = null).
- Tørrhumle med dag, sort og gram.
- En tabell med Dato og OG/SG/FG og %. Verdiene skrives som 1056 (ikke 1,056). "Original" er OG etter kok. En stjernemerket SG kan være "før kok".
- Fotnoter (* og **) forklarer avvik, f.eks. "*) før kok", "**) tilsatt 2 l vann".
- Priming: gram sukker per liter.

Regler:
- Ikke gjett. Bruk null eller tom streng når noe ikke står på siden.
- Legg navnet på hvert felt du er usikker på i "uncertain" (f.eks. "mashWater", "gravity", "hops").
- Bruk desimaltall (4,5 kg → 4.5).
- Regn om til kg, gram, liter og °C hvis oppskriften bruker andre enheter. Farge i SRM eller Lovibond gjøres om til EBC.
- Målinger skrives alltid som 1056, også når kilden har 1.056. Ta bare med faktiske målinger i "gravity", ikke forventede verdier.
- Inneholder dokumentet flere oppskrifter, bruk den første og skriv det i "footnotes".
- For humle i stepTimes: sett hopIndex til posisjonen i hops-listen.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

  try {
    // Bare medlemmer av husstanden får bruke importen (den koster penger).
    const auth = req.headers.get('Authorization') ?? '';
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: member, error: memberError } = await sb.rpc('is_member');
    if (memberError || member !== true) return json({ error: 'Ikke tilgang. Logg inn med en godkjent e-post.' }, 403);

    const { image, mediaType, pdf } = (await req.json()) as { image?: string; mediaType?: string; pdf?: string };
    if (!pdf && (!image || !mediaType?.startsWith('image/'))) return json({ error: 'Mangler bilde eller PDF.' }, 400);
    const source = pdf
      ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: pdf } }
      : { type: 'image', source: { type: 'base64', media_type: mediaType, data: image } };

    const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });
    const response = await client.beta.messages.create({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      thinking: { type: 'adaptive' },
      output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
      system: SYSTEM,
      messages: [
        {
          role: 'user',
          content: [
            source,
            { type: 'text', text: 'Les oppskriften og fyll ut skjemaet.' },
          ],
        },
      ],
      // deno-lint-ignore no-explicit-any
    } as any);

    if (response.stop_reason === 'refusal') return json({ error: 'Claude kunne ikke lese oppskriften.' }, 422);
    if (response.stop_reason === 'max_tokens') return json({ error: 'Svaret ble for langt. Prøv én side eller én oppskrift om gangen.' }, 422);
    // deno-lint-ignore no-explicit-any
    const text = (response.content as any[]).filter((b) => b.type === 'text').map((b) => b.text).join('');
    return json(JSON.parse(text));
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: 'For mange forespørsler. Prøv igjen om litt.' }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: 'ANTHROPIC_API_KEY mangler eller er feil.' }, 500);
    if (e instanceof Anthropic.APIError) return json({ error: `Claude-feil: ${e.message}` }, 502);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
