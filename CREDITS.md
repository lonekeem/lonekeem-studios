# Credits & Licenses — After the Quiet v1.9.0 (Story Mode)
Lone Keem Studios · created by Keem

| Asset | Source | License |
|---|---|---|
| Rigged humanoid + animations (`public/models/`) | Quaternius — Universal Animation Library (quaternius.com) | CC0 |
| Vehicles: sedan, SUV, luxury SUV, sports hatchback, pickup, van, police, taxi, ambulance, delivery box truck, delivery-flat tractor (`public/models/cars/`) | Kenney — Car Kit 3.1 (kenney.nl). Downloaded from OpenGameArt mirror of the official pack (SHA-256 `fac7dacac5c7874348cf19729af3ef205f3d366493edaf0a827d93f4fdf3d0c4`, matches Kenney's published hash). License: CC0 1.0. | CC0 (see `public/models/cars/KENNEY_LICENSE.txt`) |
| Semi trailer body, military canvas cover, and replacement 5-spoke rims on Kenney bodies | Original in-repo geometry (`src/mp/town/kenneyCars.js`), using Kenney wheels' scale and Kenney delivery-flat as the tractor / military cab | © Lone Keem Studios (original extras) on top of Kenney CC0 bodies |
| First-person arms and hands, driving cockpits (dashboard, steering wheel, A-pillars, hood), and higher-detail weapon meshes | Original in-repo procedural geometry (`src/game/viewmodel.js`, `src/game/cockpit.js`, `src/game/weaponsHQ.js`). No third-party gun packs and no brand logos. | © Lone Keem Studios |
| Quiet Falls wilderness (Pine Ridge foothills, Cedar River and bridge, Hunter Cabins, South Woods) and zone streaming | Original in-repo procedural geometry (`src/mp/town/wilds.js`) | © Lone Keem Studios |
| PBR textures (asphalt, mud, forest ground, bark, rust, planks) and HDRI sky (`public/tex/`) | Poly Haven (polyhaven.com) | CC0 |
| Character portraits, title art | Removed in v1.3.1 (no photos ship with the game) | — |
| Footsteps, melee impacts, reload clicks/latches, shell casings, glass, metal, wood, door, cloth, coins (`public/sfx/step_*`, `punch*`, `bat*`, `flesh*`, `metal*`, `shell*`, `glass*`, `plank*`, `reload_*`, `cloth*`, `door_open`, `creak`, `knife`, `chop`, `coins`) | Kenney — Impact Sounds & RPG Audio (kenney.nl), converted to mp3 | CC0 (see `public/sfx/KENNEY_LICENSE.txt`) |
| Per-weapon gunshots, reloads and dry-fire clicks (`public/sfx/gun_*`, `reload_pistol`/`revolver`/`smg`/`shotgun`/`rifle`/`lever`/`heavy`/`crossbow`/`flamer`/`launcher`/`harpoon`, `click_pistol`/`revolver`/`shotgun`/`rifle`) | ElevenLabs Sound Effects v3, prompted to match each in-game weapon, trimmed and loudness-matched | © Lone Keem Studios |
| Flamethrower whoosh/roar loop (`public/sfx/flame_loop`, short `gun_flamer` whoosh) | ElevenLabs Sound Effects v2, seamless loop, original prompt, loudness-matched | © Lone Keem Studios |
| Chainsaw motor (`public/sfx/melee_saw`) and Guard SAW light-machine-gun burst (`public/sfx/gun_saw`) | ElevenLabs Sound Effects v3, original prompts, trimmed and loudness-matched | © Lone Keem Studios |
| Explosion, thunder, rain loop, truck engine, zombie growls/moans/attacks/eating, boss roar (`public/sfx/explosion`, `thunder*`, `rain_loop`, `truck_loop`, `z_*`, `boss_roar`) | Procedurally synthesized by `tools/make_audio.py` (numpy + ffmpeg) | © Lone Keem Studios |
| Victim screams in the opening and feeding scenes (`public/sfx/scream0`–`scream3`) | ElevenLabs Sound Effects v3, original human panic/attack vocals, loudness-matched to about −18 LUFS | © Lone Keem Studios |
| Online town weather: rain loop, thunderstorm loop, two thunder claps, winter wind (`public/sfx/wx_rain_loop`, `wx_storm_loop`, `wx_thunder1`, `wx_thunder2`, `wx_snow_loop`) | ElevenLabs Sound Effects v2 (seamless loops for the beds), original prompts, loudness-matched | © Lone Keem Studios |
| Per-class car and truck sounds (`public/sfx/veh/{kind}/`: idle loop, drive loop, start-up, horn, door open/close, brake squeal, tire skid). Crash hits reuse the existing `car_hit_*` / `car_glass*` banks. | ElevenLabs Sound Effects v2 (seamless idle and drive loops) and v3 (one-shots), original prompts for each in-game vehicle class, converted to mono 22.05 kHz 32 kbps and loudness-matched. | © Lone Keem Studios |
| Music, wind, UI tones, synth fallbacks | Synthesized at runtime with Web Audio (`src/audio.js`) | © Lone Keem Studios |
| Engine / tools | three.js (MIT), Vite (MIT), Capacitor (MIT) | MIT |
| Opening cutscene audio (`public/music/atq-prologue.mp3`) | ElevenLabs: narrator voice Jake – Deep, Calm, Dark; Keem = Young Jamal, Nia = Myriam, Dad = Carlton C-Well (their in-game voices); original score ElevenLabs Music v2.5 (instrumental); hammer, radio, zombie groans, door and heartbeat effects ElevenLabs Sound Effects v3. Mixed for Lone Keem Studios. | © Lone Keem Studios |
| Zombie voices (`public/sfx/zvo_*`) | ElevenLabs Sound Effects (via Fal `fal-ai/elevenlabs/sound-effects/v2` for the 18 mixed-voice variants and new Runner / Tank / Spitter banks), original per-profile zombie vocals, loudness-normalized to about −18 LUFS. Older male/female/teen/elder/brute/gurgler/boss/feeding banks remain as fallbacks. | © Lone Keem Studios |
| Runner / Tank / Spitter action sounds (`public/sfx/acid_spit*`, `acid_sizzle*`, `acid_splat*`, `tank_charge*`, `tank_stomp*`) | ElevenLabs Sound Effects (via Fal `fal-ai/elevenlabs/sound-effects/v2`), original cartoon game effects for Lone Keem Studios | © Lone Keem Studios |
| Multiplayer Say lines and voice previews (`public/sfx/qc/`) | ElevenLabs eleven_v4 library voices: Young Jamal, Miles, and Sia (complete 48-line sets in this build); Coming-soon previews also for Jett, J. Thomas, Jarnathan, Ivanna, Sabrina, Kayla, and Katie. Loudness-matched to about −18 LUFS, mono 22.05 kHz. No real person's voice was cloned. | Audio: © Lone Keem Studios |
| Voiced dialogue & shouts (`public/sfx/v/`) | In-game spoken lines and barks are ElevenLabs voices (Young Jamal, Myriam, Carlton C-Well, and the library voices listed in the README), loudness-matched to about −18 LUFS. A small number of unused leftover clips from an older Kokoro-82M pass may still sit in the folder but are not played. Subtitles stay on; voices can be turned off in Settings. No real person's voice was cloned. | Audio: © Lone Keem Studios |


## feat/voices audio pass
- Opening/feeding victim screams (`scream0`–`scream3`) remade with ElevenLabs Sound Effects v3. These replace the old procedural oscillator screams, which sounded robotic.
- The last 10 spoken lines that were still on Kokoro (4 Dad lines the old filter had blocked, 3 Nia lines, plus Coach Brickman, Ronnie and Mall Santa) remade with ElevenLabs eleven_v3, same character voices as the rest of the game (Dad = Carlton C-Well, Nia = Myriam).

## v2.0.0 character art pass
- Stylized-avatar look for every character (big expressive eyes, larger heads, chunky sneakers/boots, new outfits: Varsity "B", Purple Hoodie, Red Flannel, Raider mask/goggles, rectangular glasses, short jaw beard, backwards cap, cargo pants). All faces, outfits, decals (the "B" patch, the hoodie bunny) and accessories are original procedural geometry / canvas drawings made in-repo (`src/game/looks.js`, `src/game/chars.js`) — no third-party character models, textures, or reference images are used. Rig and animations remain the CC0 Quaternius set.
- `tools/lineup.html` is a dev-only studio lineup page for reviewing the cast.

## v1.8.0 audio additions
- New/rewritten lines for Ch10–11 and the dialogue pass, Kokoro stock voices (Dr. Vance: af_nicole).

## v1.7.1 audio additions
- Menu theme, studio ident, intro sting and loading music: original score generated with ElevenLabs Music v2.5 for Lone Keem Studios, instrumental. The v1.9.24 studio ident also uses a short ElevenLabs voiceover (Jake). From v1.9.135 the app-open ident (`public/music/atq-studio-sting.mp3`) uses the original "Lone Keem Studios" voice from `atq-studio-intro.mp3` mixed over a new ElevenLabs Music v2.5 cinematic bed. The original files stay in the repo. From v1.9.136 the app-open ident is an animated Lone Keem Studios logo video (`public/video/atq-studio-ident.mp4`) made with ElevenLabs image and video tools, with that same approved sting mixed into the file. It crossfades into the approved opening splash. © Lone Keem Studios.
- Procedural SFX (footsteps mud/asphalt, zombie shuffles, breathing, jump/land, roll, squelches, car alarm, wind, tires) synthesized in-repo by `tools/sfx3d.py` — original, CC0.
- All voices: Kokoro-82M stock voices (Apache-2.0), rendered locally with free tools; no voice cloning, no paid TTS. All voice lines are subtitled.
