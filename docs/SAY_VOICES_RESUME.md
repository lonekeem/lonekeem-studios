# Resume: remaining player voices and mission says

This build ships a complete Say-line set for **Jamal**, **Miles**, and **Sia** only. Play as Keem is locked to Jamal. Male default is Miles, female default is Sia. Other catalog voices are listed in the picker as Coming soon and cannot be selected. Missing clips fall back to the default voice for that gender. Mission player replies still use the existing `male` / `female` hashed clips in `public/sfx/v/`.

Do not spend ElevenLabs credits until the plan has been refilled, and never fall back to Fal.

## Still to generate (eleven_v4, `creative_generate_speech`, generations_count=1)

- `kayla_qc_03` — 12 Reply lines (yes, no, sorry, coming, gotit, withyou, lead, goahead, nice, later, stay, allgood). Then mark Kayla ready in `READY_VOICES`.
- QC batches (48 lines, 4 batches each) for: Jett, J. Thomas, Jarnathan, Ivanna, Sabrina, Katie. (Kayla already has qc_00–qc_02.)
- Mission player-say batches (15 lines, 2 batches each) for all 10 voices. Split into `public/sfx/v/{vhash(voiceSlug+'|'+text)}.mp3`, then switch `missionWho()` to the chosen voice instead of male/female.

Batch list and prompts: `/workspace/atq-sayvoices-audio/batches.json` and `/tmp/qc_prompts/`. Raw takes: `/workspace/atq-sayvoices-audio/raw/`. Split with `tools/qc_split_voices.py`. Flow IDs: `/workspace/atq-sayvoices-audio/flows.json`. Status notes: `/workspace/atq-sayvoices-audio/PROGRESS.txt`.

After new clips land, add the voice id to `READY_VOICES` in `src/mp/voices.js`, keep the gender filter, and drop the Coming soon state for that row. Re-run `node tools/t_voices.mjs`.

Voice ids: Jamal `6OzrBCQf8cjERkYgzSg8`, Miles `vSjOBQp24DUB2COr2xI9`, Jett `6IwYbsNENZgAB1dtBZDp`, J. Thomas `f5gk6ENs9vgDBvfkTj7e`, Jarnathan `c6SfcYrb2t09NHXiT80T`, Sia `CUvmi6RSy4BQr6vnMyEw`, Ivanna `4NejU5DwQjevnR6mh3mb`, Sabrina `mHPpgPSVrgsh61IlrDeD`, Kayla `aTxZrSrp47xsP6Ot4Kgd`, Katie `YyRJWuwyhKdMZRRnm464`.
