# Unreleased (feat/ranks-1000, AQG-134) — Level 1000 ranks, Legend tiers, clan-creation level gate, everyone's level visible

`#touch` unchanged, `#btnLobby` / "Play as Keem" / "Keem Family Farm (Safe Haven)" / Auto-Mod / Notifications kept, Kemy untouched.

- Levels 1–1000. Lv 1–99 and their XP are exactly as before (nobody loses a level); from Lv 99 the XP per level grows by only +10 (Lv 99→100 = 4,070 XP, Lv 999→1000 = 13,070 XP; Lv 1000 = 7,926,390 career XP). `levelOf` is a binary search.
- Tiers: Rookie 1 · Scout 5 · Survivor 10 · Hunter 15 · Veteran 20 · Elite 30 · Legend 40 · **Grand Legend 100 · Mythic Legend 250 · Immortal Legend 500 · Eternal Legend 750 · Apex Legend 1000**, each with its own emblem + colour; $100 per level, tier bonus $300 (up to Legend) / $1,000 / $2,500 / $5,000 / $10,000 / $25,000.
- Rank guide (tap the rank card in Inventory / Online profile): every tier, XP and bonus, your next tier.
- Supabase (applied): `career_ranks_1000` (CHECK lv 1..1000 + `lb_rank_submit` clamp 1000), `rank_levels_lookup` (`rank_levels(uuid[])`, read-only). NOT applied yet: `20261211_clan_create_min_level.sql` (clan_create needs career Lv 10) — apply at release together with this client.
- Clans: creating (buying) a clan needs Lv 10 (Survivor); browsing, requesting and accepting invites stay open at any level. The client syncs the rank right before `clan_create`.
- Everyone's level: lobby presence (hosts and browsers) carries `rk` and re-tracks on level-up; "Who's in the lobby" list + a badge for every player in each room card; badges in friends list, clan members and player cards (`src/mp/rankSlots.js`).
- Proof: `tools/proof_134_ranks1000.mjs` (844x390, 390x844, 1280x800).

# v1.9.209 — Combined fast bundle: 15 features in one APK (versionCode 237)

`#touch` unchanged (test:ctl ALL OK, 0 page errors, 0 404s), `#btnLobby` and "Play as Keem" kept, "Keem Family Farm (Safe Haven)" kept, v1.9.208 Auto-Mod + v1.9.207 Notifications kept, Kemy untouched.

- Merged from `/home/box/atq-work/` worktrees into `atq-mega-bundle` (branch `feat/mega-bundle`): AQG-121 Private Messages + Profile Photo (`atq-dm-avatar`), AQG-123 Friends List & Clan Invites (`atq-friends-invites`), AQG-124 Harder MP & roaming zombies (`atq-mp-zombies`), AQG-125 MP enemy auto-lock (`atq-mp-autolock`), AQG-127 item dropping & safe trading (`atq-item-trade`), AQG-128 Timed World Boss (`atq-world-boss`), AQG-129 Cosmetics & Weapon Skins shop (`atq-cosmetics`), AQG-130 Most Wanted bounties (`atq-bounties`), AQG-131 Clan tags & weekly clan leaderboard (`atq-clan-lb`), AQG-132 Survivor Pass (`atq-survivor-pass`), AQG-133 Player Profiles & chat invites (`atq-player-profiles`), AQG-134 Rank Levels & Prestige Badges (`atq-ranks`), AQG-135 Achievements (`atq-achievements`), AQG-136 What's New + 1-Tap Join Friend (`atq-whatsnew-join`, committed code only; its uncommitted copy of the friends files was dropped in favour of `atq-friends-invites`), AQG-137 30 new hairstyles (`atq-hairstyles`).
- Merge fixes: `town.js` hello keeps the server-only role (AQG-126) + clan; chat lines carry role, clan tag and rank; lobby track sends uid + ctag + rk; leaderboards show clan tag + rank badge + staff check; World Boss keeps MEGA hit damage under AQG-124 tuning and is never draw-culled; one `atq:pvpkill` per real takedown (Survivor Pass, Rank XP, career PvP kills share it; same-victim re-kills within 2 min don't count); `atq:stat` bosses/bounties for achievements; cloud save carries `pass` + `ach`.
- Supabase: all 7 new migrations (dm_avatars, friends_clan_invites, friend_rooms, clan_points, player_card, game_invites, career_ranks) were already applied on wwdwbnhswynjcxeerdgz; verified functions/tables exist, nothing new applied.
- Fast release per Keem: `npm run build` + `npm run test:ctl` only. The 15 per-feature multi-size Playwright proof suites were NOT run on the bundle.
Not tested: real phones, the real Android APK install, live multi-account online play.

# v1.9.208 — Auto-Mod, Staff report alerts, one-tap Make/Remove Mod, red/blue staff checks (AQG-126, versionCode 236)

`#touch` unchanged (test:ctl ALL OK), `#btnLobby` and "Play as Keem" kept, minimap size unchanged, "Keem Family Farm (Safe Haven)" kept, Kemy untouched.

- Filter: new `src/mp/filter.js` (`chatSeverity` → null / 'warn' / 'severe'), mirrored on the server as `atq_mp.chat_severity` (same word lists). Whole-word matching with a few endings, leetspeak map, symbol-joined letters (f*ck, s-h-i-t), spaced letters (f u c k), squeezed repeats (fuuuck); severe phrases (kill yourself, hang yourself...). Gaming talk like "kill you", "shoot the horde", "gas the car", "hoe" (farm) is not flagged.
- Server (`supabase/migrations/20261211_automod_reports.sql`, applied as `aqg126_automod_reports`): `atq_mp.reports` gets `source` ('player'/'automod'), `severity`, `auto_kicked`, `room`, `flagged_text`. `public.mp_chat_send` no longer raises on bad language: it calls the internal `atq_mp.automod_flag` (not executable by anon/authenticated) which logs the AUTO-MOD report, counts strikes (2-hour window), and on severe / strike 2 inserts a `kicks` row ("Removed for inappropriate chat") + `mod_audit` `automod_kick`; it returns `{blocked:true, kicked, strikes, notice}` (older APKs only broadcast rows with `text`, so they never send a flagged line). Staff are never auto-kicked. New `public.mp_chat_flag` (server re-checks the text) and `public.mp_mod_report_count` (staff only). `mp_mod_reports` adds automod/severity/auto_kicked/flagged_text/target_role/muted/banned and fixes resolved clan-banner queues reappearing. `lb_top` / `lb_life_top` rows add `staff` (admin/moderator) for checks.
- Client: `mod.js` `sendChatChecked` / `flagChat` / `reportCount` (+ localhost fake-auth preview). `town.js` never broadcasts flagged lines (and drops flagged lines from old/modified peers), shows the strike-1 warning, and on kick shows the red "Removed for inappropriate chat" notice and exits the room. `modui.js`: Staff tab + Reports red count (20 s poll + `atq-staff` broadcast ping on every report), top banner for new reports, AUTO-MOD vs PLAYER REPORT cards with exact text and Auto-kicked state, one-tap Kick / Mute 1h / Ban 24h / Delete Chat / Resolve / Dismiss; admin-only Make Mod / Remove Mod on Players & Testers and Players rows (server `need_admin()`; admin can't be demoted).
- Checks: new `src/mp/badges.js` (red = Admin, blue = Moderator; roles only from the server: `mp_staff_badges`, RPC fields; the hello payload role is no longer trusted for remote tags). Name tags (`clanBanner.js drawNameTag`), town chat, Staff rows, roster, leaderboards, clan members, lobby game cards (host uid in presence).
- Verified on the real project inside always-rolled-back blocks: warn → blocked + strike 1, 2nd warn → auto-kick + `kick_reason` "Removed for inappropriate chat", severe "kys" → instant kick, clean line stored, player gets "staff only" on counts and "admin only" on setRole, admin sees the AUTO-MOD row, admin self-demote refused; 0 automod reports / kicks / audit rows / chat rows left behind; `automod_flag` not executable by anon/authenticated.
- Proof: `/home/box/atq-work/atq-automod-proof/` (`tools/proof_126_automod.mjs`, 852x393 / 915x412 / 1024x471, all Supabase traffic blocked, localhost fake-auth preview). `npm run test:ctl` ALL OK.
Not tested: real phones, the real Android APK install, live multi-account moderation (a real moderator account + a real player being auto-kicked online).

# v1.9.207 — Notifications: daily come-back reminders + message alerts (AQG-122, versionCode 235)

`#touch` unchanged (test:ctl ALL OK before release, after rebase onto v1.9.206), `#btnLobby` and "Play as Keem" kept, minimap size unchanged, "Keem Family Farm (Safe Haven)" kept, Kemy untouched.

- New `src/ui/notify.js` (loaded from the end of `src/main.js`): Settings → **Notifications** row (`#sNotify`, first item in `.sCols`, full width): **Daily Reward Reminders** + **Message Alerts** toggles (`localStorage atq.notify.v1`, per device, both default On), status line (Enabled + next reminder time / Tap Enable to allow / Blocked in phone|browser settings / Not supported), **Enable** and **Test Notification** buttons. Permission is only requested from a tap (Enable, turning a toggle on), never on load.
- Android APK: `@capacitor/local-notifications@8.3.1` (Capacitor 8). Channels `atq_daily` (default importance) + `atq_msgs` (high). On app leave (`bgPause.onAppLeave`) it schedules ids 12201–12203 from `planReminders()` using `loginCore` status: unclaimed today -> ~3 h later if before 9 PM (else 10 AM), claimed -> tomorrow 10 AM, plus two follow-ups at 10 AM the next days. Copy: "After the Quiet — Daily Reward Ready!" / "Come back to Quiet Falls to claim your daily reward and keep your streak alive." App open/return cancels them and clears delivered ones, so it never nags while playing. Alarms are inexact (`allowWhileIdle`), survive the app being closed and reboots (plugin boot receiver). Tapping a daily reminder opens the Daily Rewards calendar.
- Manifest: `POST_NOTIFICATIONS` added; the plugin's `SCHEDULE_EXACT_ALARM` is removed with `tools:node="remove"` (Play policy; reminders can be a few minutes late). Status-bar icon `res/drawable/ic_stat_atq.xml` (white moon + skyline), tint #3DDC84 via `capacitor.config.json` `plugins.LocalNotifications`. `android/capacitor.settings.gradle` + `app/capacitor.build.gradle` include `:capacitor-local-notifications` (committed with `../node_modules` paths). Verified: `assembleDebug`, `bundleDebug` (release.sh) and `bundleRelease` all build; merged APK permissions = INTERNET, POST_NOTIFICATIONS, RECEIVE_BOOT_COMPLETED, WAKE_LOCK.
- Web: Notification API (falls back to `serviceWorker.showNotification` on Android Chrome; `public/sw.js` got a `notificationclick` handler that focuses the game). Daily reminder only fires while the tab stays open in the background.
- Messages: listens for `window` event `atq:dm-received` (detail `{ id, fromName|from|name, text|body, peer|peerId|fromId|uid, active, mine }`); also `window.__atqNotify.dm(detail)`. App visible and not in that thread -> top toast `#ntfToast` "New message from <name>" + preview, tap -> dispatches `atq:open-messages` `{ peer }` and calls `window.__atqMessages.open(peer)` (or clicks `#btnMessages`) if present. App/tab hidden -> system notification (native: immediate local notification on `atq_msgs`). Dedupe by message id. In-thread check uses `detail.active` or `window.__atqMessages.activePeer`. **AQG-121 (Messages) was not on main at release time** — it must fire `atq:dm-received` and expose `window.__atqMessages.open/activePeer` (or listen for `atq:open-messages`) for this to light up.
- Honest limits: closed-app remote push for messages needs Firebase Cloud Messaging (`google-services.json` + a server sender, e.g. a Supabase function) — not built. Background message alerts only work while the app/tab is still alive with its realtime connection.
- Proof: `/home/box/atq-work/atq-notifications-proof/` (`tools/notify_proof.mjs`, ALL OK at 852x393, 915x412, 1024x471: settings row framed, toast, background DM -> system notification, dedupe, daily plan scheduled on leave, Message Alerts off saved).
Not tested: real phones, real Android 13+ permission prompt / lock-screen delivery of the scheduled reminders, the Test Notification on a device, FCM closed-app push.

# v1.9.206 — New Player Welcome Starter Pack (AQG-120, versionCode 234)

`#touch` unchanged (test:ctl ALL OK), `#btnLobby` and "Play as Keem" kept, minimap size unchanged, "Keem Family Farm (Safe Haven)" kept, Kemy untouched.

- New `src/ui/welcomePack.js`: one-time "Welcome to Quiet Falls! — New Player Starter Pack" popup (z-index 98, above the tutorial offer) on the title screen once the age gate / intro / sign-in are out of the way. Rewards: **$500 cash** (`save.cash`, the shared wallet), **9mm Pistol** (`WEAPONS.pistol`, added to `save.owned`, full 12-round mag in `save.mags.pistol`, equipped when `save.cur` is fists) + **48 light rounds** (`save.ammo.light`), **+1 Medkit** (`save.meds`; the town bag mirrors it via `seedLoadout`), and the **Day One Survivor** title.
- Title: `weeklyCore.js` TITLES gets `day_one` (AQG-118 system); `weekly.js` `grantTitle(id, auto)` unlocks it and auto-equips it only when the player never picked a title (equipped is nothing or the untouched default Quiet Survivor; `eqAt = 1` so any real choice on any device still wins). It rides the existing hello look (`wtitle`) so others see it in gold above the name.
- One-time guard: `localStorage atq.welcome.v1` + `save.welcomePackClaimed` (cloud save; `mp/savemerge.js` keeps it true on every device). The flag is written before anything is paid and the claim re-reads storage, so refresh / double tap / second tab can't pay twice. `isThinSave` ignores the pack so a fresh install still loads the account's cloud save. Existing players see it once as well. No server migration needed (the pack lives in the existing save/profile JSON; the cash guard allows +$500).
- Never shown to automated runs: skipped for webdriver, `?noprologue=1`, `?step=`, `?prologue`, `?god`, `?nowelcome`; `?welcome=1` forces it for proofs. Daily Rewards waits while the pack is open; hardware Back = Later.
- Story note: owning the pistol from the pack means Chapter 1's lockbox pickup is skipped for those players (existing behaviour when the pistol is already owned).
- Proof: `/home/box/atq-work/atq-welcome-gift-proof/` (`tools/proof_120_welcome.mjs`, ALL OK at 852x393, 915x412, 1024x471: popup auto-opens, fits without scrolling, claim pays once, inventory/title checks, reload does not re-show, wiped save keeps the device flag, test URLs never show it). `npm run test:ctl` ALL OK.
Not tested: real phones, real Android APK install, live Google sign-in / cloud sync of the claim.

# v1.9.205 — Admin Players & Testers list (AQG-119, versionCode 233)

`#touch` unchanged (test:ctl ALL OK before release), `#btnLobby` and "Play as Keem" kept, minimap size unchanged, "Keem Family Farm (Safe Haven)" kept, Kemy untouched (its admin New Members list was read for the look only).

- Admin UI (`src/mp/modui.js`, `src/style.css`, `src/mp/world.js`): Online → Staff → **Players & Testers** (first view for the admin, hidden for moderators and players). Counts (Total users / Testers / Active 24h / Active 7d), filters All / Testers / Regular / Recent, search by name or ID, Refresh, one row per person with ADMIN / MOD / TESTER / NEW badges, platform + version + build, joined, last active, sessions/devices, and a one-tap + Tester / ✓ Tester button. On short landscape phones the profile card and "Admin" title fold away while the roster is open so the list gets the room.
- Check-in (`src/mp/installs.js`, called once from `src/main.js` ~7 s after launch, again after a Google sign-in): random install id (`atq.guest`, same id as the guest leaderboard), in-game name (none for under-13), platform, `ATQ_VER`, channel (debug APK / release / web / dev). Localhost never writes unless `atq.ping.local=1`.
- Testers: automatic for the debug (test) APK and `?tester=1` links (sticky, `?tester=0` clears); Keem's toggle overrides.
- Supabase (`supabase/migrations/20261211_app_installs_roster.sql`, applied as `aqg119_app_installs_roster`): `atq_mp.app_installs`, `atq_mp.tester_flags` (RLS on, no policies, no grants), `public.atq_app_ping` (anon + authenticated, own install only, secret-hash checked, 2-minute quiet window, sessions counted after 30 minutes), `public.atq_admin_roster` and `public.atq_admin_set_tester` (authenticated only, `atq_mp.need_admin()` inside, toggles audited in `mod_audit`). Older players (Google accounts, guest leaderboard entries) show up too.
- Verified on the real project: anon gets permission denied on the admin RPCs, a non-admin signed-in role gets "admin only", the admin call returns the list; the synthetic test install was deleted afterwards (app_installs / tester_flags / tester audit rows back to 0).
- Proof: `/workspace/atq-admin-roster-proof/` (852x393, 915x412, 1024x471: `*-02-admin-roster-all.png`, `*-03-admin-testers-filter.png`, `*-01-nonadmin-hidden.png`; `proof.log` ALL PASS, `ctl.log` ALL OK). Proofs block all Supabase traffic and use the localhost fake-auth preview data.
Not tested: real phones, the real Android APK install / check-in from a phone, Keem's real Google sign-in opening the roster.

# v1.9.204 — Downed players lie on the ground (AQG-117 pose fix, versionCode 232)

`#touch` unchanged (test:ctl ALL OK), `#btnLobby` and "Play as Keem" kept, minimap size unchanged, "Keem Family Farm (Safe Haven)" kept, Kemy untouched.

- Cause: the town played the Death01 clip once but never marked the Char as dead, so when the clip finished the Char's mixer blended back to Idle_Loop: a downed player (and a dead one waiting to respawn) stood up again after ~1.5 s, for themselves and for everyone watching.
- Fix: `town.js` `die()` and `motion.js` `driveRemote()` set `P.dead = true` before playing Death01, so the existing `Char.holdDead()` freezes the last frame of the fall (hips ~0.06 m, head ~0.15 m above the road, face up). Revive / respawn already clear it (`resetPose` and the `_down` reset in `driveRemote`), and Give Up / bleed-out / finishing blow keep the held pose (no standing frame in between).
- Camera (`town.js`): while `RV.isDown()` the follow camera eases down 0.3 m and tilts 0.22 rad toward the body (first-person eye drops to 0.55 m).
- Marker (`revive.js`): the green cross sits 1.05 m over the body's hips while lying (was 2.1 m over the root); the name tag (`computeTagY`) drops to 0.62 m while lying.
- Proof: `/workspace/atq-revive-pose-proof/` (`tools/revive/pose.mjs`: lying / revived standing / Give Up stays down / respawn standing checks, ALL PASS at 852x393, 915x412, 1024x471; `tools/revive/e2e.mjs` still ALL PASS at 852x393). Shots `*-p1-B-own-view-downed.png`, `*-p2-A-sees-downed-clanmate.png`, `*-p3-A-reviving-hold.png`, `*-p4-B-revived-standing.png`.
- Notes: the proof harness runs in software GL, so weather (rain) differs between shots. Normal PvP deaths also stay lying on the ground until respawn now.
Not tested: real phones, the live online lobby over a real network.

# v1.9.203 — Realistic combat feel and hit contact in Quiet Falls free roam (AQG-111, versionCode 231)

`#touch` unchanged (test:ctl ALL OK before release), `#btnLobby` and "Play as Keem" kept, minimap size unchanged, "Keem Family Farm (Safe Haven)" kept, Kemy untouched.

- Melee contact timing (`src/mp/town/town.js`): the swing clip is retimed so its full-extension frame lands exactly when the hit resolves (wind-up to contact 0.12-0.26 s by weapon weight, never on frame 0). Nothing takes damage before contact; swinging at air or at someone behind you does nothing. Reach follows how far the weapon visibly gets (story melee reach + 0.15 m), with the story's front-arc test and a soft lock that turns you toward the nearest zombie or enemy player in front.
- Hit reactions (`src/mp/town/zombies.js`): knockback scales with the hit (fist / pistol light, shotgun / bat / axe heavy), headshots play Hit_Head, snap the head back and stagger longer; light rapid fire no longer restarts the flinch clip. Armored Brute per-player damage tracking (night boss rewards) kept through the rebase.
- Effects (`src/mp/town/combatFx.js`, new): directional blood burst at the contact point, bullet sparks / dust, small floor splats, camera punch and a short hit-stop on heavy melee; pooled, local-only, reduced by the Still camera and gore settings.
- PvP (`src/mp/town/pvp.js`, `town.js`): the attacker sees blood and a flinch on players struck by melee; getting hurt adds a camera punch.
- Client hit prediction: a client sees its zombie hit at once (blood, flinch, predicted death) while the host stays the authority.
- Audio (`src/audio.js`): weighty melee impacts by weapon type, weapon-weight whoosh, gun hit-confirm tick (higher on headshots), all from existing samples.
- Rebased onto v1.9.202; conflicts in `town.js` (api getter list) and `zombies.js` (`hurt()`) resolved by keeping main's night-boss additions plus the combat-feel changes.
- Proof (before release): `/workspace/atq-combat-proof/1024x471-melee-bat-contact-side.png`, `/workspace/atq-combat-proof/915x412-melee-bat-contact-side.png`, `/workspace/atq-combat-check/post/852x393-pvp-melee-attacker.png`; logs `/workspace/atq-combat-check/run2.log` (ctl ALL OK), `run3.log` (915x412, 1024x471 melee contact), `run4.log` (852x393 melee, gun, 2-player PvP melee and headshot).
- Scope: the changes are in the Quiet Falls town code (solo and online free roam); the Story Mode combat code in `src/game` was not changed.
Not tested: real phones, the live online lobby over a real network, Story Mode.

# v1.9.202 — Weekly Challenges names + Weekly Champion bonus + unlockable player titles (AQG-118, versionCode 230)

`#touch` unchanged (test:ctl ALL OK, 23 OK / 0 FAIL), `#btnLobby` and "Play as Keem" kept, minimap size unchanged, "Keem Family Farm (Safe Haven)" kept, Kemy untouched.

- Weekly Challenges (`src/ui/weeklyCore.js`, `src/ui/weekly.js`): every challenge has a name (Zombie Purge, Town Scavenger, Night Watch, Headhunter Pro, Dance Floor, Smooth Driver, ...). New lighter goals can be drawn: Town Runner (finish 3 town jobs or loot 5 containers) and Night Survivor (survive 2 nights or play 10 minutes in Quiet Falls).
- Weekly Champion bonus: finish 3 weekly challenges -> claim an extra $500 once per week, which unlocks the Weekly Champion title.
- Titles tab in the Weekly Challenges panel: Quiet Survivor (start), Deadshot (10 headshots), Night Hunter (survive 2 nights), Town Legend (3 town jobs or 15 containers), Farm Protector (10 zombies at Keem Family Farm), Weekly Champion, plus "No title". Titles and lifetime stats carry over each week and ride in the cloud save (`mergeWeekly` merges titles).
- Name tags (`src/mp/clanBanner.js`, `src/mp/town/town.js`): the equipped title is drawn as a small gold line above the player's name for other players in Quiet Falls; the title rides the existing hello look (`wtitle`), so no new message types. Changing the title updates it for others.
- Fix: titles/lifetime stats were not saved because `load()` re-reads storage and a stale object was written back.
- Proof: `/workspace/atq-weekly-proof/` (852x393, 915x412, 1024x471: challenges, all done + champion, champion claimed, Titles tab, title equipped, two-player local town, town pause/panel). Name-tag render check: `/workspace/atq-weekly-notes/tagvis/3-A-cam-pos.png` shows "Weekly Champion" in gold above "Jessie" over the other player. ctl: `/workspace/atq-weekly-notes/ctl2.log`.
- Notes: the first two-player proof used two pages in one browser context, so player B's page reset the shared storage; its town-panel shots show 0 progress for that reason (a test artifact, not a game bug). The later separate-context proof could not pair the two players because BroadcastChannel does not cross browser contexts, so its name-tag shots show "Solo · Players 1".
- Known issue: on the shorter iPhone landscape (852x393), the top row of challenge cards is partly cut off at the top of the panel's scroll area after claiming (still scrollable).
Not tested: real phones, the real online lobby / live network (titles over names were checked only in a local two-player BroadcastChannel town).

# v1.9.195 — HUD overlaps: GPS route pill + Bag title clear of Chat / Say / Dance (versionCode 223)

Keem (pt1033u) approved: "Yes fix it" (GPS route banner covers the Dance button; open Bag title sits partly behind Say / Dance). `#touch` unchanged (test:ctl ALL OK), Chat/Say/Dance bar and minimap untouched, `#btnLobby` and "Play as Keem" kept, Kemy untouched.

- GPS route pill (`src/mp/town/worldmap.js` `#wmchip`): on screens up to 1010 px wide (852x393, 915x412) it moves from top 52px to top 48px and gets slimmer (icon/close 26/24 -> 18px, 1px vertical padding), so it sits in the gap between the Quiet Falls status bar (ends ~46px) and the Chat / Say / Dance row (starts 72px). 1024x471 unchanged.
- Bag title (`src/mp/town/ui.js`, `town.js` sets `panel.dataset.kind`): only the Bag title text gets left padding = max(0, 526px + cutout shift - 50vw), so it starts at ~357px, just right of Dance (~346px). With a 59px left cutout (Chat row moves to 125px) the title starts at ~376px, past Dance (~365px).
- Proof: /workspace/atq-hudfix-proof/ (before/, after/ at 852x393, 915x412, 1024x471; after-safe59/ simulated 59px cutout). Measured rects: no chip/Say/Dance overlap and no Bag-title/Say/Dance overlap at any size.
Not tested: real phones, iOS Safari env(safe-area-inset-*) on a real notched iPhone (simulated via --atq-safe-left only), very long destination names in the pill.

# v1.9.194 — Online character select: Play button now bright and lit up when a character is picked (versionCode 222)

Keem (pt1035u, with a screenshot of Choose your character): "The play button should light up or something when a player goes on this, so they can click it." `#touch` unchanged (test:ctl ALL OK), `#btnLobby` and "Play as Keem" kept, card layout unchanged, Kemy untouched.

- Cause: Play was **not** disabled. The site-wide title-footer rule `.foot{opacity:.5}` in `src/style.css` also matched the picker footer (`#charSel .foot`), so Cancel and Play were drawn at half opacity and looked greyed out. A touch tap on the dim Play still worked.
- Fix (`src/mp/charselect.js`): `#charSel .foot{opacity:1}` undoes that fade for this screen only. When a character is picked, Play is a bright green gradient (#3fdc7a to #1fb85a) with white bold text, a light-green border and a soft glow, plus a gentle glow pulse. The pulse stops under `prefers-reduced-motion: reduce`.
- With nothing picked, Play is `disabled` (dim, no glow, no pulse) and does nothing when tapped. The picker always preselects someone when it opens (last used, else Keem), so in practice Play is lit as soon as the screen opens.
- Touch: the short-landscape rule shrank the footer buttons to 36 px tall. Play is now at least 44x120 px at 852x393, 915x412 and 1024x471.
- Proof: /workspace/atq-playbtn-proof/ (before-*, after-*, cmp-* and closeups at 852x393, 915x412, 1024x471; after-disabled-closeup-*, after-play-as-keem-*).
Not tested: real phones (tap feel, glow/pulse on device), WebKit/iOS Safari reduced-motion.

# v1.9.193 — Daily Login Rewards + PvP kill feed + bounties (versionCode 221)

AQG-107 (Keem approved the t1031u recommendations: daily login rewards, PvP kill feed, bounties). `#touch` unchanged, `#btnLobby` and "Play as Keem" kept, Kemy untouched, minimap size unchanged, no Fal/Meshy credits.

- Daily Rewards (`src/ui/loginCore.js` pure rules + `src/ui/loginDaily.js` popup): 7-day calendar, one claim per LOCAL calendar day, claim the next local day to keep the row, miss a whole day and it restarts at Day 1. Pops up once per app start on the title screen (skipped for automated browsers / `?nodaily`); also Multiplayer > Daily Rewards, the story pause menu and the Quiet Falls pause menu. Table: D1 $100 + 30 9mm; D2 $150 + 1 first-aid kit; D3 $200 + 30 9mm + 12 shells; D4 $250 + 30 rifle + 1 kit; D5 $300 + 60 9mm + 12 shells; D6 $400 + 40 rifle + 2 kits; D7 $500 + 60 9mm + 12 shells + 40 rifle + 2 kits + skin "Seven-Day Spark" + badge "Calendar Keeper" (rewardsCatalog, unlocked via the new `loginWeeks` stat); later weeks D7 = $1,000 cash instead of the cosmetic. Cash goes to the shared wallet (bag in Quiet Falls, save elsewhere).
- Storage: `atq.login.v1` { last, streak, lastAt, hw, wk, total }, carried by the existing cloud save (`cloud.js` extraBag/applyCloudData + `savemerge.js mergeLogin`: later claim wins, hw/wk/total only go up, a cloud restore never undoes a claim). State is written BEFORE paying (double tap / two tabs cannot pay twice).
- Clock cheating (offline, so limited): a claim needs a new local date after the last claim; `hw` remembers the latest time ever seen and a clock set back past it (5 min slack, up to 45 days) locks claiming until real time catches up; pushing the clock forward only pulls claims earlier (the lock then waits for real time). A reinstall without a cloud save resets it (nothing server-side exists to check against; a server time RPC would close that).
- Kill feed (`pvp.js`): every `pvpbox` takedown event (the existing PvP message) now also drives a top-right feed line "A took out B" for everyone in the room; max 3 lines, 6.5 s each.
- Bounties (`pvp.js`): streak = takedowns in a row with no death of yours (ANY death resets); same victim again within 2 min does not grow it. 3+ streak = bounty: state stream field `bk` (only present from 3 up, no new messages) -> "BOUNTY $N" label over the player, pulsing minimap dot clamped to the minimap rim when far, feed line, toast to the holder. Whoever takes the holder down gets $200 at streak 3, +$75 per extra kill, capped at $600 (shared wallet); the victim's `ks` in the existing `pvpbox` event must match what its state stream showed us (anti-forge); same victim pays at most once per 10 min.
- Network: no new message types; `pvpbox` +1 small field, state +`bk` only while a bounty is active. Send budget (24/s) and v1.9.187 reconnect code untouched; e2e measured under 3 msgs/s per client.
- Tests: `tools/daily/unit.mjs` (29 rule checks: reward table, missed day, clock set back/forward, cloud merge, bounty value), `tools/daily/login_proof.mjs` (title popup auto-open, every day's payout, week-2 bonus, missed day, clock lock), `tools/daily/bounty_e2e.mjs` (two private `test-bounty-*` Chromes, supabase blocked: kill feed on both, streak 1 -> 3, marker + minimap + rim, $200 bounty paid, streak reset, third-party feed line, daily claim inside Quiet Falls). Proof: /workspace/atq-daily-proof/.
Not tested: real phones, real network latency, more than 2 real players (third-party feed line is a synthetic event), bounty vs a player in a car (cars can't be shot yet), iOS/Android back button on the popup, Google-account cloud round trip (merge function unit-tested only).

# v1.9.192 — Android heat: phone frame caps + Auto graphics that lowers detail by itself (versionCode 220)

AQG-103 (Keem: "on android the phone gets really hot while playing the game", "But I was in multiplayer when it was happening"). `#touch` unchanged (test:ctl ALL OK), `#btnLobby` and "Play as Keem" kept, Kemy untouched, no net code touched, no Fal/Meshy credits.

- New `src/game/perfGov.js`: shared render governor wired into Story (`game.js frame()`) and the online town (`town.js frame()`). Frame cap per preset: Low 30 fps; phones Medium/High/Ultra 60 fps (never chase a 90/120 Hz panel); desktop Medium+ follows vsync. Menus / pause / hidden tab draw at 20 fps. Skipped ticks skip update + render, and the next drawn frame's dt covers the gap (dt already capped at 50 ms, above the 33 ms 30-fps step).
- Auto: after two slow 3 s windows (~6 s) it steps down one level: L1 resolution x0.85, L2 + shadows off + fx x0.8, L3 resolution x0.72 + view distance x0.75 + fx x0.5, L4 resolution x0.65 + view x0.7 + fx x0.4 + 30 fps cap. L4 is sticky for the session (a hot phone stays cooler). Middle levels climb back one step after a long smooth stretch (45 s, longer each time). Fixed presets never auto-drop; picking a preset resets to level 0. The old Story Auto adaptive-resolution loop is disabled while the governor owns Auto.
- Effects scale with the level: rain/snow draw ranges (Story + town weather), gib cap, town grass density; town fog/far plane and static chunk culling scale with the view factor. Town memory-pressure pixel-ratio cap is respected.
- Settings -> Graphics quality labels: "Auto (recommended)", "Low (30 fps, coolest)"; hint text explains each choice.
- Tests: `tools/perfgov_test.mjs` (fake clock) 16/16 PASS; `npm run test:ctl` ALL OK (after rebase onto v1.9.191).
- Town numbers (earlier worker's sweep, practice town, 915x412 @2.625, headless SwiftShader): L0 662 calls / 588,645 px; L1 662 / 424,764; L2 608 / 376,980 (shadows off); L3 576 / 248,162; L4 570 / 248,162. L4 renders 58% fewer pixels and 14% fewer draw calls than L0, and at half the frame rate.
- Story numbers (this run, DPR 1): Auto 852x393: 334,836 -> 141,015 px (-58%); Auto 1024x471: 482,304 -> 203,490 px (-58%). Story draw-call counter read 1 (post-processing pass), so not usable.
- Proof: /workspace/atq-thermal-proof/ (settings-closeup-*, gameplay-story-*, sheet-settings-closeups.png, sheet-gameplay.png) at 852x393, 915x412, 1024x471.
Not tested: real phones (no temperature or battery measurement), real 120 Hz panels, online town with other players, Story draw calls.

# v1.9.191 — New-player tutorial in free roam (versionCode 219)

AQG-106 (Keem t1031u/t1032u: "Add a short tutorial ... A 30-second first-time guide that shows how to move, shoot, loot and find the farm"). `#touch` unchanged (test:ctl ALL OK, 23 OK after rebase onto v1.9.190), `#btnLobby` and "Play as Keem" kept, Kemy untouched.

- Free roam already had a 7-step Jobs-based tutorial (`activities.js` TUT, flag `atq.town.tut`). It is rewritten into a 6-step lesson that reuses the same flag, so players who already finished the old one are not nagged: 1 Move (left joystick), 2 Look ("Drag inside the dashed box to look around", dashed box + "drag here"), 3 Tap FIRE, 4 loot a car or crate with the hand button, 5 Tap Bag / close it (once the bag is open the ring on the Bag button says "Close"), 6 follow the blue line on the minimap to Keem Family Farm (Safe Haven) (drops the farm pin). Next / Skip / ✕ any time; a step that doesn't happen moves on by itself after ~14 s.
- The pointing ring is its own fixed element `#townTutRing` (pointer-events none). No `#touch` control is moved, resized or restyled. The box is top-centre, 380 px wide at most, clear of the 59 px iPhone side cutouts.
- Settings -> "Replay tutorial" (`#btnReplayTut`): in free roam restarts right away; from the title it clears the flag so it plays at the next free-roam start. Jobs panel "Replay the tutorial" also restarts it. Not shown in Story chapters (`townActivities` only runs when `!mission`). Look listeners are removed on exit so re-entering free roam doesn't stack them.
- Proofs: /workspace/atq-tutorial-proof/mine/ at 852x393 (iphone-*), 915x412 (pixel7-*), 1024x471 (wide471-*), plus iphone-s1/s2 (skip + replay). The script's overlap check found 0 overlaps between the tutorial box and controls in all 3 sizes.
- Known: in step 6 the existing GPS route banner sits over the Dance button (pre-existing GPS banner layout, shows for any GPS route). The open Bag panel's title is partly behind the Say / Dance buttons (pre-existing panel layout).
Not tested: real phones (iPhone / Samsung), gamepad / keyboard wording by hand, co-op with other players.

# v1.9.190 — Grenades hurt bandits, PvP hits players in cars, smoother and warmer farmhouse interior (versionCode 218)

AQG-108 (AQG-106 in the branch commits). `#touch` unchanged (test:ctl ALL OK, 23 OK before release), `#btnLobby` and "Play as Keem" kept, Kemy untouched.

- Grenades / launcher blasts: `farmDelivery.js` adds `Z.blastBandits(x, z, R, op)`, called from town.js `boomZeds` for player blasts only. Falloff: 160 at the centre, down to ~20% at the 6 m edge (bandits have 55 hp); hp sync goes through `hurtBandit`. Proof (`final-gren-*.log`, 3 sizes): bandits at 0.3-0.7 m and 3.2-3.4 m died (55 -> 0), the one at 5.6-5.7 m was wounded (55 -> 14-17).
- PvP vs cars: `pvp.js` stance no longer skips players who are driving / riding. The car is tested as an oriented box; the bullet goes to the occupant nearest the hit. Body-panel hits do 60% (CAR_MUL .6), window / head hits full; a head above the roof line counts; walls still stop the bullet. Melee only on a stopped / crawling car (< 2.5 m/s). Hits also chip the car's hp (down to 6). Clanmates, spawn-protected players and the farm Safe Haven stay safe. `tools/pvp/unit_cars.mjs`: 14 checks pass. e2e `tools/pvp/e2e_cars.mjs` at 852x393 and 1024x471: body shot 20 dmg, grenade 30 dmg, clanmate in car 0, farm 0. At 915x412 the first body shot did 0 because red had not yet seen blue as the driver (drv:false, car:false at that moment); the next window/head shot did 20 and the grenade 30, clanmate / farm still 0.
- Farmhouse interior (`farmHouse.js`): soft rounded furniture (RoundedBoxGeometry, 222 soft pieces), smooth shading, baked corner shading, baseboards / crown / door casings, interior windows with curtains, plank floors, warm baked light pools under lamps (one additive mesh per floor, no real-time lights), warm self-lit interior material. Original cartoon furniture, no logos.
- Draw calls: house mesh 14 -> 18 draw calls, 12,584 -> 69,764 tris. Whole-scene draw calls, normal gameplay camera (before -> after): iphone living 94 -> 92, kitchen 92 -> 90, parents 115 -> 114, Nia's 91 -> 90, Keem's 113 -> 112. Free camera iphone: living 124 -> 125, kitchen 185 -> 184, parents 169 -> 171, Nia's 126 -> 128, Keem's 195 -> 197. Pixel7 free camera living 279 -> 123.
- Proofs: /workspace/atq-fixes-proof/ (final-gren-*, *-cars-*, before-fc-* / after-fc2-* interiors, final-gp-before/after-*).
Not tested: real phones (iPhone / Samsung), real network latency, more than 2 players, passengers in the back seats by hand.

# v1.9.189 — PvP in online free roam: loot boxes, random respawn, clanmates can't hurt each other (versionCode 217)

AQG-105 (Keem t1029u: "if players in multiplayer if they can kill each other then a box with all there loot appears ... then they respawn somewhere in the game and when they in the same clan that's the only times they can't shoot at each other"). `#touch` unchanged, `#btnLobby` and "Play as Keem" kept, Kemy untouched, minimap size unchanged, no Fal/Meshy credits.

- Clan check first: the clan system already exists (`src/mp/clans.js` clan_* RPCs, every net `hello` carries `clan {id,name,tag,banner}`); same clan = same `clan.id`.
- New `src/mp/town/pvp.js` (attachPvp). Active only when `!mission && !solo` and not on a free-roam story mission. Shooter side: bullets test remote players (body capsule + head sphere from the avatar root, head x2), melee too; hits are summed per target and sent as one `pvph` event per target at most every 200 ms (events, not stream; the 24/s stream budget and v1.9.187 reconnect code untouched). Victim side re-checks everything (PvP on, sender is a peer, not a clanmate, not dead, not spawn-protected via `hurt`, farm Safe Haven via `hurt`). Grenade `boom` events from a clanmate no longer hurt (any mode).
- Death within 6 s of a PvP hit = PvP death: drops a loot box (`pvpbox`) with every CARRIED item except cash and guns in `save.owned`; no cash loss on a PvP death (cash is the shared wallet). Death screen: "Taken down by NAME / Your loot dropped in a box · respawning somewhere new…". Killer gets "You took down NAME".
- Respawn after a PvP death: random road intersection / road midpoint with no collider, > 22 m from zombies, > 30 m from players, > 35 m from where you fell (fallback: best score), 3 s spawn protection (state flag bit 128 so shooters skip you), toast "Back on your feet · 3 s spawn protection".
- Loot box: original rounded teal chest with gold straps + latch, glowing ring, floating "NAME's loot" label, lid opens while you browse; "Open NAME's loot box" action; reuses the loot panel. Host-authoritative claims: host = lowest player id in the room; takers send `pvpt`, host decrements and broadcasts `pvpg` with what is left, so an item can only be granted once. Late joiners get `pvpsync`. Despawns after 5 min or when empty. Voice wheel no longer pops on a PvP box.
- Tests: `tools/pvp/unit.mjs` (11 checks). `tools/pvp/e2e.mjs`: two separate headless Chromes in a private `test-pvp-*` room (BroadcastChannel relayed by the harness; all supabase.co requests blocked: no lobby, no scores). Per size: kill with the pistol through `fireGun`, box contents, cash 250 + bought pistol kept, simultaneous claim race (exactly one winner), respawn 36-170 m away, Take all, box gone on both, clanmate shots/forged hit/grenade blast = 0 damage. Proof: /workspace/atq-pvp-proof/ (852x393, 915x412, 1024x471).
- Known limits: aim in the proof is scripted (camera ray pointed at the target; firing path is real). Aim assist does not lock onto players. If two players can't hear each other for 15 s+ they both act as host (a split connection can grant one box item twice). Players in cars can't be shot.
Not tested: real phones, real network latency, more than 2 players, PvP inside buildings/stairs.

# v1.9.188 — Farmhouse: controls no longer flip / lag inside the house (versionCode 216)

Farmhouse report t1029u (Keem: "In the farm house when players enter it moves weird and laggy and controls move opposite"). `#touch` unchanged, `#btnLobby` and "Play as Keem" kept, Kemy untouched.

Root cause: the farmhouse dollhouse camera (`farm.js cam()`) sat behind the way the CHARACTER faced (`me.ry`), but the joystick / WASD move relative to the CAMERA yaw (`camYaw`). The moment you walked backwards or sideways the character turned, the camera swung round behind it, the screen spun and the same stick direction now went the other way (measured in the old code: camera swung 1.1-1.5 rad per short walk, S took you sideways). On top of that it lerped 20% per frame from a position the normal follow camera had just overwritten every frame (frame-rate dependent, so it stuttered), and a front wall / door lintel could hide the player when the camera sat outside the wall.
- `farm.js cam()`: view anchored to `camYaw` (what the controls use; town.js passes `camYaw, dt`), height / distance ease with a frame-rate independent factor, look target never lerped, cellar camera pulled in along the same ray (never re-aimed).
- `farmHouse.js camReach()`: walls, door lintels and tall shelves of the current floor shorten the camera distance (steeper, closer) so the sight line clears the wall top and the player is never hidden.
- No physics / colliders changed: walking into walls and corners showed 0 direction reversals and no height drift. Inside the house is 66 draw calls vs 202 outside (no lights, shadows only on exterior walls), so no render cost found.

Tests (headless swiftshader, solo): W / S / D / A inside the house at 852x393, 915x412, 1024x471: camera yaw stays fixed (swing 0.00), W goes up the screen, S down, D right, A left. Proof: /workspace/atq-farmhouse-proof/ (walk-*, sheet-walk-*). test:ctl passes.
Not tested: real phones (iPhone / Samsung), a second player inside the house (camera is local only, same code path in co-op), touch joystick by hand, stairs / upstairs camera by hand (not changed except the same yaw rule), actual frame rate on a phone.

# v1.9.187 — Multiplayer kicks: traffic budget, auto-reconnect + reason banner, rejoin card, remote voice wheel lines (versionCode 215)

AQG-101 (Keem: "playing ... with the other person ... it keeps kicking me out after ... like a min", "I was lagging a lil before I got kicked out", "I want to be able to hear when a person uses one of those voice circle"). `#touch` unchanged, `#btnLobby` and "Play as Keem" kept, Kemy untouched.

Root cause (best evidence): no server-side rate-limit/tenant_events disconnects and synthetic loads up to ~144 ev/s did not disconnect. Per player the game streamed ~30-50 msgs/s (st 12 Hz ~210 B, zed 8 Hz ~690 B, a full 1.4 KB look hello every 2 s) ~9-11 KB/s, more driving/shooting. On a hot/throttled phone with weak upload the websocket backs up, phoenix's heartbeat reply is late and it closes the socket ("heartbeat timeout", code 1000); the other side prunes the player after 15 s, the zombie host flips, and the old transport never surfaced any of it, so it looked like a silent kick (the iPhone logs show three short sessions, each with a new websocket). A WebView kill under heat/memory reloads to the title the same way.

- `net.js`: token-bucket send budget (24/s, burst 36) + 48 KB socket backlog guard; stream kinds (st/zed/car) dropped when over budget, events always sent. Light hello keep-alive every 2.5 s (`lk:1`), full look only when changed / on request (`need:1`, max 1 per 2 s per peer) / every 20 s. Identical state deduped for 500 ms. No pruning while offline; `resumed()` refreshes peers. `rate()` stats.
- `online.js` SupabaseTransport: status + reason tracking (system channel, heartbeat callback), 1 s watchdog that rejoins with backoff (3 s x1.6, max 15 s), reconnecting the socket when needed. Realtime `worker: true` was tried and REMOVED: its heartbeat path caused "heartbeat timeout" closes about once a minute in tests. Localhost-only `atq.rtlog` transport log for tests.
- `town.js`: `#mpNetBanner` (outside #touch) "Reconnecting to your game… (weak or busy connection / too much game traffic / sign-in expired / no internet)", after 45 s "Still can't reach…", then "Reconnected ✓"; instant on the window offline event, rejoin on online. `atq.mp.live` marker {room, mission} refreshed every 10 s.
- `world.js` `offerMpRejoin()`: on the next launch (marker < 4 min, not a test room) `#mpRejoin` card "Your multiplayer game was closed … not kicked by another player" with Rejoin game / Not now.
- Voice wheel (`quickchat.js`): remote clips were never loaded (only your own voice was warmed) and `aud.play` returned null without playing. Now the remote voice set is warmed, play is deferred until the buffer loads (< 4 s), positional at the remote's live position (ref 5, maxD 60). Speaker always hears their own. New `T.showBubble` canvas speech bubble over the remote for 3.5 s. Only the line id is sent.
- Server: migration `cash_debits_read_own` (select on atq_mp.cash_debits for own rows) fixes profile_save 403s (cloud saves for existing profiles were failing).

Tests: two headless clients in a PRIVATE room (qa-mpkick-*, never in the lobby, all write RPCs blocked) with phone-rate traffic (STRESS) over spawn + farm: final run 0 socket closes, both connected together ~4 min 50 s (A ~5 min 17 s), 0 dropped, 0 backlog, GC heap flat ~306-308 MB. Voice: B played qc/jamal_help positionally, chat line + bubble shown. Offline sim: banner in 2 s "(no internet)", Reconnected ✓ on return. test:ctl ALL OK. Harness: /workspace/atq-mpkick-notes (mp.mjs, banner.mjs, proof.mjs). Proof: /workspace/atq-mpkick-proof/.
Not tested: real phones, real cellular/weak Wi-Fi, iOS/Android WebView memory kill, the voice line actually heard through a phone speaker, near semis / during a delivery mission with two players.

# v1.9.185 — Keem Family Farm (Safe Haven) + map-wide tree fix (versionCode 213)

AQG-98 (Keem: "a safe heaven runs by keems family ... protected with fences ... lots of animals ... the family can walk around and shoot zombies ... talk back ... guest safe house ... explore every part of keems family house ... I don't want trees to be inside the farm"). `#touch` unchanged, `#btnLobby` and "Play as Keem" kept, minimap size unchanged, Kemy untouched, no Fal/Meshy credits. Delivery mission NOT in this release (follow-up).

- Farm: `src/mp/town/farm.js` (attachFarm, built lazily within 420 m, hidden beyond 520 m), rect x 505..675, z -600..-440, centre ~(590,-520); gates N/S at x 590. PLACES `keemfarm` "Keem Family Farm (Safe Haven)" + `keemfarm-guest` "Guest House" (world map icon, GPS routable); minimap outline + barn icon.
- Palisade (instanced logs + colliders), swinging gates, 6 guard towers. Zombies: `Z.noSpawn` relocates spawns out of the farm, `Z.keepOut` holds them at the fence (horde nights too), rare climbers (`climb`) are shot by the family. `safeAt` blocks player damage inside; farm counts as "Safer here".
- Buildings: two-story farmhouse (`farmHouse.js`, analytic multi-level movement through `stairs.js` T.mlv; main stair, cellar stair, attic stair; 13 rooms; sit/sleep/search; dollhouse camera inside), barn + silo, guest house, sugar shack (shells kinds 'guest'/'shack'; cladding is hollow so interiors render). Guest beds sleep-skip the night (blocked during a horde), per-player stash (localStorage), porch light, campfire + benches.
- Animals (`farmAnimals.js`): 50 animals / 15 species incl. babies, one InstancedMesh per species, wander/graze/pet (heart + synth sound).
- Family (`farmFamily.js`): Dad (marcus look, lever), Mom (dana look, shotgun), Nia (.62 scale, pistol) + Biscuit (rabbit). Patrol, fight (host only, Z.hurt npc:true so no player kill credit), greet/look-at, night/horde lines, dialogue `#farmDlg` with choices (Mom heals/feeds, Dad/Mom GPS to Guest House), chat keyword replies (hi/help/food/zombies/thanks/bye/animals/rest + fallback, 3 s cooldown) in speech bubbles; voiced only when an existing recorded story line matches (ElevenLabs connector was unavailable to this worker; no new lines generated, no Fal).
- Tree fix (`treeclear.js`): every instanced tree/bush set is tracked; instances within ~1.5 m + canopy of any building/shell footprint, on/next to wild roads, on gas forecourts and the AQG-99 truck lots, or in the farm are zero-scaled and their trunk colliders disabled. `?treefix=0` disables for before/after. Before: 70 trees inside buildings map-wide (Hollis barn 8, Ridge Gas truck lot 3); after: 0.
- Perf (swiftshader, iPhone 852x393 wide aerial): farm adds ~54 draw calls and ~307k visible tris (643k vs 336k). Farm geometry total ~499k tris: family 191k (story models), palisade 78k, corn 64k, animals 54k, orchard 33k, statics 33k, farmhouse 12.6k in 14 calls.

Proof: /workspace/atq-aqg98-proof/ (852x393, 915x412, 1024x471; desk extras). Not tested on real phones or with a second player; voices not heard.

# v1.9.184 — Semi trucks: real hitched trailers, heavy handling, 22 new rigs (versionCode 212)

AQG-99 (Keem: "make the physics on semis better too and even add more semi like those big trucks with trailers"). `#touch` unchanged, `#btnLobby` and "Play as Keem" kept, minimap size unchanged, Kemy untouched, no Fal or Meshy credits spent. Free roam only; the Story-mode Kenney semi is unchanged.

Why the trailer was detached: the old semi was one baked model, a cab plus a rigid trailer box with a gap and no kingpin. It had no articulation, no collision of its own, and only the cab's pose went over the network.

What changed:
- New `src/mp/town/semi.js`: procedural cab variants (conventional, sleeper, cab-over) and trailer kinds (box, reefer, flatbed with crates, log trailer, tanker). Smooth vertex-coloured merged meshes, no logos.
- The trailer is derived every frame from the fifth wheel (hitch point), tandem axle follows the kingpin (axle cannot slide sideways), so it can never detach. Jackknife limit 75 deg; reversing pushes the trailer correctly and bleeds speed at the limit. Trailer follows terrain/bridge height, has its own collision circles (zombies, cars, walls).
- Heavy handling (`SEMI_TUNE`, new `sr/lag/drag/rev/rmin` hooks in `pctl.stepVehicle`, defaults unchanged): slower acceleration, air-brake lag, longer braking, wider turn radius, lower top speed, body roll/pitch and idle sway. Mass-based shoving between cars. Semis plough through zombies (wider sweep, trailer included, bigger launch, barely slowed).
- Hand acts: "Unhitch trailer" near the hitch; "Hitch trailer" (back the cab under it). Landing gear shows when unhitched.
- Audio (synth, no Fal): deeper engine, air-brake hiss, hitch clunk, rumble.
- Chase camera pulls back and up when a trailer is attached; first-person cockpit raised for the cab.
- Multiplayer: net state carries trailer yaw (`ty`) and hitch/unhitch events; remote rigs derive the trailer from the cab and blend toward `ty`.
- 22 parked rigs (`semiSpawns.js`): River/Pine/Ridge Gas truck-stop lots (3 each, new asphalt pad and "TRUCK PARKING" signs), South/Quarry/Woods Gas, logging camp yard, warehouse yard and street, roadside, plus 3 crashed/jackknifed wrecks. 4 free trailers. The old static FALLS FREIGHT trailer is now a real trailer.
- Perf: each rig is about 6.5-7.5k tris and about 25 meshes; wheels only within 60 m, whole rig only within 130 m.

Proof: /workspace/atq-aqg99-proof/ (turn, reverse, parked variety, hitched parked, at 852x393, 915x412, 1024x471). Not tested on real phones or in the real lobby.

# v1.9.183 — All-modes lifetime kills board (versionCode 211)

AQG-100 follow-up (Keem: "Yes you can" to an all-modes kills board after v1.9.181). `#touch` is unchanged, `#btnLobby` and "Play as Keem" are kept. No Fal or Meshy credits spent. Did not invent or insert scores.

What it does:
- New `atq_mp.lifetime_kills` table plus `public.lb_life_submit` / `public.lb_life_top` (SECURITY DEFINER, RLS on, no direct grants). Submit caps: 1–80 kills per post, headshots ≤ kills, pace cap, 8s minimum between posts, 40 posts/hour, 60 new rows/minute. Survival boards stay on `lb_submit` / `lb_top`.
- Backfill copied existing real Survival totals only (3 players with kills; 305 kills / 88 headshots). Zero-kill guest rows were not copied.
- Client (`src/mp/lifetime.js`) batches real local-player kills every 10 kills or ~45s, and flushes on mode exit, death, chapter end, title, hide, and town exit. Story/Survival uses `killZ` credit (`!o.ai || z.playerHit`). Town/free roam/horde/co-op credit `o.player && !o.remote && !o.npc`. NPC shots, host-applied remote hits, and infest cleanup do not count. Player traps and local run-overs do.
- Full-screen leaderboard adds Survival | All Modes. All Modes shows Kills | Headshots (no wave) and a lifetime footer. The mode row hides when Clans is selected.

Proof: /workspace/atq-aqg100-proof2 (Playwright 852x393, 915x412, 1024x471; real `lb_life_top` scores, no worldmock). test:ctl ALL OK. Not verified on a real phone.

# v1.9.182 — Story missions in Survival free roam (versionCode 210)

AQG-97 (Keem: "Where do I find the missions I can do that talks", "Did you mark them on the map", "I thought you put them in free roam also"). `#touch` is unchanged, `#btnLobby` and "Play as Keem" are kept, Kemy is untouched, minimap size is the same. No Fal or Meshy credits spent. Story characters keep their v1.9.70 base look. Game audio is still ElevenLabs only.

What it does:
- The nine voiced STORY co-op missions now have a giver standing in Survival free roam (online lobby and Practice solo): Tess at Ash Farm (The Last Harvest), Boone at River Gas (Lights On), June at Logging Camp (Sawdust and Blood), Cal at Granite Quarry (The Deep Cut), Mina at Ridge Lookout (Signal Fire), Reyes at Salt Market (The Open Door), Wren at Fish Camp (Low Tide), Dube at Beacon Tower (Keep the Light), Sable at Cinder Works (The Heat Left On).
- Distinct blue speech-bubble markers with a name label on the minimap and the full map (legend: "Story mission (✓ = done)"). Tapping a marker on the full map sets the GPS route.
- Hand prompt: "Talk to Tess · The Last Harvest". Opens a short brief card (Start / Not now). Start runs the existing `coop.js` story mission in place inside the current free-roam session (missions and voices are not rewritten). The Create Game / Practice picker still starts a mission the old way (non-in-place).
- Other lobby players get a Join / ✕ invite (45 s). They can also walk to the giver and "Join Tess · …". A far joiner gets a GPS waypoint; the talk dialog only shows within 16 m. Only one story mission per lobby; the other givers show "busy" (grey marker). When it ends or fails, everyone returns to free roam and keeps their cash (`H.noCashLoss` only during the run; pay is synced with `syncBagToSave`). The result card is "Back to free roam" only (auto-closes after 40 s).
- Completed missions get a green check on the map, saved per profile (`atq.story.done.v1`, merged into the cloud profile by union) and stay replayable.
- Host model: the starter owns mission state (`S.hostId`). If the host leaves, the lowest present member id takes over. Membership is `coJ` / `coL` / `S.mem`. A non-member zombie authority still spawns mission waves via `coW`.
- Horde: you cannot start a story mission during WARN / WAVES / CLEAR ("Tess · not during a horde night"). While a mission runs, the horde host skips that dusk's arming and does not use up the night counter; the horde comes at the next dusk, or immediately if the mission ends while still inside the dusk window.
- Givers are cheap: a shared-material bubble within 160 m, the Char is built only within 80 m and dropped beyond 120 m (custom drop, no shared-texture dispose). Idle_Loop, faces the player within 9 m.

Proof: /workspace/atq-aqg97-proof (Playwright iPhone 852×393, Pixel 7 915×412, 1024×471; two local tabs over BroadcastChannel only, never the real lobby). test:ctl ALL OK (0 page errors, 0 404s).

Not verified: real phones, real lobby, FPS, ElevenLabs voices during a free-roam start (voices were off in the harness), joining the real lobby.

# v1.9.180 — Horde nights (versionCode 208)

AQG-96 (Keem: "Hordes on some nights with lots more"). `#touch` is unchanged, `#btnLobby` and "Play as Keem" are kept, Kemy is untouched, minimap size is the same. No Fal or Meshy credits spent; the siren is procedural WebAudio (no files).

What it does (`src/mp/town/horde.js`, new):
- Schedule: night 3 is the first horde night, then every 3rd to 5th night (2 to 4 night gap, host-decided); the size rotates Horde, Big Horde, Massive Horde. Solo works too.
- Dusk (6:40 PM-ish): red "HORDE NIGHT TONIGHT" banner, countdown "starts in m:ss" in the time banner, distant siren; horn at start. Waves 5 to 7, 60 to 100 zombies total (scaled by players), 3 to 5x a normal night, with runners, tanks, spitters later. They spawn out of sight and hunt every player and occupied safehouse.
- Safehouse/campfire do NOT cut spawns (`Z.safeNear` off). Zombies break boards (windows 2.2 hp/s each, doors 1.8, tanks x3). The bed is locked (`DN.hordeLock`) until the last wave is down.
- Dawn: "SURVIVED HORDE NIGHT" banner, $400/$550/$700 + $2 per kill (max $300) into shared cash, +1 night to the weekly "Survive" tracker (`atq:horde`). Time banner shows the horde icon/text all night.
- Normal-night waves (activities.js) are suppressed on horde nights; the Butcher boss stays.

Phone performance:
- Active-zombie cap per quality tier (low 20 / med 28 / high 34 / ultra 40), scaled down by memory pressure; draw budget: only the nearest 14 / 20 / 26 / 34 are drawn; only 6 get the full mesh, only the 3 nearest within 16 m cast shadows. Waves stream in 1 to 2 per 0.7 s; ambient out-of-sight wanderers join the horde (pool reuse); stragglers > 125 m away are recycled; dead bodies keep the normal slow fade/dispose. Far zombies think at 1/3 rate and animate at half rate beyond 45 m.
- Playwright (SwiftShader, so no FPS): street with 28 active / 20 drawn, shadows on: ~575 draw calls, ~0.93M triangles (shadows off ~520 calls / 0.84M; same street without zombies ~300 to 360 calls / 0.29 to 0.34M).

Multiplayer: host owns the horde state (new `hz` row in the 8 Hz zombie snapshot, snapshot cap 40 rows on horde nights); guests get the same banners, waves and reward. Tested with two local tabs over BroadcastChannel only (never the real lobby).

Not verified: real phones, real lobby, FPS, siren by ear, driving during a horde, co-op mission mode (horde disabled there), host takeover mid-horde (state continues, tank/flag details are lost), boards breaking fully (only partial damage seen at software frame rates).

# v1.9.179 — Car wheels roll around the axle, even while turning (versionCode 207)

AQG-95 (Keem: "The wheel spin on car so weird", 13s iPhone clip of the maroon/green SUV from behind in Quiet Falls). `#touch` is unchanged, `#btnLobby` and "Play as Keem" are kept, Kemy is untouched, minimap size is the same.

Root cause: in `src/mp/town/cars.js` each road wheel set `rotation.x` (spin) and `rotation.y` (steer) on the same object with Three.js's default Euler order **XYZ**. After a quarter-turn of roll, a small steer was applied around a tilted axis, so the axle nodded and the tire face flared toward the camera. It showed up clearly on the Kenney SUV from behind once the v1.9.172 merged silver rims made the face easy to see. Rear wheels with zero steer were fine; the spare (`wheel-back`, renamed `spare`) was already skipped.

Fix:
- `prepWheel()` in `src/mp/town/carKit.js` (used by the procedural kit, Kenney `makeSpokeWheel` / `replaceWheels`, and sports cars) sets Euler order **YXZ** so steer happens first and spin stays around the steered axle. `cars.js` also sets YXZ when collecting and updating wheels, skips `wheel-back` / spare, and does not steer rear wheels.
- Roll speed uses each car's world-space tire radius (Kenney visuals are uniformly scaled) instead of a hardcoded 0.38 m: `angle += v * dt / r`. Reverse rolls backward; a stopped car keeps the last angle.
- Merged rim geometry now recomputes normals and bounding boxes. Draw-call merging from v1.9.172 is unchanged.

`npm run test:ctl` ALL OK (0 page errors, 0 404s). Node unit test `tools/test_wheel_spin.mjs`: axle Y stays 0 under spin+steer on kit, Kenney, SUV, and sports wheels (the old XYZ pose still tilts ~0.3 at 90°/0.3 rad). Local Playwright proofs (iPhone 852×393, Pixel 7 915×412, 1024×471) in /workspace/atq-aqg95-proof: *-behind-s0/s90, *-side-s0/s90, *-close-s45/s90, *-steer-s90 / steer-behind-s90 / steer-side-s90, *-drive-0..3; wide also has the full 0/45/90/135 side sequence and crop-wide-side-spin.png (spokes turn, wheels stay vertical). Live: version.json 1.9.179, ATQ_VER 1.9.179.

Known: not tested on a real phone or in the real lobby. Remote-player cars use the same `Car.update` path (their `v` and `steer` come from the net snapshot) but that was not driven with a second client.

# v1.9.178 — Safehouse minimap icon stays upright and only shows when it should (versionCode 206)

Follow-up to the AQG-89 safehouse (v1.9.171). Keem saw the little green house stay on the minimap at all times and often upside down.

Root cause, in `src/mp/town/safehouse.js` `mini()`:
- The minimap is heading-up (`g.rotate(MINI.h + Math.PI)` in `town.js`), but the house icon was drawn in that rotated frame, so its peak turned with your heading and looked upside down whenever you were not facing north.
- Range was measured from `(canvas.width/2, canvas.width/2)` even though, after the translate, the clipped centre is `(0, 0)`. That made a claimed house look "off the map" even when it was next to you, so the icon was always edge-pinned and never left the circle.

Behavior now:
- The icon is counter-rotated with `getTransform()` so it stays peak-up on the screen at every heading.
- It only appears for your own claimed house (a house you share with a friend still counts as yours). Unclaimed houses have no green icon on the minimap or the full map.
- On the minimap it draws at its real position when it is inside the 140 m window. When it is farther away it is hidden, except while GPS is routing to it, in which case a smaller upright marker sits on the edge. The minimap size is unchanged. Other players' houses in the lobby still show as blue houses on the full map only.

`npm run test:ctl` ALL OK (0 page errors, 0 404s). Local Playwright proofs (iPhone 852×393, Pixel 7 915×412, 1024×471) in /workspace/atq-aqg89-proof2: icon-*-unclaimed, icon-*-unclaimed-map, icon-*-near-south/north/east/west (+ -mini crops), icon-*-far, icon-*-fargps, icon-*-map. Live: version.json 1.9.178, ATQ_VER 1.9.178, the town chunk contains the new mini() logic, `#btnLobby` and "Play as Keem" present.

Known: not tested on a real phone or in the real lobby. The full-map house is a bit small at the default zoom and its label can sit on the player arrow.

# v1.9.177 — Pin the Quiet Falls chat box so messages cannot push it off-screen (versionCode 205)

AQG-94 (Keem: the Chat (Enter) bar dropped as he typed more lines, until it sat over RUN / CRCH and could not be tapped). `#touch` is unchanged, `#btnLobby` and "Play as Keem" are kept, Kemy is untouched.

- Cause: `#mpt .chatui` was a column with the log above the form. Each new line (especially with staff Remove buttons) pushed the input down from `top:72px` into the left controls, and on iPhone under the keyboard.
- `src/mp/town/ui.js`: the form is pinned at the original empty-state spot (`top:72px`, `left: max(106px, safe-area + 66px)`). Messages sit in a fixed 72px scrollable log under it; an empty log collapses so it does not steal taps. Older lines fade after 8s. The log never covers the Quiet Falls banner, RUN, CRCH, the joystick, the minimap, or the top buttons.
- `src/mp/town/town.js`: each line stores a timestamp for the fade; a timer adds the fade class without moving the form. Enter focuses the box on desktop (skipped while already typing or when paused), then Enter still sends.

`npm run test:ctl` ALL OK. Proofs in /workspace/atq-aqg94-proof: iPhone 852×393, Pixel 7 915×412, and 1024×471 at 0 / 4 / ~10 messages (form top stayed 72px); iPhone with a 59px camera-cutout inset (form left 125px, still clear of RUN/CRCH); desktop Enter focuses and sends. Local/solo town only — did not join the real lobby. Not tested on a real phone.

# v1.9.176 — Enter every closed building; climbable lighthouses (versionCode 204)

AQG-93 (Keem: "You should make it so anyone can go in any of the other buildings including the lighthouse"). `#touch` unchanged, `#btnLobby` and "Play as Keem" kept, Kemy untouched.

- `src/mp/town/shells.js`: 257 closed buildings become "shells" (185 closed houses, Main Street shops, hospital, town hall, fire station, freight warehouse, 2 barns, 7 outpost kiosks, roadside stores/shacks, quarry shed, Cinder Works hall + office, North Point hut). The old solid block collider is switched off, perimeter wall colliders with a doorway gap and a hinged door (`<id>:front`, existing Doors hand + net sync) are added, plus furniture colliders, seats, beds and loot containers. Furnished interiors are built lazily within ~26 m, disposed past ~70 m, and only drawn when you are inside or at the door (nearest 3). Doorway holes in the outside walls come from new `uHole*` uniforms in `indoor.js`. House shells are claimable safehouses. Zombies line up on the doorway (`shellSteer` in zombies.js). Grass skips shell floors.
- `src/mp/town/stairs.js` + `lighthouse.js`: all 4 towers (wider: r0 >= 3.0, r1 >= 2.3) get an archway, a hollow shaft, a spiral stair with an open core and handrail, and a gallery deck with a hatch around the lantern. Movement is analytic (`levelAt` / `towerMove`, headroom check, radial clamps, smooth drops). A ring of wall colliders has a door gap. The player camera sits in the open core while climbing. Zombies climb with `towerSteer` and can only hit you on the same level. Net state carries `gy` so remotes show at the right height.
- Perf (1024x471 med, median of 12 frames, base v1.9.175 -> new): house street 312 -> 350 calls, 392k -> 394k tris; wide street 365 -> 316 calls, 555k -> 443k tris; Main St 139 -> 154 calls, 157k -> 158k tris; inside a closed house 274 calls, 278k tris.

`npm run test:ctl` ALL OK. Proofs in /workspace/atq-aqg93-proof (iphone-, pixel7-, wide471-): 01 house door open, 02 house inside, 03 house at night, 04 diner inside, 05 gas kiosk inside, 06 lighthouse archway, 07/07b stairs, 08/08b gallery top. In-browser tests: a zombie followed the player from outside up East Head Light to the gallery, and into closed house L2 through the door. All 7 L2 containers can be searched, sitting works, "Claim as my safehouse" is offered. Live: version.json 1.9.176, ATQ_VER 1.9.176.

Known: not tested on a real phone or in the real lobby. Lighthouses have open archways (no door leaf). Climbing was driven by setPos/zombie AI, not a thumb on the joystick. Town hall steps are walkable but you sink ~0.4 m into them. A door event for a streamed-in building that hasn't loaded yet on a guest's side isn't replayed. Zombies outside on the hills around the towers are still at y 0 (pre-existing).

# v1.9.175 — Two more lighthouses (East Head + Cinder Light) with night beams (versionCode 203)

AQG-92 (Keem: "You can add some more light house maybe 2 more" and "And even one on a island"). `#touch` is unchanged, `#btnLobby` and "Play as Keem" are kept, Kemy is untouched.

- Shared cartoon builder in `src/mp/town/lighthouse.js` (same red/white bands, lantern, gallery as Heron Light; no logos). New **East Head Light** at (750, -720) on the mainland south-east coastal point in East Flats, and **Cinder Light** at (270, -1150) on the rocky south-east point of Cinder Key. Dirt spurs from the existing roads, rocky mounds with real hill meshes, approach signs, tree/grass keep-off, and solid colliders.
- Both are in `PLACES` (GPS destinations) and `wildMarks` (`kind: "light"`) so they show on the minimap and the full map. The older Heron Light and Gull Rock Beacon Tower now get the same night beam.
- Night: a cheap rotating cone mesh + glow (no extra shadow-casting lights), faded with `lampK`, plus one non-shadow PointLight on the nearest tower when the player is close. Ticked from `townNight.js`.

`npm run test:ctl` ALL OK (0 page errors, 0 404s). Local Playwright proofs (iPhone 852×393, Pixel 7 915×412, 1024×471) in /workspace/atq-aqg92-proof: *-01-easthead-day, *-03-easthead-night-sea, *-04-cinder-day, *-05-cinder-night, *-06-cinder-night-sea, *-07-map. Live: version.json 1.9.175, ATQ_VER 1.9.175, town chunk has "East Head Light", "Cinder Light", "EAST HEAD LIGHT", "CINDER LIGHT", `#btnLobby` and "Play as Keem" present.

Known: not tested on a real phone or in the real lobby. GPS routing to the new lights was not driven end-to-end (places are listed and tappable). Beams were not photographed on the older Heron Light or Beacon Tower, only the two new ones. The dirt spur up each mound looks wide when you walk straight up it. Collision was checked with `col.hit`, not by walking a zombie or the player into the shaft in the proofs. Island stream-in was only tested by teleport, not by driving the Cinder Bridge.

# v1.9.174 — Sit on outdoor seats: campfire logs, benches, picnic tables, porches (versionCode 202)

AQG-91 (Keem: "make it so people can sit on seats", with a screenshot of the Riverside campfire logs). Extends the existing AQG-75 chair/bed rest system; `#touch` is unchanged.

- Campfire logs (`wildlife.js` `placeFire`) now register 2-slot log seats facing the fire. The town fire at Willow Park is placed at init so the seats exist immediately. Park benches already in Willow Park now call `addSeat`. New picnic tables at (-10.5, 51.2) and (10.5, 61.5). Porch chairs on enterable houses and cabins, a general-store porch bench, hospital and Main Street benches, and Falls Field bleachers (5 rows × 8 segments × 2 slots) are also sittable.
- Shared builders in `src/mp/town/outdoorSeats.js`. `nearestSeat` now picks the closest free *slot* (needed for long bleachers). Friends can sit side by side; an occupied slot can't be taken. Stand up by moving, jumping, or the yellow hand again. While seated at a campfire, ⟳ is the cook alt ("Campfire: bring raw venison to cook") so you don't have to stand up; fire safety still applies.
- Outdoor rest camera uses hip height and a closer 3/4 side view. `window.__atqFreeCam` is a proof-only hook.

`npm run test:ctl` ALL OK (0 page errors, 0 404s). Local Playwright proofs (iPhone 852×393, Pixel 7 915×412, 1024×471) in /workspace/atq-aqg91-proof: *-02-log-sit-restcam, *-03-log-sit-side, *-06-bench-sit, *-07-picnic-sit-restcam / *-08-picnic-sit. Live: version.json 1.9.174, ATQ_VER 1.9.174, town chunk has picnic:park-sw, kind:"log", Stand up + cook prompt, `#btnLobby` and "Play as Keem" present.

Known: not tested on a real phone or in the real lobby (sit sync uses the existing rest net events; occupy was only checked locally). The 2.6 s hold-to-cook from a seat was not run with raw venison, only the prompt. Jump-to-stand has no screenshot. Default rest-cam on the Willow Park bench at (-6, 49.5) looks through a reed clump; the sit pose itself is fine. Porch / hospital / Main Street / bleacher seats are registered (205 seats total: 3 logs, 62 benches, 100 chairs, 20 couches, 20 beds) but not individually photographed. Closed instanced houses do not get a porch chair.

# v1.9.173 — Realistic grass: procedural ground + instanced blade clumps (versionCode 201)

AQG-90 (Keem: "make the grass better texture and more realistic"). No image files, no paid credits: everything is generated.
- `src/game/grassTex.js`: tileable 512 px detail tile (256 on low; ~100 ms to build on desktop) + 256 px data "macro" tile (light/dark, dry-yellow, bare dirt, lushness) sampled in WORLD space at two scales (97 m and 29 m) so the repeat is hidden; two detail scales blended; mipmaps + anisotropy from the quality level. `patchGrassMaterial` replaces only the albedo (keeps `#include <map_fragment>`, so the weather snow / wet patch, fog, shadows and day/night still work). Used by the mainland ground (`map.js`), the park lawn, the football field, island land planes and story ch21 / ch24 grass floors.
- `src/mp/town/grassField.js`: one InstancedMesh of 7-blade clumps (21 tris) around the camera in a toroidal 4 m cell grid (only newly entered cells are generated, <=20 per frame, one buffer upload). Vertex shader: wind sway, player push-aside, distance fade + far LOD (4 of 7 blades), colour from the same macro function as the ground (dark roots -> light tips), snow buries / rain darkens. Lit as the ground (up normal) with fog and shadows. `TQ.blades` / `TQ.bladeR`: low 900 / 9 m, med 3400 / 15 m, high 6200 / 21 m, ultra 8800 / 27 m, phones capped at 4200 / 17 m.
- Where blades may grow: mainland / island land only; not the river corridor, bridges, any road rect (`roads.js`), collider rects, hills, or Builder footprints (`Builder.rects` in kit.js: floors, sidewalks, steps, walls) and low meshes found by scanning `W.root` and each streamed wild zone (`W.grassScan` / `grassUnscan` in wilds.js). The football field is treated as a mown floor (no blades).
- `town.js` excludes the blade mesh from the prop gating list (`gateList`) and exposes `__mpTown.GF` for tests.
Numbers (Chrome SwiftShader, same spots before/after, /workspace/atq-grass-proof/perf-*.json): wide471 (Medium) draw calls +1 (307->308, 270->270, 141->142, 275->276), triangles +68k to +71k (meadow 103k->174k, park 305k->373k); the iPhone profile is noisy (auto quality flips) but +58k to +91k when blades are in view. Software-rendering frame times are not phone speed.
Proofs: /workspace/atq-grass-proof cmp-{iphone,pixel7,wide471}-{park,meadow}_{day,night}.png (before | after), q3-* island / bridge / park edge, st-ch21 / st-ch24 vs stb-*, wx-snow. Point tests: roads 0/3400, house interiors 0/1800 grew blades.
Known / not tested: not on a real phone (shader cost, memory); blades on hills skipped (hill meshes unchanged); inside-house camera shots are poor headless so interiors were checked by point tests; the `texSubImage2D` warning after teleports pre-dates this.

# v1.9.171 — Safehouses: claim, board up, private chest, sleep through the night (versionCode 199)

Second half of AQG-89. The old v1.9.66 "safe house" prompt is replaced by a full safehouse (`src/mp/town/safehouse.js`, `safehouseCore.js`):
- **Claim** any house with the yellow hand at its door ("Claim as my safehouse"; one per player, "Move my safehouse here" moves it). Saved in localStorage `atq.town.safehouse.v1` (legacy `atq.town.safe` kept in step) and in the cloud profile save as `town.safehouse`, merged newest-`at`-wins in `savemerge.js` / `cloud.js` like Weekly Challenges.
- **Boards** on every exterior window (window list now recorded by `building.js` as `bd.wins`) and exterior doorway: window 2 wood or $25, doorway 3 wood or $40 (shared wallet), repairs 1 wood or $10/$15. Doorway boards are colliders; doors can be barred/unbarred from inside. Zombies besiege an occupied boarded house (`Z.siege`), hammer the nearest boards (2.2 hp/s per zombie at windows, 1.8 at doors, tanks ×3) and can no longer hit you through the wall; an unboarded window lets a chasing zombie climb in after 2.4 s (host-decided). If a doorway is open they simply walk in.
- **Storage chest** (owner only): Bag / Chest columns with Store / Take / All; weapons move too (and `seedLoadout` won't re-add a stored weapon). Cash and fists stay out.
- **Bed**: resting in your safehouse bed at night for ~2.5 s (wall-clock, so slow phones work) fades to black, skips to 6:10 AM and heals you. In a lobby only the host's sleep moves the shared clock; others get a hint and still heal by resting.
- **Map**: house icon on the minimap (pinned to the edge when off-screen) and the full map, a "🏠 Safehouse" GPS button and tap-to-route; a green SAFE sign with owner names by the front door.
- **Lobbies**: each player's safehouse travels in their hello (`net.me.safe`). Someone else's house shows "Taken · Name's safehouse" and can't be claimed; if two players own the same house they share it (union of boards, repairs mirrored with `shs` events, both protected), but each keeps their own chest. Boards are visible to everyone.
- An infested house that is also a safehouse now gathers its pack outside (they go for the boards) instead of spawning it in your living room.

`npm run test:ctl` ALL OK. Local Playwright proofs (iPhone 852×393, Pixel 7 915×412, 1024×471) in /workspace/atq-aqg89-proof: sh-*-claim-prompt, sh-*-boarded-day/night, sh-*-chest-ui, sh-*-map-gps, sh-*-taken, sh2-pixel7-siege, sh3-iphone-morning. Live: version.json 1.9.171, ATQ_VER 1.9.171, the town chunk contains the safehouse UI, `#btnLobby` and "Play as Keem" present.

Known: multiplayer sharing/Taken tested only with local preview peers and the BroadcastChannel transport; inside-house camera views render poorly in the headless renderer so there is no in-world chest shot.

# v1.9.170 — Day and night: 22-minute day synced to the lobby host, banner clock + night warning, safer campfires (versionCode 198)

The open-world town already had a day/night cycle (v1.9.52); this release makes it a real survival loop (AQG-89):
- **22-minute day** (`TOWN_CYCLE` in `src/mp/town/townNight.js`), measured in real seconds so a slow phone frame rate no longer slows the sun. Every visit still starts just after sunrise.
- **Host-authoritative time.** The zombie host (same election as `zedSync.js`) adds its phase to every zombie snapshot (`msg.dn`); everyone else eases onto it (snaps only if more than one game hour apart). A new host keeps its own already-synced clock. Two-tab BroadcastChannel test: the joiner moved from 9:36 PM to the host's 8:30 AM within one snapshot and stayed within 0.0003 of a day.
- **Banner clock** in `#obj` (never `#touch`): "☀️ 4:50 PM · Night in 1 min" (orange) before dark, "🌙 10:10 PM" at night, plus "Safer here" when you are protected.
- **Night zombies**: up to 1.5x as many (`setNight(1 + .5·nightK)`), and their speed bonus now applies live (also to zombies that spawned by day), up to +22%; bosses unchanged.
- **Safe spots at night**: within 9 m of a lit campfire, or inside your safehouse, 80% of ring/edge spawns within 85 m of you are rejected (`Z.safeNear`), and Horde Night waves drop from 5 to 2 zombies.
- Street lamps, house windows and car headlights still come on at dusk; story chapters keep their own lighting.

`npm run test:ctl` ALL OK (0 page errors, 0 404s). Local Playwright proofs (iPhone 852×393, Pixel 7 915×412, 1024×471) in /workspace/atq-aqg89-proof: p1-*-dusk-warning, p1-*-night-street, p1-*-campfire-safe, p1-*-night-drive; mp-A/mp-B for the two-tab clock sync. Live: version.json 1.9.170, ATQ_VER 1.9.170, the town chunk contains the new clock, `#btnLobby` and "Play as Keem" present.

Known: a THREE `texSubImage2D` "Overload resolution failed" warning appears once after teleporting around town; it is already in v1.9.168 and not from this change.

# v1.9.169 — Bag colours match their swatches; Match outfit stays on screen (versionCode 197)

Bag colour swatches were being washed out (ACES tone mapping + leather metalness + a lift that could dull the hue), so a selected maroon bag read as muddy grey-brown. Bags now use the exact swatch colour, skip tone mapping, keep metalness very low, and add a little same-hue emissive so the colour still reads in shadow. This applies in Customize, in-game, and for other players, on all four materials and styles. Match outfit moved to the footer next to Cancel/Save so it is fully visible on iPhone 852×393 without scrolling.

`npm run test:ctl` ALL OK (0 page errors, 0 404s). Local Playwright proofs (iPhone 852×393, Pixel 7 915×412, 1024×471) in /workspace/atq-aqg86-proof: Customize maroon/navy/rust-orange, Save+reload, Match outfit in the footer, and in-game back views of maroon, navy and rust/orange. Best shots: iphone_02_gear_maroon.png, iphone_10_ingame_maroon.png. Not tested on a real phone.

# v1.9.168 — Bug sweep: rigs error, zombies through houses, chainsaw hand, Dance pill, Rotate pill (versionCode 196)

- **"Cannot read properties of null (reading 'rigs')" is gone.** The story game kept loading its later-chapter rigs in the background; entering multiplayer freed the story game (`lib = null`) and the finished load then read `this.lib.rigs`. It now keeps its own reference, and rigs that finish after the free are dropped instead of kept in memory.
- **Zombies no longer walk through houses.** Zombies more than ~73 m away skipped wall collision to save time, but they are still visible inside the 105 m fog, so they could be seen walking straight through buildings (including cleared houses). Wall collision now always runs; only the neighbour push and car checks stay near-only.
- **Chainsaw left hand.** The off-hand target sat on the bar, so the left arm was dragged down and in and looked tucked. It now sits about 12 cm ahead of the right hand on the saw body (measured: left hand within 3 cm of the target, idle and walking).
- **Dance wheel page label** now hangs under the wheel in a pill, like the Say wheel, and the wheel's placement leaves room for it (`hits: []` on locked `#touch`).
- **Rotate pill over the in-game HUD (Android browser).** The pill was only re-checked through `showScreen()`, so hiding the title with `classList` (the path into the multiplayer town) left it on top of the eye/pause buttons while driving. It now re-checks on any screen change and is never shown in the town (`body.mptown`). The APK and iPhone never show it.
- Release script (box-local `atq-release-notes/release.sh`) now also bumps `window.ATQ_VER`, `sw.js?v=`, `public/version.json`, and the `sw.js` cache name every release (v1.9.163 had shipped with ATQ_VER/version.json still on 1.9.162; fixed from v1.9.164 on).

Re-checked without changes: swing (chainsaw, katana, fists), shoot (rifle, pistol, aimed) and run (rifle, katana, chainsaw) play the right clips; no NaN positions, no zombies inside walls, driving stays finite. Story steps 0, 3 and 12 boot with 0 page errors. `#touch` unchanged; `npm run test:ctl` ALL OK (0 page errors, 0 404s). Playwright proofs on iPhone 852×393, Pixel 7 915×412, 1024×471 (local solo town, Supabase blocked, never the real lobby), measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-aqg88-proof/` (`*-final-*.png`, `final-sheet.png`).

Not fixed / left: the katana mid-swing frame reads close to idle from the side; the katana points straight back while running; long guns' left hand does not reach the forend target (hands meet at the waist instead). Islands, boats, and long interior play-throughs were not re-swept on this shared box because of memory pressure.

# v1.9.167 — Customize Gear tab: bag style, colours, materials, match outfit, and save (versionCode 195)

Customize (My Character) now has a Gear tab after Clothes. You can pick bag style (Backpack, Duffel, Tactical, Hiking), bag colour, strap/accent colour, and material (Canvas, Nylon, Leather, Ripstop), plus a "Match outfit" button that tints the bag to your current outfit. Changes save with the shared save (local, and cloud if you're signed in) and show on your character in play and in multiplayer. The existing Armory Gear shop stays and shares the same bag state. The live 3D preview shows the bag from the back. Layout is readable on iPhone 852×393 (style, both colour rows, and Match outfit sit above Save/Cancel).

`npm run test:ctl` ALL OK (0 page errors, 0 404s). Local Playwright proofs (iPhone 852×393, Pixel 7 915×412, 1024×471) in /workspace/atq-aqg86-proof: olive bag, maroon + tan leather, Save + reload kept maroon/tan, and Match outfit (navy bag on a navy track outfit). Best shots: iphone_02_gear_maroon.png, iphone_03_gear_reload.png. Not tested on a real phone.

# v1.9.166 — Maine roadside, deer and moose, zombies eat deer, hunting + campfire cooking, Welcome to Riverside sign, mile markers (versionCode 194)

Roadside Maine along the open-world driving routes (`src/mp/town/roadside.js`, planned per wild zone and cached so re-streaming a zone rebuilds the same props without duplicate colliders): pine and birch stands, low bushes, mailboxes, woodpiles, fieldstone walls, yellow deer and moose crossing diamonds, hand-painted boards (LIVE LOBSTER, WILD BLUEBERRIES, GENERAL STORE, FIREWOOD, MAPLE SYRUP, BAIT & TACKLE), lobster shacks with traps, buoys and rope on the coast/islands, a general store in four zones, and farm stands with a blueberry barren. Four green "Welcome to RIVERSIDE MAINE" signs stand at the town entrances on the east, north, south and west roads (trees kept clear around them), and small green mile-marker posts ("MILE 0.1"...) stand every 0.1 mi from the town centre on paved roads. All original cartoon art from canvas atlases, no logos or brands. Props are merged per 200 m chunk and trees are InstancedMeshes (about 3 to 13 extra draw calls per loaded zone). Nothing is placed on roads, rivers, sea, clearings or gas stations.

Wildlife (`src/mp/town/wildlife.js`): 22 herd sites of white-tailed deer (does and bucks) plus a few moose that graze, walk, go alert and flee from players, cars and zombies. All live animals draw with 5 InstancedMeshes. Zombies that are not busy with a player spot a deer within 18 m, chase it, and when one catches it the deer goes down and the zombie kneels and gnaws (frozen Fixing_Kneeling plus a procedural head dip, existing bloody-mouth level). A player within detection range, or hurting the zombie, breaks it off to attack. Cars knock deer down and lose some speed (a moose stops the car hard and dents it). Carcasses fall with a roll and fade slowly (about 9 s), never pop. Multiplayer: the zombie host simulates wildlife and sends compact rows inside its zed snapshot; clients interpolate and send hunt hits/harvests as events.

Hunting and cooking: any gun, melee or blast can drop a deer. The normal yellow use button shows "Harvest venison" on a carcass (deer 2, moose 4 raw venison, bag weight limit respected), and "Cook venison (n)" at a campfire. 15 campfires sit at hunter camps, trailheads and a safe spot near town spawn. Raw venison heals +2 and tells you to cook it; cooked venison heals +30. `#touch` is unchanged, `#btnLobby`, "Play as Keem", the minimap size and AQG-83's map/GPS/mph/sports cars are untouched.

`npm run test:ctl` ALL OK (0 page errors, 0 404s) with `ATQ_URL` including `?step=0&god&noprologue=1`. Proof: `tools/proof_aqg84.mjs` (local solo room, Supabase blocked, never the real lobby) on iPhone 852×393, Pixel 7 915×412 and 1024×471: welcome sign, mile marker, crossing sign, mailbox, store, farm stand, lobster shack, stone wall, a grazing herd, a zombie catching a deer and kneeling to eat (held across three camera angles), harvest (+2 raw venison) and cook at the spawn campfire ("Cooked 2 venison"). Proofs: `/workspace/atq-aqg84-proof/` (f1–f5). Measured in Playwright Chrome (SwiftShader) only, not on Keem's real iPhone or Samsung. Not checked on a real phone: fps with a full herd, a car actually hitting a deer at speed, and two-player wildlife sync.
# v1.9.165 — Map shows only real roads, car GPS, mph, sports cars, no roads through hills (versionCode 193)

Fake roads: the minimap drew every town street (and its dashes) out to ±1440 m (BOUNDS + 40), across the whole country and the islands, while the real town streets stop at about ±240 m; the full map drew them to TOWN + 40 and only showed wild roads after you had visited a zone. Both maps now draw one shared list of real roads (`src/mp/town/roads.js` allRoads: town + wild + ring3 + island roads + bridges). The minimap arrow now sits exactly on your character/car (it used to stay in the centre while the view looked 28% ahead of the car), heading-up with smoothed turning, ~30 fps (was 8). The full map was mirrored left/right; now it follows you, zoom ＋/−, re-centre, whole map, drag/pinch/wheel, tap a place or drop a pin. Car-GPS like Kemy World (Kemy untouched): road graph + Dijkstra, cyan route on both maps, glowing ribbon + chevrons on the road (orange near turns), red beacon, turn-by-turn pill ("Turn left in 240 ft", ✕ to stop), auto reroute, arrival chime. MAP.tick now runs every frame (it ran once, so the open map/pill/arrival never updated). The far waypoint marker no longer drops onto the gauge when the target is past the camera far plane. Units: mph gauge, miles/feet everywhere (`src/game/units.js`). Three original sports cars (sp1 red, sp2 blue, sp3 yellow, procedural `sportsCar.js`, no logos), unlocked near spawn; SPORT_TUNE top speed 27.5 m/s ≈ 62 mph vs 38 mph for every other car, faster acceleration, stronger brakes, sub-stepped movement. Seeing through the mountain: island hills had height data but no mesh, so their roads floated up to 16 m in the air; lobed hills also buried roads by up to 7 m. Island hills now get meshes, hills crossed by roads use a fine profile that follows heightAt, and road strips over hills are subdivided (probe: 456 floating / 577 buried road samples → 0 / 1).

`npm run test:ctl` ALL OK (0 page errors, 0 404s). Local Playwright proofs (iPhone 852×393, Pixel 7 915×412, 1024×471) in /workspace/atq-aqg83-proof (+ final/): map-gps, drive-gps (61 mph), drive-turn, sports, night-heron. Live: version.json 1.9.165, town bundle contains the new GPS/sports code. Note: release.sh does not bump index.html ATQ_VER, sw.js?v or public/version.json — done by hand in 0ba30da, APK/AAB rebuilt and re-uploaded. Not tested on a real phone. Leftover: sports rims read tinted (env reflection) in game.

# v1.9.164 — Weekly Challenges (versionCode 192)

Six Weekly Challenges, the same set for every player, with a new set every Monday at 12:00 AM New York time (seeded by the ISO week of the New York date, e.g. 2026-W49). Every week has one zombie-kill challenge plus five from different groups: headshots, total miles driven, miles in one trip without a scratch (a crash or any damage resets the trip), co-op/story missions or island missions, surviving a night (you have to see dusk fall and reach sunrise without going down, in Quiet Falls or Survival), setting foot on islands, dances/emotes while online (solo doesn't count), Survival wave 10, and town searches. Rewards are $250–$1,000. You claim each one once with the Claim button, and the cash goes into the one shared wallet (the town bag in Quiet Falls, otherwise the story/Survival save). The claim is written before the cash is paid, so double taps or a second tab can't pay twice. The cloud merge (`mergeWeekly` in `src/ui/weeklyCore.js`, used by `savemerge.js` and `cloud.js`) never undoes a claim and never lowers progress. Progress rides along in the existing own-row profile_save payload, so there's no new table, RPC, score post, or lobby traffic. Distances show in miles, or in feet under 0.1 mi.

You can open the panel from Main menu → Multiplayer → Weekly Challenges (the badge shows how many are ready to claim), from the Story/Survival pause menu (a full-width button above Quit), and from the Quiet Falls pause menu. Android back closes it. In game, a small pill toast sits under the objective bar at 25/50/75% progress (at most one every 15 s) and when a challenge is done. `#touch`, `#btnLobby`, "Play as Keem", and the minimap are unchanged. The tracking reads the town state (Z.stats kills, a Z.hurt headshot wrap, me.drv distance, getCrashN, me.hp, me.emote + online(), ISLAND_LANDS rects, `api.DN` night state). The only other edits are a one-line `atq:mission` event when a co-op mission is won (coop.js), `api.DN` exposure, and one pause button in town.js. Challenges that would depend on deer or sports cars (AQG-83/84) were left out for now.

`npm run test:ctl` ALL OK. Proof: `tools/proof_weekly.mjs` (local solo, Supabase blocked) on iPhone 852×393, Pixel 7 915×412, and 1024×471: the title button, the panel, a claim (+$600 → wallet $1,200 → $1,800, saved; a second claim of the same challenge paid $0), a real town zombie headshot kill moving 74 → 75/100 with the progress toast, the town pause button, and a town claim (bag $1,800 → $2,400, saved). Also tested in the town: one night survived, Heron Isle counted, a solo dance not counted, and a real short drive adding distance. A simulated test confirmed a crash resets the clean trip, and that headshots, missions, and island missions all count. The town proofs ran at DSF 1 because the box was low on memory (Chrome crashed at DSF 2). Not tested on a real phone. A full night in Survival, a real co-op mission win, and a long real drive were not played end to end.

# v1.9.162 — Sit/sleep camera stays 1.5–2.5 m back; sleep shots stay clean (versionCode 190)

The sit camera now stays about 1.5–2.5 m back in a raised 3/4 front-side view so the whole body and the couch or chair stay in frame, with some of the room visible. If the room is tight, the camera may sit in the wall shell and the occluding wall is fully cut away (no hash dither) instead of shoving the lens into the player's face. The centered "Sitting"/"Sleeping" toast is gone; the Stand up pill sits below the body, above the weapon bar, while you are resting. Sleeping players, beds, and floors no longer show the speckled black/white noise from the old wall-fade dither. Infest / zombie gameplay was not changed. `#touch` was not changed. `#btnLobby` and "Play as Keem" were not edited.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s) with `ATQ_URL` including `?step=0&god&noprologue=1`. Playwright proofs on iPhone 14 landscape 852×393, Pixel 7 915×412, and 1024×471, inspected up close, for chair, couch, and sleep in story (Keem's house) and in a local solo MP house (Supabase blocked, never the real lobby). Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-furnish-proof/camfix2/` (story) and `/workspace/atq-furnish-proof/camfix-mp2/` (multiplayer).

# v1.9.161 — Fortnite-style dances on the Dance wheel (versionCode 189)

Ten new looping dances on the existing Dance wheel, with original names and no Fortnite audio, assets, or logos: Block Rock, Backline Swing, Gotcha Hop, Cinder Pump, Spark Step, Hands High, All Out, Sunday Step, Trail Ride, and Dock Reel. They sit on two extra Dances pages (the wheel is now Dances 1/3–3/3 and Emotes 1/2–2/2). Moves loop until you walk, attack, or tap the same dance again, and other players see them through the usual town state field `em`. Weapon hold posing is skipped while an `Emote_*` clip is playing so a held gun does not pin the arms. `#touch` was not changed. `#btnLobby` and "Play as Keem" were not edited. No ElevenLabs or Fal credits were used.

`npm run test:ctl` layout assertions passed (ALL OK, 0 page errors, 0 404s) with deviceScaleFactor 1 (same CSS-pixel lock positions; official dsf 2 was not re-run on this shared box). Playwright proofs on iPhone 14 landscape 852×393, Pixel 7 915×412, and 1024×471 (local solo town, Supabase blocked, never the real lobby): all five wheel pages with `hits: []` on locked `#touch` controls, plus mid-move follow-camera shots of Backline Swing and Gotcha Hop. `#btnLobby` and "Play as Keem" were present. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-fn-dances/proofs/dance/`.

# v1.9.160 — More realistic water (versionCode 188)

Keem's iPhone screenshot of a snowy night in Quiet Falls showed the lake as a flat, bright, unlit cyan plane. All water now uses a shared lightweight shader: scrolling dual normal maps for small waves, a Fresnel blend of sky and environment color, a sun or moon specular glint, a darker deep color and lighter shallows, and a soft shoreline foam. Lighting follows night, fog, and snow, so water is a dark navy at night and never a glowing cyan. Phones keep a cheap sky/environment reflection; desktop High and Ultra may add a small planar reflection. The same shader is used for multiplayer lakes and rivers, the ocean and channels around the islands, and story chapter water (the Riverside river, harbors, the Public Garden pond, and later-chapter seas). Normal maps are generated procedurally (two 128×128 textures, shared). The locked #touch layout is unchanged, and `#btnLobby` and "Play as Keem" are unchanged.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s). Playwright before/after proofs on iPhone 14 landscape 852×393, Pixel 7 915×412, and 1024×471 compare day and snowy night at Cedar River (including close-ups) and at the island sea from Heron Bridge. Official before is Keem's real iPhone night-lake shot plus emulator befores from v1.9.143 (`/workspace/atq-147-proof/before/` and `.../before-emu/`), which show a flat unlit cyan plane. After shots (`/workspace/atq-147-proof/after/`) show rippled water: dark navy at night, blue with small waves by day, 0 page errors, 0 404s. iPhone High soak (spawn → river → Heron/Gull/Cinder shores → spawn) stayed on High, geometries 935→950 (max 1064), textures 127→127 (max 132), heap 565→578 MB (max 591 MB). iPhone Medium stayed on Medium, geometries 963→973 (max 1142), textures 128→128 (max 136), heap 574→489 MB. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung.

# v1.9.159 — Say wheel stays clear of chat, the Dance button, and the HUD (versionCode 187)

The Say wheel now opens next to the real Say button and moves if the chat log grows, so it does not cover chat, the Dance button, health or cash, the joystick, the weapon bar, or any other button. The page label hangs under the wheel in a small pill, not on a slice. Opening Say also closes the Dance wheel.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s). Playwright proofs of a local solo town (Supabase blocked, never the real lobby) on iPhone 14 landscape 852×393, Pixel 7 915×412, and 1024×471, with the world rendered, for both an empty chat log and a full 8-line log. Inspected up close. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-sayvoices/proofs/saywheel-ingame-158/`.

**Known issue, not fixed in this patch:** a local solo `enterTown({ solo: true })` boot logs `Cannot read properties of null (reading 'rigs')` once during load. It does not block town play or the Say wheel. Repro: from the title screen, enter a local solo room with requests to `supabase.co` aborted, on iPhone 852×393, Pixel 7, or 1024×471; the page error appears once while the town is starting.

# v1.9.158 — Natural third-person weapon holds (versionCode 186)

One-hand melee and tools (katana, machete, bat, and the same hold on other side-arm items) hang down at the hip in the right hand, blade or shaft forward or down, with a slightly bent elbow. The chainsaw sits low in front at the waist in both hands, blade pointing forward and down. Rifles, shotguns, and other long guns use a two-hand low-ready at the waist, barrel forward and down. The pistol hangs at the side. The grenade sits in the hanging right hand when it is forced into the grip; in live multiplayer, grenades are thrown with G and are not a selectable held weapon.

The arms come from the Pistol_Aim_Down clip's world orientations, rewritten onto the upright idle and walk spine, plus each item's boneRot. There is no IK to a fixed point in front, and the torso stays upright.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s). Playwright proofs (iPhone 14 landscape 852×393, default MP follow camera and a 3/4 side view) cover Keem, guy, heavier, and curvier bodies idle and walking with katana, chainsaw, rifle, pistol, and grenade; girl was fully proofed on katana, and the curvy body uses the same female base. Swing, shot, and run were not re-proofed. Other long guns and melee tools share these holds but were not photographed separately. From some side angles the chainsaw's left hand can look tucked, and on the heavier body the saw sits close to the belly. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-grips-proof/`.

# v1.9.157 — Sit/sleep camera frames the whole body (versionCode 185)

While you sit or sleep, the follow camera eases to a raised side or 3/4 view that frames the whole body on the seat or bed, instead of sitting behind the head so the cap fills the screen. It stays out of walls in small rooms (collision and pull-in), and eases back to the normal follow camera when you stand up. Sleep pose is flat on the back along the mattress, with the head on the pillow end, in story and multiplayer houses (and wilds cabin beds).

The locked `#touch` layout is unchanged. `#btnLobby` and "Play as Keem" were not edited. Cash, story character looks, and Kemy are unchanged.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s). Playwright proofs on iPhone landscape 852×393, Pixel 7 915×412, and 1024×471, inspected up close: story Keem's house chair, couch, and bed, plus multiplayer house sleep on all three viewports and MP chair/couch on iPhone. Head-to-pillow distance in story was about 20 cm. The first MP couch camera slipped outside the house over the backrest; that was fixed so the camera stays in the room. A two-local-client occupancy proof and the MP 1024×471 sleep close-up were not re-run because the shared box was short on memory. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-furnish-proof/camfix/` (story) and `/workspace/atq-furnish-proof/camfix-mp/` (multiplayer).

# v1.9.156 — Dance and Emote wheel (versionCode 184)

A radial Dance wheel sits next to Say in the multiplayer chat bar (not on the locked `#touch` layout). It has two categories, Dances and Emotes, with pages you flip like the Say wheel. There are 12 original dances (Quiet Two-Step, Skyline Wave, Porch Shimmy, Lamppost Spin, Rust Robot, Sidewalk Shuffle, Can Clap, Sunset Sway, Yard Sweep, We Made It, Boot Stomp, Night Bounce) and 12 emotes (Hey There, Solid Salute, Thumbs Up, Big Laugh, Facepalm, Up Top, Beats Me, Over There, Take a Load Off, Show Out, Respect, Come On Then). Moves are procedurally keyframed on the existing player rig, loop until you move, attack, or tap the same move again, and sync to other players through the usual town state field `em`. A quiet bed can play from the existing menu theme while you dance. `registerTrackedEmote()` is ready for pose-tracked clips later (original names, slightly varied moves, no TikTok audio).

The locked `#touch` layout is unchanged. `#btnLobby` and "Play as Keem" were not edited. Story character looks, cash, and Kemy are unchanged. No ElevenLabs or Fal credits were used.

`npm run test:ctl` layout assertions passed (ALL OK, 0 page errors, 0 404s) with deviceScaleFactor 1 after a dsf 2 boot crashed on this shared box from memory pressure (same CSS-pixel lock positions). Playwright proofs on iPhone 14 landscape 852×393, Pixel 7 915×412, and 1024×471 (local solo town, Supabase blocked, never the real lobby): both Dances pages and both Emotes pages with `hits: []` on locked `#touch` controls, plus mid-move follow-camera shots of Skyline Wave, Hey There, and Show Out. `#btnLobby` and "Play as Keem" were present. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-dance/proofs/dance/`.

# v1.9.155 — Island landmark rebuild and a clear HUD stack (versionCode 183)

The co-op waypoint pin, weapon chips, and play subtitle now stack on short landscape phones instead of drawing on top of each other. The pin is clamped off `#wbar`, `#dlg`, and `#subs`. The subtitle sits above the weapon bar (`bottom: max(18%, 92px)`). Entering the town also clears leftover story `#dlg` (a chapter-1 line like "Hold up… is that screaming?" could stay on after a `?step=0` boot). `#touch` was not changed.

Beacon Tower at Gull Rock is a smooth cartoon lighthouse: a tapered white/red-striped shaft, a door, a railing gallery, a glass lantern room with a lamp, and a red cap. The same lighthouse treatment is used for Heron Light. Salt Market is open stalls with awnings, posts, counters and crates instead of plain boxes. Fish Camp keeps the existing cabins and adds a smokehouse, drying racks, a skiff and barrels, with a wider tree clearing around the camp. Cinder Works is a brick workshop with a peaked roof, windows, a bay door, a loading dock, an office bump, and rounded stacks.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s). Playwright proofs on iPhone 14 landscape 852×393, Pixel 7 915×412, and 1024×471 measured no overlap between the pin, weapon bar, and subtitle (`hits: []`). Clean multiplayer shots also confirm the story subtitle no longer leaks into town. Landmark shots show the lighthouse, market stalls, and works from the follow camera. The Fish Camp approach shot is partly blocked by a tree that stood outside the old clearing; that clearing is now wider. High/Medium soaks were not rerun on this build because the shared box was short on memory. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-155-proof/`.

# v1.9.154 — Four island story missions with ElevenLabs voices (versionCode 182)

Four new co-op story missions on the v1.9.145 islands, on the existing mission, dialogue, and Say system. Dr. Reyes returns at Salt Market on Heron Isle (The Open Door) and Mr. Dube at Beacon Tower on Gull Rock (Keep the Light), in multiplayer-only outfits and new ElevenLabs voices; their chapter looks are unchanged. Wren (Low Tide, Fish Camp on Otter Cay) and Sable (The Heat Left On, Cinder Works on Cinder Key) are new. Each NPC fights alongside you if you ask them to come. Every mission has three dialogue choices that branch the ending (join and escort, take supplies, or leave them to hold the place). All 40 lines (16 NPC + 12 female + 12 male player replies) were generated with ElevenLabs. Player say lines play first, then the NPC reply, using the v1.9.153 `qcVoiceOf()` / `missionWho()` hook so a character voice picker still applies.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s). A node walk of all 12 branches reached a win, and every clip is present. Playwright proofs (iPhone 14 landscape 852×393, Pixel 7 915×412, and 1024×471) show each mission's talk panel, the chosen reply, and the fight stage. The dialogue is fully on screen with all three choices readable; the minimap and non-essential HUD stay hidden while it is open (`hits: []`, `inView: true`). High/Medium soaks were not rerun on this build because the shared box was short on memory; the v1.9.145 island-map soaks still describe that world. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-146-proof/`.

# v1.9.153 — More Say lines, gender-filtered voice picker, Jamal for Play as Keem (versionCode 181)

The Say wheel now has 48 voiced lines in four categories (Callouts, Team, Social, Replies). Players pick a voice when creating a character or using Change look, filtered by body: male characters choose from male voices, female characters from female voices. This build ships complete clip sets for **Jamal** and **Miles** (male) and **Sia** (female). Play as Keem is locked to Young Jamal for all Say lines. Jett, J. Thomas, Jarnathan, Ivanna, Sabrina, Kayla, and Katie are listed as Coming soon until ElevenLabs credits refill. Missing clips fall back to the default voice for that gender. Mission player replies still use the existing male/female clips.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s). Playwright proofs (iPhone 14 landscape 852×393, Pixel 7 915×412, and 1024×471): male and female pickers, the Keem lock, and all 8 Say-wheel pages, with no overlap on locked `#touch` controls. Jamal Say clips fetch correctly. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-sayvoices/proofs/sayvoices/`.

# v1.9.152 — Sit on chairs and couches and sleep on beds (versionCode 180)

Players can sit on chairs and couches and lie down or sleep on beds, in story houses and in multiplayer. The yellow hand prompt shows Sit down or Sleep when you are next to furniture, and Stand up when you are resting. Standing also happens if you move, jump, or get in a car. Other players see the pose in real time (net state `rest` / `rid` / `rslot` and a `rest` event for occupancy). Sleeping slowly heals (5 HP per second). Time skip is not used in multiplayer, so day and night stay in sync.

Sitting uses `Sitting_Idle_Loop` with the hips snapped once onto the seat, slightly forward of the backrest so the torso does not clip through it. Sleep tips the idle pose onto the back and snaps the hips onto the mattress once. Story Keem's house dining chairs, couch, and bed are wired; multiplayer houses get chairs around both tables, plus couches and beds, and wilds cabin beds are registered too. The story couch backrest sits on the wall side so you face the room. A camera cut no longer overwrites a seated or sleeping pose with Idle_Loop, and aim-pose is skipped while resting.

The locked `#touch` layout is unchanged. `#btnLobby` and "Play as Keem" were not edited. Cash, story character looks, and Kemy are unchanged.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s) after rebasing onto v1.9.151. Playwright close-ups on iPhone landscape 852×393, Pixel 7 915×412, and 1024×471 (story Keem's house, after the couch-backrest fix): `/workspace/atq-furnish-proof/` (`chair-*`, `couch-*`, `sleep-*`, each with a close crop). Inspected up close: the body sits on the chair and couch seats with bent knees and no backrest clipping, and lies on the bed mattress, not floating or through the floor. A two-local-client multiplayer occupancy proof was not re-run in this pass because the shared box was short on memory. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung.

# v1.9.151 — Per-class car and truck sounds (versionCode 179)

Every car and truck now has its own engine, horn, door, and brake sounds in story mode and in multiplayer. Different vehicle classes sound different. Clips were made with ElevenLabs sound effects (v2 looping idle and drive, v3 one-shots) for Lone Keem Studios; crash banks are the existing `car_hit_soft` / `car_hit_mid` / `car_hit_hard` and `car_glass`. Files are mono 22050 Hz 32 kbps MP3, about 793 KB for 96 clips, and are lazy-loaded per class so phones stay memory-safe. Other players' cars mix in 3D (equal-power panner, inverse distance, max distance ~70 m, up to 4 remote engine slots plus the local car). Start, horn, and door one-shots wait for the class pack so the first enter is not a generic fallback.

Vehicle classes and their packs (`public/sfx/veh/{kind}/`): sedan, suv, suv-luxury, hatchback-sports, van, truck (pickup aliases to truck), police, taxi, ambulance, boxtruck, semi, military. Each class has idle and drive loops (pitch and volume follow speed and throttle), start-up, a class-specific horn, door open, door close, brake squeal, and skid. Horn is KeyK plus a HORN button on `#drive` (not `#touch`); KeyN stays the multiplayer armory.

`#btnLobby` and "Play as Keem" are unchanged. Locked `#touch` layout is unchanged.

`npm run test:ctl` layout assertions passed (ALL OK, 0 page errors, 0 404s) after rebasing onto v1.9.149. Official dsf 2 boots crashed once on this box from memory pressure; the passing re-run used dsf 1, which does not change CSS-pixel lock positions. Playwright proofs on iPhone 14 landscape 852×393, Pixel 7 915×412, and 1024×471 logged which `veh/{kind}/{clip}` played for all 12 classes on each viewport (title-screen preview); `#btnLobby` and "Play as Keem" were present. A local-only town drive on the iPhone viewport (never the real lobby) logged sedan `door_open`, `start`, `door_close`, `horn`, `idle`, and `drive`. A short High-quality soak could not be completed on this shared box (15.6 GB limit; other workers' Playwright sessions). Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung.

# v1.9.150 — Compact pause menu that fits the screen and sits above the HUD (versionCode 178)

Keem's iPhone landscape screenshot (~1024×471) showed the Quiet Falls pause menu as a tall single column of large buttons. Resume was cut off at the top, the Online · Players banner drew on top of the upper buttons, and the weapon slot chips covered Exit to menu so it could not be tapped. HUD buttons and the minimap stayed visible around the panel.

Story and MP pause now use a compact panel that always fits: on short landscape screens the mid buttons sit in a two-column grid, Resume and Exit stay full width, and the panel can scroll if needed. While pause is open, a `body.atq-pause` class gives the menu the topmost z-index above the banner, weapon slots, minimap, Say wheel, touch controls, and the Rotate button, and those HUD elements are hidden with pointer-events disabled so nothing can be tapped through. The locked `#touch` layout positions are unchanged. `#btnLobby` and "Play as Keem" were not edited.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s). Playwright proofs on iPhone landscape 852×393, iPhone 1024×471, Pixel 7 915×412, and iPad landscape 1194×834, story and MP (admin with Staff tools and "Just keem · admin"): every menu button was fully on screen and was the topmost element at its center (`elementFromPoint`). Proofs: `/workspace/atq-pausefit-proof/pause/`. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung.
# v1.9.149 — Smooth cartoon shop bags with visible shoulder straps (versionCode 177)

The v1.9.147 bags read as flat stacked boxes on close-up Keem back proofs: the tactical pack was black blocks on a black jacket, maroon was a dark slab, and hiking was boxy blue panels.

All four styles (Backpack, Duffel, Tactical, Hiking) are rebuilt as shared smooth rounded cartoon meshes in `src/mp/bagMesh.js` (one set of geometries per style, reused by every character). Shapes are beveled or capsule-rounded, with a top handle, zipper or flap, and side pockets. Hiking has a rolled bedroll. The duffel is a strap-and-handle barrel. Tactical has short MOLLE webbing rows on the pocket and lower face. Shoulder straps go over both shoulders and hug the chest. Dark colors stay dark but get a small lift and edge highlight so black and maroon still read on a dark jacket. Attach offsets close the side gap so the bag sits snug on Play as Keem, the guy, the girl, the heavier guy, and the curvier girl, without changing the character's look.

`#btnLobby`, "Play as Keem", the locked `#touch` layout, and the minimap size were not edited. `npm run test:ctl` must pass before this ships.

Close-up back, side, and 3/4 proofs for Keem (backpack olive/maroon/black, duffel tan/olive, tactical black/olive, hiking navy/forest) and for guy, girl, guyHeavy, and girlCurve in several colors: `/workspace/atq-bags144/proofs/148/`. Inspected up close in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung.
# v1.9.148 — Wheels sit flush in the arches on every car and truck (versionCode 176)

Keem's iPhone shot showed the green pickup's wheels tucked far inside the body, under big tan fender flares. Same issue on every Kenney car and truck in story and multiplayer (carKit is only the fallback).

New `src/mp/town/wheelFit.js` (`flushWheelsToFenders`) measures the fender/body outer face at each wheel arch in the car's local space, then slides the wheel on X so the outer tire face sits flush (1.2 cm of lip left in the well). Axle Y/Z, wheel size, spin, steering, suspension and collision are unchanged. Hooked at the end of `kenneyCars.js` `dressOne` (after scale, trailer and lights) and `carKit.js` `buildCarModel`.

`seatLocal`, car-hit radii, `#btnLobby`, "Play as Keem", and the locked `#touch` layout were not edited. In-game, `updateTruck` still spins all four named wheels. `npm run test:ctl` layout assertions passed (a later screenshot in that harness timed out once on SwiftShader; not a layout fail).

Studio before/after proofs of every vehicle (side, front 3/4, rear 3/4, wheel close-up) are in `/workspace/atq-wheels-proof/before` and `.../after`, with key copies in `docs/wheel-proof/`. After-fit inset is 0.012 m on every wheel. In-game story truck (step 4) on iPhone landscape 852×393, Pixel 7 915×412, and 1024×471: `docs/wheel-proof/ingame/`. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung.
# v1.9.147 — Shop bag upgrades, compact Say wheel, and dialogue clear of the HUD (versionCode 175)

Bag upgrades are in the multiplayer Shop Gear tab, paid for with shared cash and saved to the cloud save (`bags`, `bagTier`, `bagStyle`, `bagColor`). Anyone can buy them, including Play as Keem. Wearing a bag is a separate back accessory — it does not change the character's body, face, or outfit. Tiers: Daypack $400 / 40 kg, Hiking pack $950 / 64 kg, Tactical pack $1900 / 100 kg, Hauler duffel $3500 / 160 kg, Endless pack $8000 / unlimited (HUD shows ∞). Styles: Backpack, Duffel, Tactical, Hiking. Colors: Olive, Black, Tan, Navy, Rust, Forest, Gray, Maroon. Original cartoon models, no logos. Per-character attach offsets fit Play as Keem (story mesh), the guy base, and the girl base. The worn bag is merged into the look as `acc.bag` and sent on `net.hello()` so other players can see it.

After tapping Say, quick-chat is a compact semi-transparent radial wheel (~8 slices on page 1, 6 on page 2) next to the Say button, not the old 2-column list of 14 buttons. Hold or tap Say, swipe toward a line and release to say it (a tap on a slice also works). A swipe or the center arrow flips to page 2. Reply chips use the same compact wheel (3 slices). The wheel is placed so it does not cover the joystick, RUN/CRCH, or any locked `#touch` control. The minimap size is unchanged (Keem t916u).

When a co-op story dialogue is open, the minimap and non-essential HUD (Jobs/Bag/Shop/Doors, JUMP, ROLL, reload, HIT, the hand, the weapon bar, chat, and the objective banner) are hidden so they cannot cover the text. Locked `#touch` positions are unchanged (visibility only). The dialogue panel is sized to the free area.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s). Playwright proofs (iPhone 14 landscape 852×393, Pixel 7 915×412, and 1024×471): Say wheel page 1/page 2/reply with overlap checks against the joystick, RUN, CRCH, and locked `#touch` (`hits: []`); minimap size unchanged at 72 / 80 / 92 px on those three viewports; Tess's three dialogue choices with the full line "are you here to help…", overlap checks against `#mini` and visible HUD buttons passed on all three viewports, 0 page errors. Close-up back and side shots of Play as Keem in all four bag styles plus maroon, and of the guy, girl, heavier guy, and curvier girl looks. Shop Gear shots show bag tiers, styles, and colors. HUD shows bag capacity (1/40kg on the Daypack). Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-bags144/proofs/146/`.

# v1.9.146 — Third-person weapon holds: hands grip the weapon, no T-pose arms (versionCode 174)

Keem's iPhone screenshots showed the chainsaw floating beside his hip with no grip, and his arms stuck stiffly out to the sides (nearly a T-pose) when holding stuff — the chainsaw and other weapons. That was in multiplayer, third person, on the Keem character.

Root cause: melee and tools were not treated as a "gun," so idle used Idle_Loop and the arms hung at the sides while the weapon sat at the hip. Walk and run never overlaid a hold, so arm-swing (or a mixer bind T-pose when a clip was missing arm tracks or faded below full weight) took over. updateAimPose only runs when a gun mesh has a muzzle, so melee skipped it. Remotes used Pistol_Idle for everything except a bat or pan. And Sword_Idle, after the mannequin→avatar retarget, parks the right hand behind the torso, so a long melee weapon sat on the back if that clip was used raw.

The fix attaches every held item to the hand bone with a per-weapon grip offset and rotation (chainsaw is two-handed, with the support hand on the front handle). After each mixer update, a hold pose is applied on every playable and MP character (story, local town, remotes): guns blend the upper body onto Pistol_Idle_Loop (the existing aim overlay still runs); melee, tools, and grenades IK the hands to a point in front of the body so the weapon is carried, not slung on the back or left hanging at the hip. Those arm poses blend with idle, walk, run, and are skipped during attack, roll, jump, reload, and similar one-shots so swings stay intact. Cartoon hands wrap the grip. Story characters keep the v1.9.70 base look; only the holding pose changed.

v1.9.143 already moved the multiplayer `#mini` map so it sits right of chat and left of JUMP and the yellow ✋ hand. After rebasing onto v1.9.145, that placement still overlaps neither chat nor any button, so this release does not move it. The locked `#touch` layout is unchanged. `npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s).

Playwright proofs (iPhone 14 landscape 852×393, plus Pixel 7 915×412 and 1024×471 for the minimap and MP HUD) show Keem, Nia, and Dad holding a chainsaw, bat, machete, pistol, rifle, shotgun, and grenade while idle, walking, and attacking, with up-close torso crops, a before/after of Keem's chainsaw idle, and MP town shots of Keem with a chainsaw. 0 T-pose flags, 0 page errors. `#mini` overlap checks against chat and every visible button passed on all three viewports (`hits: []`). Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-grips-proof/v144/`.


# v1.9.145 — Bigger map with islands, bridges, full tap-to-open map, and more gas (versionCode 173)

Keem asked for an even bigger multiplayer map, islands you can drive to over bridges, a full map you can tap to open and set a waypoint on, other players visible on that map, and more gas stations spaced out so no area is far from fuel.

The walkable Quiet Falls country is now about 2800 × 2440 m (was 1600 × 1520 m). The original town and the v1.9.141 mainland loop are unchanged. Four islands sit off the coasts, each reached by a drivable bridge: Heron Isle to the east, Otter Cay to the west, Gull Rock to the north, and Cinder Key to the south. Island destinations include Heron Dock, Salt Market, and Heron Light; Otter Dock and Fish Camp; Gull Dock, Beacon Tower, and North Point; and Ferry Landing, Cinder Works, and South Marina. Island roads are about 5 km paved and 0.6 km dirt. Water is a permanent sea with colliders; you can drive the bridges, and you can climb hills but not walk through steep cliffs. Far country and the islands stream in (phone stream radius 180 m, desktop 280 m) so spawn in town does not load the whole map.

Eleven working gas stations use the same pump and refuel path as town KL Fuel: River Gas, Pine Gas, South Gas, Ridge Gas, Quarry Gas, Woods Gas, Heron Gas, Otter Gas, Gull Gas, and Cinder Gas. River Gas is a real station now, not a visual-only placeholder. Stations appear as green marks on the minimap and on the full map.

Tap the multiplayer minimap to open a full-screen, north-up map of the country and islands. It shows live player positions, roads, places, and gas. Tap a place or station to set a waypoint; a road-following route and an on-screen guide lead you there. Close and Clear route are on the map. The in-game HUD is hidden while the map is open. The minimap keeps the v1.9.143 placement (under #hudr2, left of JUMP and the yellow ✋ hand, clear of chat and BRAKE/GAS); the only change is that a tap opens the full map. The default story #mini and the locked #touch layout are unchanged. `npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s).

Playwright proofs (iPhone 14 landscape 852×393, Pixel 7 915×412, 1024×471) show Heron Isle, a bridge drive with water on both sides and a heading-up minimap, Gull Rock, Cinder Key, the front of Heron Gas, the full map with a route to Heron Dock and preview players at Ash Farm and Gull, and the minimap clear of buttons. 0 page errors, 0 404s, no minimap overlap (`hits: []`). High/Medium soaks that visited every island and every new gas station, then returned to spawn, stayed on the chosen tier (iPhone High geo 952→979 max 1060, tex 123, heap 468→481 MB max 485; iPhone Medium geo 1133→1160 max 1241, tex 134, heap 656→477 MB max 675; Pixel 7 High geo 1239→1263 max 1346, tex 143, heap 677→487 MB max 697; Pixel 7 Medium geo 1090→1119 max 1197, tex 134, heap 656→473 MB max 671), 0 page errors, no quality drop. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-144-proof/`.

Island story missions (new and reused chapter characters, ElevenLabs voices, branching choices) are held for a follow-up release so this drop stays focused on the map, islands, bridges, full map, and gas.

# v1.9.144 — Multiplayer car hits like story, and ride along as a passenger (versionCode 172)

In multiplayer, hitting a zombie with a car now uses the same impact, knockback, ragdoll, damage, and crunch/thud sounds as story mode, and other players hear and see the hit. Other players can also get in a driven car as a passenger with the existing yellow ✋ hand (Ride along / Exit car). They sit in a cabin seat, can look around and shoot from the window, and everyone sees the car and its seated riders move in real time. The driver stays authoritative; exiting puts you beside the car. Passengers keep the on-foot look/fire controls (the locked `#touch` layout is unchanged). Kenney car windows are real glass again (a tight window-band extract, without the old dark-trim rule that punched holes in some bodies) so seated riders are visible through the cabin.

`npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s). Playwright proofs: car-hit kills with logged `car_hit_hard` / thud / splat / zed_thud on iPhone 14 landscape 852×393, Pixel 7 915×412, and 1024×471; two local `test-` room clients (never the real lobby) with one driving and one riding, both seated bodies visible through the windows, passenger FIRE/look controls on, 0 page errors. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Proofs: `/workspace/atq-mpcarhit-proof/`.


# v1.9.143 — Voiced co-op story missions, Say wheel, minimap off the buttons (versionCode 171)

Five new story-quality multiplayer missions, each with a survivor who fights zombies and talks to you, with dialogue choices that change the ending (join, supplies, or they leave). All voices are from Keem's ElevenLabs plan (48 clips: 20 mission lines and 28 male/female quick-chat lines). The Say wheel sits next to text chat and does not move the locked `#touch` controls.

- The Last Harvest — Tess at Ash Farm
- Lights On — Boone at River Gas
- Sawdust and Blood — June at Logging Camp
- The Deep Cut — Cal at Granite Quarry
- Signal Fire — Mina at Ridge Lookout

In co-op, the first player to tap a choice decides, and that choice is synced. Players pick a male or female voice in Settings. Text chat stays.

The multiplayer `#mini` map is moved left of JUMP and the yellow ✋ hand so it no longer covers the hand, the eye/pause row, Jobs/Bag/Shop/Doors/Exit, or BRAKE/GAS, on foot or while driving. The default story `#mini` and the locked `#touch` layout are unchanged. `npm run test:ctl` passed (ALL OK, 0 page errors, 0 404s).

Playwright proofs (iPhone 14 landscape 852×393, Pixel 7 915×412, 1024×471) show Tess's three dialogue choices, Tess fighting in the farmyard, the 14-line Say wheel, and the minimap clear of every button on foot and while driving. Bounding-box overlap checks for `#mini` against all visible buttons passed on all three viewports, on foot and driving, 0 page errors. A short High then Medium soak that visited spawn, Ash Farm, River Gas, Logging Camp, Granite Quarry, and Ridge Lookout stayed on the chosen tier (High geos 1099→1086, tex 147→147, heap 683→471 MB; Medium geos 1280→1275, tex 160, heap 674→685 MB), 0 page errors, no quality drop. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung.

Bag upgrades (bigger carry, colors, styles, a back accessory that fits every character including Play as Keem without changing the character's look) were started and then held for a follow-up release so this drop stays focused on the missions and the minimap fix.

# v1.9.142 — See the road while driving (versionCode 170)

Keem asked to "make so you can see where you're driving." In the v1.9.141 first-person car view, a solid black dashboard and hood covered about the bottom half of the phone screen, so the road ahead was hidden.

Driving now defaults to a third-person chase camera (behind the car, about 3.55 m up, looking 6.2 m down the road). The existing 👁 `#btnView` button (and the keyboard View bind) toggles a first-person "Behind the wheel" view while you are in a car; it still toggles on-foot first person when you are walking. On-foot `fp` and driving `driveFp` are separate, so getting in a car always starts in chase cam. The locked `#touch` layout was not changed; `npm run test:ctl` passed (0 page errors, 0 404s, `#btnView` still at classic top-right).

The optional cockpit is slim: a lower, shorter textured dash (leather grain, stitch, MPH/FUEL faces, radio, vents on a canvas map — not a flat black slab), a smaller wheel, a lower hood, and a raised seat camera (eye y ≈ 1.24 m, slight upward look). Headlight-lens backs are hidden in the cockpit so they no longer sit as a bright white rectangle above the hood. The road stays clearly visible in the top ~70–75% of the screen in first person.

Playwright proofs (iPhone 14 landscape 852×393, Pixel 7 915×412, 1024×471) of a sedan on the mid country road: default chase and optional cockpit, 0 page errors, 0 404s. High-tier soaks that drove start → mid-north → Ash Farm → east loop → River Gas → back stayed on High, geometries/textures nearly flat (iPhone High 943→982 geos, 123→125 textures, heap 566→443 MB; Pixel 7 High 976→986 / 126→127, 665→500 MB), chase cam (`driveFp` false) the whole way, 0 page errors. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung.

The cockpit hood still uses the car spec tint (r3b is green-gray) while some Kenney sedan bodies read orange; that pre-existing paint mismatch is unchanged. Proofs: `/workspace/atq-142-proof/`.

# v1.9.141 — Bigger multiplayer map, looping roads, climbable hills, driving minimap (versionCode 169)

Keem asked for a much bigger multiplayer map, longer roads that lead somewhere and loop back, dirt roads in the woods, mountains you can climb but not walk through, a minimap that no longer covers the chat button, and a map you can actually use while driving.

The walkable Quiet Falls country is now about 1600 × 1520 m (was 800 × 760 m). The original town grid is unchanged. An outer paved loop and a mid loop, plus spokes from the older wilds roads, connect real places: Ash Farm, River Gas, Pine Camp, Logging Camp, Granite Quarry, Ridge Lookout, and North Gate, along with the existing Pine Ridge, Cedar River, Hunter Cabins, and South Woods. New paved country roads are about 11.9 km; new dirt roads are about 1.9 km (woods loops, a quarry spur, a farm driveway, cabin woods, and a Pine Ridge switchback). There are no new dead-end highways. Far country is streamed in eight extra zones (phone stream radius 180 m, desktop 280 m) so spawn in town does not load the whole map.

Hills use a height field: gentle slopes (the lookout mound is about 18 m high and 120 m across) are walkable and drivable; a rise steeper than 0.62 rise/run is blocked, and steep peaks also keep a solid core so players and cars cannot pass through. Road meshes drape over the terrain. The lookout dirt switchback climbs the mound (about 13 m up at z = 500 in soaks).

The story `#mini` canvas is parked on the right under the town Jobs/Bag/Shop row when `#mpt` is present (`body.mptown` / `body:has(#mpt)` only; the default story `#mini` and the locked `#touch` layout are unchanged). Chat stays on the left. While driving, the minimap rotates so heading is up, zooms to about 95 m, and biases slightly ahead so the road in front is visible; a white arrow stays fixed pointing up.

`npm run test:ctl` passed. Playwright proofs (iPhone 14 landscape 852×393, Pixel 7 915×412, 1024×471) show the farm loop, a dirt woods road to Logging Camp, the lookout climb, a heading-up driving map, and chat clear of the minimap (iPhone mini at right 742, 100×100, top 108; Pixel 805, 100×100; 1024×471 at 896, 118×118, top 114). High/Medium soaks that visited every new destination kept the chosen tier, geometries/textures nearly flat (iPhone High 921→930 geos, 123 textures, heap 593→439 MB; iPhone Medium 953→961 / 126, 630→433 MB; Pixel 7 High 947→956 / 125, 667→441 MB; Pixel 7 Medium 922→936 / 123, 598→439 MB), 0 page errors. Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung.

# feat/gore-wounds — progress (draft PR, DO NOT merge/release; audio untouched; based on main v1.9.15)

Done (src/game/gore.js + hooks in game.js):
- Lasting wound marks on the avatar skin shader (bite w/ tooth punctures + bruise, bullet hole, claw slashes, torn flesh, blood runs). `g.woundFrom(char, fromPos, 'melee'|'bullet'|'claw')` is called when the player is hurt, a zombie/raider is shot or cut, and when a zombie hits an NPC/Dad. Max 10 marks/char (oldest small one replaced). Dad's forearm sleeve bite (actions.js) is untouched.
- Zombie mouth/chin/chest blood + bloody hands that grow with every bite and persist (`bloodyMouth`, `setHandBlood`).
- Spreading glossy blood pools (victims grow while fed on; dead zombies leave a pool). Splatter decals pool raised 70 -> 180.
- Feeders really kneel (hips down, shins folded) and hunch over the victim; victims struggle/scream/reach, weaken, then lie limp with occasional death twitches; bites enlarge a torn belly wound.
- Bodies stay: dead zombies only culled after 90s AND >70 zombies in the scene.
Proof: docs/gore-proof/*.png (844x390, phone size). Tools: tools/proof_gore.mjs, tools/proof_wounds.mjs.
Flaws: victim is often partly hidden by feeders; feeding legs/feet clip slightly into ground; falling blood droplet particles still look like big red balls; player wounds are not saved across checkpoint reload; mannequin-only (no-rig) NPCs get no wound marks; prone/side victim poses not done (all supine).

## v1.9.172 (versionCode 200) — AQG-90 bug & lag sweep 2
- Perf: zombie + map-corpse heads use feature-sized spheres/beads (Parts lo mode, looks.js) and are frustum culled; procedural car wheels merged by material (carKit mergeWheelParts). Box (SwiftShader, med, 852x393) night horde 1.56M -> 0.82M tris, drive 1.37M -> 0.62M tris / 624 -> 522 calls, programs ~153 -> ~111. FPS on the box is fill-bound noise (4-6 fps both), not phone-representative.
- Long-gun off hand: braceLongGun (hands.js) angles the barrel across the body in low-ready so the left hand reaches (err 26 cm -> 3-4 cm). Aim/fire poses unchanged (still ~28 cm short while aiming).
- Melee one-shot fade .18 -> .07 s (town). Katana while sprinting measured pointing forward-down (not back) on this build.
- Safehouse: SAFE plaque on the wall above the front door; no "Barricade doorway ($30)" on house doors when safehouses exist; banner "Dark at 6:00 PM (N real min)". Sports car rims neutral silver.
- Swept: 4 islands (0 NaN / 0 in-wall zombies, no errors), story steps 95-129 boot with 0 page errors. Open: possible long dark pole near Dad's hand in ch24 boss intro (step 129), not identified.

## Round 2 fixes (base is now main v1.9.15, branch feat/gore-main)
- Base check: the gore does NOT depend on feat/realism-anim-v2 (only textual merge conflicts in game.js; resolved, builds clean on main). actions.js is untouched.
- Blood droplets are now small streaks stretched along flight, ~half as many, shorter-lived, more landing splats; flesh gibs are small chunks, not cubes.
- Victims lie broadside to the player's approach with feeders kneeling on the far side + flanks; supine / on-side / face-down poses; pool + feeders centred on the body.
- Feeders kneel with knees on the ground (hip drop measured from the visible skinned body; fixes floating/clipping and a negative-dt ramp bug).
- Proofs retaken (docs/gore-proof): gameplay camera, close-ups, low-camera feet, kill droplets, wounds on a clear road. Tools: tools/proof_feed_game.mjs, proof_gore.mjs (ROLL/ADJ/KILL env), proof_wounds.mjs.

---
# feat/town-npcs — living town events (draft PR, DO NOT merge/release; audio untouched)
Rebased onto main (v1.9.15) — no dependency on feat/realism-anim-v2 (checked: townlife.js imports only three, chars.js, looks.js; arm-reach and locomotion helpers are local). All logic in `src/game/townlife.js`; game.js only: import, `townReset(this)` in clearActors, `townUpdate(this, dt)` once per frame. world.js only exposes `world.houses` / `world.cars` registries.

## Done
- Real hinged house doors (all generic houses): swing out on the porch, dark doorway behind, frame, knob. Old static slab hidden.
- Townspeople events (scheduler: first ~10 s after a step starts in a town, then every 40-70 s, one at a time, never during cutscenes/dialogue/boss/driving/step 0):
  - `door`: runs from off-screen, looks back at the zombies, screams, opens a real door, goes in, door shuts.
  - `caught`: a runner zombie catches them, they are pulled down (Hit_Chest then Death01), eaten (existing eat state + victim struggle), then lie still: body stays for the rest of the step.
  - `away`: runs through and away (road or woods), removed only when off-screen.
- No pop-in: spawn points are tested against the camera frustum (and >30 m away); people leave only through a shut door or when off-screen.
- Gore hook: `g.town.hooks.grab/down/body` (see TOWN_HOOKS at the top of townlife.js) — defaults are tiny blood/decal calls.
- Perf: max 1 event (1 NPC + 2-3 zombies) at a time, no new lights, 1 spare NPC built ahead of time, <=14 ms worst sim step in test.

## Skipped on purpose (Keem: keep it simple)
Fence climbing, cars, helping others, stumbling variety.

## Proof
`docs/town-proof/1_door_flee_open_in_shut.jpg`, `2_caught_grab_ground_eaten.jpg`, `3_run_away.jpg` (+ single frames in `frames/`), 844x390, shoulder camera at gameplay height with wall/car clip protection, HUD markers/pickups hidden. Tools: `tools/proof_town2.mjs`, `tools/proof_sheet.py`, `tools/test_town.mjs` (proof_lib.mjs copied from the realism branch, dev tool only).

## Known flaws
- Bodies are cleared when the step reloads (clearActors) — they stay while you play the step.
- Whisker steering only, no pathfinding: a parked car can briefly snag NPCs/zombies.
- Zombies that lose their NPC (door shut / escaped) then go after the player.
- Caught animation is Hit_Chest + Death01 (no custom drag); the gore worker can enhance via g.town.hooks.
- Door-opening reach is a simple two-arm raise; only generic neighbourhood/town houses get doors (Keem's house door unchanged); tuned/tested in Riverside only.
- Proof camera is a close shoulder cam (not the stock follow cam) so the NPC is readable.

---

# Phase 2: small town map (branch `feat/mp-town`, worktree /workspace/atqtown, based on origin/feat/multiplayer @ 5fabe98)
Owner: this worker. The character polish lives on `feat/multiplayer-polish-wip` and is NOT part of this branch (Keem keeps the original four bases). **Do not edit** creator / body / avatar / face / dress / hair / shoes / garments / morph / look / catalog files.
All new code lives in `src/mp/town/`. `src/mp/entry.js` is re-pointed from the test lobby (`lobby.js`) to the town. `src/mp/net.js` gets a generic `evt` channel only.
Docs/SQL carried over from the polish branch (docs + draft SQL only): Google sign-in, admin role, admin-only Keem skin, multiplayer-only, admin picks Original Keem or a custom character (`docs/multiplayer.md`, `supabase/migrations/20261118_mp_phase1.sql`, draft, NOT applied).
Scope: one small town (~Kemy Pal Street size): 3 streets, ~10 enterable houses with hinged doors, store + gas station, KL cars (fuel gauge, break-in, loot), lootable gas/wood/supplies, endless zombies from the edges (no pop-in), persistent bodies. 844x390 landscape. No Supabase, no spend, no merge/deploy.
## Steps
- [x] rebased onto 5fabe98, admin docs + SQL cherry-picked
- [x] step 1: kit.js (grimy textures), loot.js (items/tables/bag), building.js (enterable houses/store/kiosk/shed with hinged doors, furniture, containers), map.js (colliders, nav, grid roads, 25 lots = 7 enterable + 18 instanced closed w/ LOD, gas canopy, forest). Proof: docs/mp-town-proof/step1_map_top.png
- [x] DECISION (Keem): houses have **no doors by default** (open doorways, door frames only). A `Door` is a shop / house-upgrade item (`DOOR_PRICE` $40 in `loot.js`); buying it installs a hinged door (closed, lockable/breakable) on that house's doorway (front first, then back/interior ones). Store, gas kiosk and sheds keep their doors. Cash (`cash` item) is found in containers. Door installs are synced to other players with an `evt`. Ownership persistence (accounts) comes with Supabase later; for now an installed door is just saved in the session/room.

## Team split (two helpers on the town)
* **Houses/streets/town assembly (this branch `feat/mp-town`)**: `kit.js` `building.js` `map.js` + `town.js` (game loop, HUD, input, doors, shop, loot UI, net).
* **Props helper (`feat/mp-town-props`, /workspace/atqtown2)**: `gas.js`, `cars.js`, `loot.js`, `zombies.js`. Start from the working drafts of `cars.js` and `loot.js` already on this branch (they are the contract); keep their exports.
### Layout contract (src/mp/town/map.js)
* Streets: east-west roads at z=-24 and z=24, north-south roads at x=-24 and x=24, half-width 4 (asphalt z/x +-4), sidewalks 2.2 m beyond. World bounds BOUNDS = x +-118, z +-88 (forest outside |x|>~96). Roads run into the fog at the bounds.
* GAS_LOT (exported from map.js): x 31..62, z -20..-1, road at z=-24, pumps at z about -13.5, kiosk about (46,-5.5). **Free: houses skip it.** `gas.js` exports `addGas(W)`; the town calls it via `buildTown(scene,{hooks:[addGas]})` before statics are merged. `W` has `B` (merging Builder: `B.bounds(mat,x0,x1,y0,y1,z0,z1,color)`), `M` mats, `col` (rect colliders: `col.add(x0,x1,z0,z1,tag,active)`), `root`, `containers[]`, `doors[]`, and `makeBuilding(W,{id,kind:'kiosk'|...})` from `building.js`. Remove the kiosk by owning it in gas.js (it is no longer in SPECIAL).
* Containers (`W.containers[]`: `{id, table, label, x, z, reach, looted, lid}`) use tables from `loot.js` (`TABLES`). Push your own into `W.containers` and they work in the UI (loot panel, `evt` sync by id).
* Spawn points: player SPAWN (map.js). CAR_SPAWNS and BODIES arrays live in map.js (props helper may edit those arrays). Zombie edge spawns: choose points on the world perimeter (|x|~BOUNDS.x-4 or |z|~BOUNDS.z-4, outside the 1 m nav grid blockers) that are outside the camera frustum or beyond fog far (105); nav: `W.nav.field(px,pz)` once per ~0.4 s then `W.nav.dir(x,z)` per zombie; `W.col.push(x,z,r)` for collision.
* Zombies module contract: `createZombies({scene, W, camera, getPlayers: () => [{x,z,ry,drv}], onHitPlayer(dmg), models})` returns `{update(dt), killNear(x,z,r,dmg)->n, runOver(car)->n, stats}`; bodies stay (cap 120 rendered by distance). Reuse story `Char`/`CharLib`/`loadRigs` (src/game/chars.js, avatar.js, zombie2 rig) as in game.js `spawnZ`.
- [x] step 2: town.js assembly (renderer, HUD, input, camera, interactions: doors/loot/cars/shop, net evt), ui.js, cars.js draft; entry.js now enters the town. Smoke proof docs/mp-town-proof/smoke_start.png (844x390)
- [x] step 3: tested in 844x390 headless: house doorway + shop door purchase + door open, interior (roof lifts), loot panel, car enter/drive/fuel gauge/out of fuel/refuel. Proofs docs/mp-town-proof/{house,loot,car}_*.png (headless software GL runs ~2 fps, so holds/timers are scaled in tests)

## Props helper (branch `feat/mp-town-props`, /workspace/atqtown2) — gas station, cars, loot spots, zombies
Files (all in `src/mp/town/`): `gas.js` (new), `cars.js` (draft kept + `createCars` manager), `loot.js` (tables kept + `addLoot`/`updateLoot`/outdoor tables), `zombies.js` (new). Also edited the `c7`/`c8` entries of `CAR_SPAWNS` in map.js (parked at the pumps). Proof harness: `tools/mp/props.html|js`, scripts `tools/mp/proof_*.mjs`, images in `docs/mp-props-proof/`.
- [x] **gas.js** `addGas(W)`: "KL Fuel" station on `GAS_LOT` — forecourt slab, canopy (green/yellow fascia), 2 islands x 2 pumps (`W.pumps[]` `{id,x,z,stock,max,reach}`), shop = kiosk building (door faces the pumps), pole sign + KL badge (original mark), `W.pumps[]` `{id,x,z,fuel,max}` (same `fuel` field town.js siphons), tyre stack, drums. Helpers: `pumpNear(W,x,z)`, `refuelCar(pump,car,dt,{pay})` (7 L/s, needs car stopped), `fillCan(pump,bag,{pay})`, `pourCan(bag,car)` (+5 L, returns empty can). `PRICE` = 0 (free fill-ups for now). **`gasActions(W,{me,bag,cars,toast})`** returns prompt entries in the town's gather() format (hold-to-refuel the car parked at / sitting at the pump) — NOT wired into town.js yet: add `L.push(...gasActions(W,{me,bag,cars,toast}))` in gather(), also inside the `if (me.drv)` branch.
- [x] **cars.js** `createCars({scene,W,models,onCrash})` -> `{cars, byId, nearest(x,z), canEnter(car), breakIn(car,bag), enter(car,'me'), exit(car)->{x,z}, update(dt,ctl), pushOut(x,z,r)}`. No hotwire: `enter` starts the engine at once if there is fuel; the engine restarts by itself after you refuel. Locked car (`lock:1`): `breakIn` needs a crowbar (`bag.hasPry()`), then it is open. Fuel: ~0.06 L/s at 12 m/s (55 L tank). `ctl = {gas -1..1, steer -1..1, brake}`. Sets `W.cars`, `W.carPush(x,z,r)` (zombies use it).
- [x] **loot.js** `addLoot(W)` (hook, before statics merge): 12 outdoor spots (`LOOT_SPOTS`, gas-can stacks, supply crates, dumpsters, duffel bags). Normal `W.containers` entries (`kind:'prop-*'`), tables `gascache/supply/dumpster/duffel`. `updateLoot(W,dt)` eases the little lids (call each frame; `container.looted` or `open>0` opens them).
- [x] **zombies.js** `await createZombies({scene,W,camera,getPlayers,onHitPlayer(dmg,from),bodies:BODIES,fogFar,onNoise})` (async, loads its own models; this is exactly how town.js already calls it) -> `{update(dt), killNear(x,z,r,dmg,dir), runOver(car), near(x,z,r), noise(x,z,r), list(), stats()->{alive,...}, spawnAt, zombies}`; map `BODIES` become persistent corpses (human / zombie). Tip: set `W.cars = cars` in town.js so zombies walk around parked cars. Story `Char`/`CharLib`/zombie2 rig + zombie looks, same clips. Wander the road graph -> notice (14 m, 7 m crouched; LOS) -> chase by nav flow field -> punch (11 dmg via `onHitPlayer(dmg,x,z,playerIdx)`, never while `drv`). Count kept up by edge spawns only when out of view; bodies stay (nearest 120 drawn) with blood pools.
### Wiring (town worker)
```js
import { addGas } from './gas.js'; import { addLoot, updateLoot } from './loot.js'; import { loadCarModels, createCars } from './cars.js'; import { loadZombieModels, createZombies } from './zombies.js';
const W = buildTown(scene, { hooks: [addGas, addLoot] });
const [cm, zm] = await Promise.all([loadCarModels(), loadZombieModels()]);
const cars = createCars({ scene, W, models: cm, onCrash: (car, speed) => {/* hurt driver? sfx */} });
const Z = createZombies({ scene, W, camera, getPlayers: () => [{ x, z, ry, drv, crouch }, ...remote], onHitPlayer: (dmg, zx, zz, idx) => hurt(dmg), models: zm });
// per frame: cars.update(dt, ctl); driven car -> Z.runOver(cars.byId[id]); melee -> Z.killNear(x,z,reach,dmg); Z.update(dt); updateLoot(W, dt);
// E near a car: cars.enter / breakIn / exit; E near a pump: refuelCar / fillCan; players[0] pos = car pos while driving.
```
Notes: zombies are simulated per client (no net sync yet); `getPlayers()[0]` must be the local player (nav flow field targets it). Audio hooks: `createZombies({onEvent})` fires `'notice'` and `'kill'`.
- [x] step 2: town.js assembly (renderer, HUD, input, camera, interactions: doors/loot/cars/shop, net evt), ui.js, cars.js draft; entry.js now enters the town. Smoke proof docs/mp-town-proof/smoke_start.png (844x390)
- [x] step 3: tested in 844x390 headless: house doorway + shop door purchase + door open, interior (roof lifts), loot panel, car enter/drive/fuel gauge/out of fuel/refuel. Proofs docs/mp-town-proof/{house,loot,car}_*.png (headless software GL runs ~2 fps, so holds/timers are scaled in tests)

## Integration status (town worker, final pass)
- [x] Merged `feat/mp-town-props` (637258e) and wired it in `town.js`: `addGas`+`addLoot` as build hooks, `gasActions` (on foot and while in the car), `createZombies` (bodies from `BODIES`, `onHitPlayer`, `onEvent` -> story-game AudioSys groan/squelch, door and swing sounds), `createCars` (sets `W.cars`/`W.carPush`), `updateLoot`. Free fuel at the pumps (`gas.PRICE = 0`).
- [x] Perf: zombie skinned meshes are frustum-culled, shadows only within 22 m, corpses hidden past 45 m. Still heavy in the worst spot (spawn street with bodies: ~750k tris headless before cull tuning; see flaws).
- [x] Kenney car tint made stronger (palette multiply); cars show red/green/blue/dark variants.
- [x] Docs: `docs/multiplayer.md` map line updated (25 houses -> 50 houses + 50 house items; doors are a shop item).
- Proofs (844x390): `docs/mp-town-proof/` zombie_*.png (notice, chase, melee kill, bodies stay), place_*.png (store, gas forecourt/kiosk, pump refuel, streets), sync_*.png + log (two clients: door install/open, loot, car), house_*.png (retaken), cars_colors.png.
- Measured: wiped all zombies -> 3 spawned back at road ends in 45 s (headless runs ~0.5x game speed); 9 edge spawns checked, 0 on-screen/inside fog (no pop-in).
- Still owed: 50 houses (grow `CFG`) + 50 house customization items; zombies are simulated per client (not synced); no sound for car engine/pumps.

## Round 3 (controls + perf hand-off)
- Controls/HUD: MP town now uses the story v1.9.7 DOM HUD (`#hud`, `#touch`, `#drive`) and the story `Input` class (reuses `game.input` if the story game is loaded, else a standalone Input on a shim). Extra round buttons Bag / Shop / Exit in `#hudr2` under the story top-right buttons. Mapping: stick, FIRE=hit, RUN, CRCH, JUMP, ROLL, hand=use, ⟳=alt action, swap=cycle melee, eye=first person, AIM=zoom, pause=MP pause panel. Test: `tools/mp/town_ctl.mjs`, `town_hud.mjs`.
- Perf hand-off (to feat/mp-town-perf): already in tree and NOT re-measured: `src/mp/town/lod.js` (decimated zombie/corpse LOD), chunked cheaper trees w/o shadows (map.js), container-lid and car distance gating, fewer bodies near spawn. Last measured before these: ~404 calls / 554k tris (probe), 391 / 755k (smoke). Probes: tools/mp/perf_probe*.mjs, tri_probe*.mjs.
- Camera collision is implemented in town.js (untested) – feat/mp-town-fix owns testing.

## Round 4: perf done on feat/mp-town (renderer.info incl. shadow pass, 844x390, headless)
Before (start street): 404 calls / 554k tris (probe), 391 / 755k (smoke).
After: start street 124 calls / 144k tris (`docs/mp-town-final/start_street.png`, `tools/mp/town_final2.mjs`); `tools/mp/perf_spots.mjs`: spawn 106, crossing 115, gas station 167 (worst), east end 68, west 113, north street 123 calls; 116k–160k tris everywhere.
What did it: decimated zombie/corpse LOD (lod.js), tree chunks w/o shadows, container-lid + prop-group distance gating (small props 30 m, buildings' detail 36 m), cars: blob shadow instead of 10 shadow-casting meshes, wheels/lights/emblems hidden beyond 30 m, cars culled beyond 62 m, zombies/bodies culled beyond 64/48 m, zombie target 14->12, fewer bodies near spawn.
Known: gas station ~167 calls (pumps/special buildings), avatar is 63k tris (not decimated), car shadows are blobs, merged-statics instancing of building detail not done.
Merged feat/mp-town-fix c43b28d (camera spring arm, double-sided pole sign). Store front sign/windows and human victim bodies still pending from that helper.
## Fix helper (branch `feat/mp-town-fix`, /workspace/atqtown3) — camera, signs, store front, bodies, run-over
Based on `feat/mp-town` a091c98. New files: `src/mp/town/camcol.js`, `src/mp/town/storefront.js`. Edited: `gas.js` (pole sign + one `addStorefront` call), `zombies.js` (body looks), `town.js` (one import + the camera-collision lines only). Proofs: `docs/mp-fix-proof/`, scripts: `tools/mpfix/` (`lib.mjs` has a `freecam` helper; run vite on :5230).
- [x] **Camera**: tested the a091c98 collision. Cars were two circles (gap between them and thin sides) and anything above 2.7 m was ignored, so the camera could end up in/over the middle of a truck or inside the tall canopy pillars/sign pole. Now `armSolve()` in camcollide: car = real oriented box (+ margin), tall thin props (pillars, poles) are tall, walls up to 3.2 m; if the arm is blocked it first TILTS UP over the car/low wall, then shortens. Own car still ignored. Proof `cam_before_endmid_off.png` vs `cam_after_endmid_off.png`, `cam_proof_truck_side.png`, `cam_proof_wall_kiosk.png`, `cam_proof_pillar.png`.
- [x] **KL FUEL pole sign**: was one DoubleSide plane (mirrored from behind). Now two single-sided faces back to back on a slab, text measured to fit (the old text clipped "GAS · SNACKS"). `sign_road_side.png`, `sign_lot_side.png`, `sign_both_sides_pair.png`.
- [x] **Store front**: lit "KL MART" sign band, lit windows (shelves, fridge, OPEN sign), light teal glass door with push bar, soft light spill. Unlit/emissive meshes only (no new scene lights). `store_front_close.png`, `store_front_wide.png`.
- [x] **Bodies**: pre-placed `k:'h'` bodies already used the genm/genf human rigs; made it explicit and deterministic (fixed seed per body, never zombie rig or skin, `victim` flag, less blood). `body_human_closeup.png`, `bodies_*_sheet.png`.
- [x] **Run-over**: car through 3 idle zombies on the main street: all 3 killed, thrown over the hood, bodies stay, car slowed a little and lost ~2 hp. `runover_after_*.png`. (An earlier run hit the parked SUV c2 in the lane, not a bug.)
- Known: with a wall right behind you, the camera comes in very close to the player (min 0.7 m).

## Round 5: solo + online
- Solo works from the live menu (title -> "Multiplayer (Beta)" -> creator -> town); verified against the production build served statically (`docs/mp-town-final/prod_build_start.png`).
- Online: Supabase restored (free plan), migrations applied, Realtime broadcast transport with solo fallback, 2 clients in separate browser contexts see each other (`docs/mp-town-final/online_A.png`, `tools/mp/town_online.mjs` with TWO=1). Setup/TODO for Keem: docs/mp-online-setup.md.
- Perf at the final merge: spawn ~100 calls/139k tris, gas station ~175 (KL MART added).

---

## v1.9.18 release (multiplayer live, guests only)
- Merged `feat/mp-town` into main (only conflict: PROGRESS.md, both sections kept; v1.9.17 first-person + v1.9.16 gore/town NPC code untouched). Bumped to 1.9.18 (versionCode 46).
- Google sign-in not configured: the pause panel shows "Guest · Google sign-in coming soon" (button only appears once the provider is enabled in Supabase). No Keem character option exists in the creator yet, so guests cannot pick it (admin-only picker still to do).
- Release: https://github.com/lonekeem/lonekeem-studios/releases/tag/v1.9.18-debug (debug APK + AAB, built locally with gradle assembleDebug bundleDebug like earlier releases). Pages deploy run 44484296210 succeeded.
- Live check (`tools/live_check.mjs`, headless Chrome on the live URL): story New Game starts, first-person has 0 visible player meshes, near 0.06; Title > Multiplayer (Beta) > creator > Save & enter > town; two guest sessions (GuestA/GuestB) see each other, positions sync. Frames in `docs/live-1918/`.
- Known issues: zombies are not synced between players; Google sign-in + saving characters/wallets/houses to accounts not done; "Original Keem" picker not done; store interior is dark brick; remote name tags float at hip height; favicon 404 in console; the shared room can hold stray sessions (a leftover client showed once as a 3rd player).

---

## mp controls/chars/sound pass (branch feat/mp-controls-chars, NOT released)
- Controls: multiplayer on-foot + car now use the same `src/game/pctl.js` (stepMove/startRoll/startJump/stepVehicle) as story. Car steering fixed (was reversed); holding BRAKE (REV) from a stop reverses (`tools/mp/t_reverse.mjs`). Animations: story clips retargeted onto the MP avatar (`src/mp/motion.js`, `attachRig` target mode). Smoke: idle, Jog 3.1 m/s, Sprint 6.2, Roll .45 s, Jump (`tools/mp/t_smoke.mjs`, shots in `docs/mp-fix2/`).
- HUD: minimap redrawn (grass/roads/lots/buildings/cars); button rects equal story's (`t_hud_compare.mjs`, `t_hud_mp.mjs`).
- Store moved off road/sidewalk (z -24..-12 -> -17..-5); overlap check 0 building/lot overlaps (`tools/mp/overlap_check.mjs`).
- Corpses: settle onto the ground after the death clip; bodies persist then fade.
- Sound: story AudioSys reused in MP (footsteps by surface, hurt, pickup, door, crash, engine/tires). `noKeem` flag blocks all Keem voice/breath/shout for non-Keem characters (`t_audio_fps.mjs`: 0 Keem events).
- Keem character: 'Play as Keem' in the creator only when role is admin; uses story Keem Char (voice, anims, look). Admin email lillykemoy1@gmail.com added to `atq_mp.admin_emails` (migration `20261119_mp_admin_keem.sql`, applied). Google OAuth still not configured.
- Faces: added nose + eyelashes (`src/mp/facepart.js`). Still rough: hairline jagged, head shape not yet Bitmoji-like.
- FPS can't be measured here (software GL runs ~0.7 fps headless), so no FPS claim.

## mp controls checklist + guns + second-player view (feat/mp-controls-chars, not released)
- Control checklist run against the MP town (`tools/mp/t_ctl.mjs` keys/touch, `t_ctl2.mjs` touch buttons/interact/car; logs `docs/mp-fix2/ctl/controls_part*.log`, screenshots beside them). PASS: move, sprint, look (swipe), first/third person (V and 👁), crouch (key + CRCH), roll, jump, RUN toggle, HIT with fists and bat, swap (Q and ⇄), pistol equip/aim/fire/reload (key + buttons), heal (H), grenade (G and 💣), USE at door, USE on loot container, pause/bag/shop buttons, enter car (smash window first), gas, steer left/right, brake, reverse from a stop, exit car.
- Not in MP: flashlight (story's torch is always-on at night, no button; MP town is daytime), other story guns (only pistol + shotgun are lootable; no SMG/rifle/etc.), skip-dialogue (no dialogue), armory shop for guns (MP shop is house upgrades only).
- New: story guns (9mm pistol start kit 12+24, shotgun, ammo loot), hitscan vs zombies, grenades (story throw/fuse/fireball numbers), H heal, bat/pan shown in hand, remote players show held weapon + gun idle pose + sword swing, shot/explosion events heard by other players.
- Fixed: late joiner never saw the earlier player (hello arrived before the town loaded and was never replayed) -> `net.js` p.ann replay.
- Survivors: corpse/zombie vanish distance raised to 100-104 m (fog ~93-99% there) -> 10/11 visibility changes at fog>=0.92 (`t_popin.mjs`); fresh pistol kills settle on the road (`t_corpse2.mjs`); story survivors body persists, `tools/proof_survivors_shots.mjs`.

## mp bat / explosion / all story guns (feat/mp-controls-chars, not released)
- Bat/pan mount: grip auto-fitted to the avatar's right fist (`fitGrip`), handle across the fist; proofs `docs/mp-fix3/bat/` (own view), `docs/mp-fix3/two/` (other player's view, rest + swing).
- Grenade explosion: white screen flash (scaled by distance), orange fireball + core sprites, point light, flame sprites, delayed dark smoke, camera shake. Frames `docs/mp-fix3/boom/sheet_f.png`.
- Guns: all story hit-scan guns are lootable (revolver, SMG, rifle, SAW, lever, auto-12, hand cannon, harpoon, minigun, crossbow, flamer, M32 launcher, sniper) with story damage/rate/mag/reload/spread/range/pellets and story models; new ammo items (rifle, bolt, fuel, 40mm). Auto weapons fire while FIRE is held; sniper zooms on AIM; flamer streams fire sprites; launcher explodes at the impact point. 6 'Gun case' loot spots (`la1..la6`) + small chance in bedrooms/stores/duffels. `tools/mp/t_guns.mjs` -> `docs/mp-fix3/guns/` (model in hand sheets, per-gun damage = story dmg x pellets hit, mag/ammo accounting, auto-fire rounds/s).
- Not exact vs story: flamer has no burn-over-time, harpoon/crossbow don't pin, launcher is instant hit (no flying shell); shot events to other players are throttled to ~9/s for auto guns.
- Flashlight button: SKIPPED. The MP town is always daytime (`setMood('day')`, no day/night code under src/mp), so there's nothing dark to light.

## mp live-video fixes + Google sign-in (feat/mp-controls-chars, not released)
- (a) A-pose / gliding: `tools/mp/t_anim.mjs` (real touch events via CDP on #stickBase, 2 clients, own + remote): idle arms down (15 deg), walk/run loops with feet moving (footZ sd .18/.34), remote sees them, release -> idle. Zombie hit -> own `Hit_Chest` flinch + short stun (new; synced to remote via flag bit 32), locomotion resumes. Proof `docs/mp-fix3/anim/`. Not testable here: a real iPhone.
- (b) House in road: roads/lots are a fixed seeded layout (CFG.ZR/XR, seeds 4242/77), nothing randomised per session. `tools/mp/road_scan.mjs` scans every vertex (merged + instanced meshes) >0.9 m high against the roadway: only a pole-sign bracket 0.3 m over the edge, tree canopies, and a dumpster corner 0.1 m in. No house/store. Top-down: `docs/mp-fix3/town_topdown_*.png`. Could not identify a specific house in the live video; in the live build the only building on a road was the store (fixed earlier).
- (c) Truck backwards: no NPC-driven vehicles exist in MP. All 6 car models face their direction of travel; 2-player truck test (`t_two_car.mjs`): other player's view moves nose-first forward (+45 m along facing) and backwards on reverse (-17 m).
- (d) iOS audio: MP reuses the already-unlocked title AudioContext (`__atq.audio`), `AudioSys.unlock()` resumes + plays a silent buffer on touchend/click/keydown/pointerup/visibility (also from 'interrupted'), sets `navigator.audioSession.type='playback'` (ignores the silent switch, MP only). `t_ios_audio.mjs`: strict autoplay policy, touch only -> running; forced suspend -> next touch resumes. Not tested on real iOS Safari.
- Google sign-in: provider confirmed enabled (authorize -> accounts.google.com with the project's client id). Multiplayer creator has an account chip: Guest + 'Sign in with Google' (redirectTo = current page), or name + 'Sign out'; admin role (mp_my_role, lillykemoy1@gmail.com) shows 'Play as Keem' (story Keem, voice not blocked). After the Google redirect the MP menu reopens itself. Guest play unchanged. `t_signin.mjs` -> `docs/mp-fix3/signin/` (states faked with a localhost-only hook; real Google login not done headless).

## v1.9.19 release (chapters 12 + 13 live)
- Merged `feat/chapters-12-13` (includes `feat/chapters-base`) into main; only conflict was the title-screen footer in index.html (kept `id="foot"` + Multiplayer (Beta)). Multiplayer, first-person, gore, town NPC code untouched (src/mp has no diff).
- Version 1.9.19 (versionCode 47). Release https://github.com/lonekeem/lonekeem-studios/releases/tag/v1.9.19-debug (debug APK + AAB built locally with gradle, like earlier releases; there is no release workflow, only the Pages deploy).
- Live check (`tools/live_check_1919.mjs`, `tools/live_check.mjs` MODE=mp): New Game, ch11 end card -> Continue to Chapter 12 -> step 55, checkpoints 55-64 load with voice mp3s 200, ch13 end card "To be continued", Multiplayer (Beta) two guests see each other. Sheets in `docs/live-1919/`. Only console error: favicon 404 (known).

## v1.9.20 release (multiplayer upgrade live)
- Merged origin/main (v1.9.19; only conflicts PROGRESS.md and the `stepMove` block in game.js — kept story's new `slowMul` by passing `slow` into `pctl.stepMove`) + feat/mp-chars-v2 (d63218d) + feat/mp-controls-chars. Version 1.9.20 (versionCode 48): package.json, main.js + index.html footer, build.gradle, README.
- `vite build` OK. Smoke on the built site (`tools/smoke_v1920.mjs`, proofs `docs/v1920-smoke/`): story ch1 loads, Google sign-in shows in MP menu, creator spins 4 angles, MP town with the new character, pistol fires (12 -> 11), car forward (+8.6 m) and reverse (-5.3 m), 0 page errors.
- Mission-glow branch is NOT included (still being built).

## v1.9.21 release (mission glow live)
- feat/mission-glow rebased on main v1.9.20, fast-forwarded. Central `src/game/glow.js`; proofs `docs/mission-glow/`, live proofs `/workspace/live1921/`.

- Released: https://github.com/lonekeem/lonekeem-studios/releases/tag/v1.9.21-debug (APK+AAB built locally, JAVA_HOME=/home/box/jdk21). Live proofs /workspace/live1921/.

## v1.9.22 release (mp hair + respawn + zombie heads live)
- Merged feat/mp-hair (db81db7), feat/mp-respawn (634d159), feat/mp-zombies (1891b2d). feat/mp-aim NOT included.

## v1.9.24 studio ident (Dream Jar video removed)

- Removed the portrait Dream Jar intro video from the game (it pillarboxed and looked small).
- New 7s skippable full-screen Lone Keem Studios title card in the game's style, with an ElevenLabs Music v2.5 cinematic ident and a short deep voiceover ("Lone Keem Studios") timed to the hit.

## v1.9.23 polish (intro, score, loading, cover)

- Replaced the 4.2s text studio card with the shared Lone Keem Studios intro (compressed Dream Jar ident, skippable) and a 10s instrumental sting.
- Looping menu theme on the title screen and a looping loading cue, both on the Music & ambience slider, started from the first user gesture.
- Loading overlay matches the approved mockup (chapter title, progress, rotating control tips and quotes) for story chapter loads and multiplayer town loads.
- Store cover used as the title background, Android splash, and `og:image`.


# v1.9.140 — Survival load crash, High/Medium stay stable (versionCode 168)

Keem was still kicked out of Survival on 1.9.139, including during the loading screen on his Samsung APK (bar filled, reset, ~25s, then the logo intro played again) and on iPhone High, both within a few seconds of starting and after a long run. He asked that the game never kick people out, and that he be able to keep playing on High or Medium.

Survival now builds only its own town (chapter 3–11 maps and the far corridor stay unloaded until that chapter starts, and they are fully disposed when you leave). Shader warmup on phones compiles a couple of start-view frames instead of `compileAsync` on the whole scene, and phones skip the extra-rig prewarm that sat on the loading bar. The loading bar no longer jumps from 100% back to 0 when `load()` hands off to `loadStep`. Dead bodies stay about 20 seconds, then sink and fade over ~2.5s (the phone cap of 8 is a backstop and also fades, it does not pop). Bone textures and dropped loot meshes are disposed. A local Survival checkpoint saves wave, score, cash and loadout at the start of each wave (cloud too if signed in) and offers "Resume Survival from wave N"; the leaderboard only counts waves actually cleared this session. Android `MainActivity` handles `onRenderProcessGone` by recreating the WebView instead of finishing the app. A memory watchdog watches `renderer.info` and frame time (and `performance.memory` on Android, where the limit is real); it can unload far maps and slightly trim rain / pixel ratio, but it does not change or persist the chosen High or Medium tier. High and Medium also keep a sharp pixel-ratio floor so a slow stretch cannot make them look like Low.

20-wave Survival soaks in Playwright (iPhone 14 and Pixel 7, High and Medium) stayed on the chosen tier. After wave 2, renderer geometries and textures were flat through wave 20 (iPhone High: 1444 geos / 239 textures, pr floored at 1.0625, still labeled High; iPhone Medium: 1221 / 237, pr floored at 1.0; Pixel 7 High: 1436 / 239; Pixel 7 Medium: 1203 / 237). v1.9.139 iPhone High over 10 waves had climbed 1424 → 1772 geos and 317 → 744 textures. Chapter zones were empty during Survival and rebuilt for chapter 5, then dropped again. First Survival load in this SwiftShader emulation is still ~22s (world + chapter load together); it is no longer building every story map. Measured in Playwright Chrome, not on Keem's real iPhone or Samsung. A limited-RAM Android emulator soak was not run.

# v1.9.139 — Survival memory leak on iPhone High, crash breadcrumbs (versionCode 167)

Keem was kicked out of Survival on iPhone High (Safari / home-screen web app). A long Survival run leaked every corpse: at the start of each wave, dead zombies were removed from the scene but their unique hair/face geometries, body materials and mixers were never disposed. In iPhone-14 High emulation (before the fix), renderer geometries went 1417 → 2412, textures 317 → 736, and Chrome JS heap 549 MB → 1.14 GB after 10 waves (wave sizes 8, 11, … 35). iOS kills tabs around 1–1.5 GB including GPU, so that climb would jet-sam the real phone. After the fix, the same 10-wave run stayed at 8 corpses, geometries 1424 → 1772, and heap 443 MB → 592 MB. Textures still climb (317 → 744) and unused chapter 3–11 maps still sit in memory (~5900 geometries); those remain a risk on a real iPhone. The wave-start path now calls `retireZ` (mixer uncache + disposeTree). Phones also cap 10 live zombies and 8 corpses (older ones disposed after 8s). Decal planes share one geometry (64 on phones). iPhone High quietly uses Medium-level memory (DPR 1.25, 512 shadow maps, tighter rain / maxZ) while still being labeled High; world meshes and zombies no longer cast shadows on iOS (the player and partners still can). A lightweight anonymous breadcrumb (mode, wave, heap, renderer.info, quality, platform — no user data) is saved to localStorage and uploaded via `public.atq_crash_crumb` into `atq_mp.crash_crumbs` on the next launch (insert-only RLS; the atq_mp table is not exposed on the Data API). WebGL context-loss already recovers in place and now writes a crumb too.

Measured in Playwright Chrome (SwiftShader), not on Keem's real iPhone or Samsung. Chrome heap is not Safari GPU memory; the geometry/texture counts are the reliable leak signal.

# v1.9.138 — Logo ident back to 16:9 with black side bars (versionCode 166)

Keem preferred the v1.9.136 letterboxed look over the 1920×720 blurred-side ident from v1.9.137. The app-open ident is the original 1280×720 video again, shown with `object-fit: contain` on a black full-viewport `#studio` (`100vw` / `100dvh`). The sides are plain black bars, not a blurred picture. The still-splash fallback also uses `contain` (not cover). All other v1.9.137 fixes stay: ident-time no longer counts as a failed launch, the graphics toast waits for the title menu, a false Low is restored, phone DPR/shadow/post caps, one-tier step-down, and the Android audio resume fixes.

# v1.9.137 — Full-screen logo ident, ident false-trip graphics restore, and safer phone resolution (versionCode 165)

The logo ident is a 1920×720 (2.67:1) H.264 video with the approved 16:9 picture centered and blurred sides, shown with `object-fit: cover` on a full-viewport `#studio` (`100vw` / `100dvh`). On a 19.5:9 phone it fills the screen edge to edge without cropping the logo or the splash characters. Skip and "Tap for sound" stay in the safe-area insets. The dark rounded pill with the orange icon on the left of Keem's v1.9.136 screenshot is a Samsung Edge panel handle, not a game HUD.

The "did not finish opening / Using Low" toast was a false crash-loop trip: `applyQualBoot` marked a launch flag before the renderer started, so time in the ident (or closing during it) looked like a failed launch and could step graphics down to Low. The flag is now set only when WebGL actually starts (`renderer: 1`). Closing during the ident no longer counts as a crash. The toast is deferred until the ident is gone. A one-time restore puts a false Low back to Medium (or the last saved pre-crash tier).

Phone graphics: picking High no longer uses a desktop-sized framebuffer. Per-tier DPR caps (Low 1.0, Medium 1.25, High/Ultra 1.5) are applied to the real `_pr` (the old prCap cap was ignored). Phone tiers disable post/MSAA/AO, and shadow maps stay at 512 (Low/Medium) or 1024 (High). A failed launch steps down one tier (Ultra→High→Medium→Low), not straight to Low, and stable boots are remembered as OK tiers. Quality still updates live when possible (old render targets are disposed). Heap was measured in Pixel 7 and iPhone Playwright emulation (Chrome heap, not a real Safari/Samsung WebView).

# v1.9.136 — Animated Lone Keem Studios app-open logo ident, and Android sound (versionCode 164)

The app-open ident is now the approved animated Lone Keem Studios logo video (`public/video/atq-studio-ident.mp4`, about 1.0 MB, 1280×720 H.264 + AAC, with a poster frame). It plays on every normal app open after the age/agreement gate, is tap-to-skip, and already contains the approved sting so the ident cannot double up. The video resolves the logo on the ~4.1s hit, then crossfades into the approved opening splash and goes to the title menu. On iOS Safari and the home-screen web app it is `playsinline`, with muted autoplay plus tap-for-sound; if the video cannot start, the still splash and sting play instead so launch is never blocked. Watch Intro in Settings is still the backstory video. `?nostudio=1` skips the logo ident. The Chapter 1 cutscene is unchanged (Chapter 1 only). The purple Dream Jar intro is not used.

Android "a lot of it doesn't have sound" (same release). Game audio is WebAudio mp3 (SFX, voices, music); the ident and backstory use HTML video with AAC. Formats were not the problem — Android WebView decodes both. What was broken: (1) Android WebView requires a user gesture for media by default; MainActivity now sets `mediaPlaybackRequiresUserGesture` false. (2) A `blur` while the page was still visible (orientation lock, status bar, splash hide) called `leaveApp()` → `suspendAll()`, and `unlockAudio()` then ignored every later tap because `_bgSuspended` stayed true. Blur now only leaves the app when `document.hidden`. (3) Coming back only called `resumeAll()` on some menu states, and skipped it entirely in Free Roam town, so a stuck mute never cleared. Return now always `resumeAll()` when visible, including town. (4) `resumeAll()` only woke an AudioContext in state `suspended` (Android can leave it `interrupted`) and restored HTML media muted=false but left `volume` at 0 after `_silenceMedia`. It now resumes any non-running context, kicks a one-sample buffer, restores volume, and a visible tap recovers a stale suspend. iOS-only `navigator.audioSession` is unchanged (no-op on Android). Verified in Pixel 7 Playwright with play-call and AudioContext logs (menu, sting/ident, SFX, voice, hide/show resume). Not tested on a real Samsung.

# v1.9.135 — Approved Lone Keem Studios app-open sting (versionCode 163)

The app-open ident is now the approved mix: the original "Lone Keem Studios" voice from `public/music/atq-studio-intro.mp3` over a new ElevenLabs Music v2.5 cinematic bed, saved as `public/music/atq-studio-sting.mp3`. The original ident files stay in the repo. The rejected Atlas-voiced take is not shipped. iOS first-tap fallback is kept: if the AudioContext is still suspended when the studio screen starts, the ident plays on the next unlock tap. The studio screen is held for 8 seconds so the ~7.6s sting can finish. The animated logo intro shipped in v1.9.136.

# v1.9.134 — Chapter 1 opening cutscene and opening splash (versionCode 162)

The studio ident opening picture is the approved 1920×1080 splash, made from the official title art (Keem, Dad, Nia, and Biscuit). It shows on the web studio screen, the title menu, the iOS PWA startup image, and the Android launch/splash screens (letterboxed in portrait, cover in landscape). Launch chrome uses the game green-black `#050b08` instead of the old purple bar. Through v1.9.134 the app-open sting stayed the original `atq-studio-intro.mp3`. The approved remix shipped in v1.9.135.

The opening cutscene now plays every time Chapter 1 starts from the beginning (New Game, Chapter Select on Chapter 1, or Continue at step 0), and only then — not on app launch, not mid-chapter, and not in other chapters. The loading card hides as soon as the cutscene starts so the 3D scene is visible under the letterbox, and the prologue clock still advances if Web Audio is suspended. Watch Intro is still the backstory video. `?prologue=` still forces the cutscene; `?noprologue=1` skips it for `test:ctl`.

# v1.9.133 — Phone memory reduction (versionCode 161)

The JS heap in town was about 840–880 MB on earlier Vite measurements, and about 880 MB in a fair v1.9.132 baseline (Playwright iPhone UA, Medium, Practice Alone, forced GC). That is enough to get a tab or the Android app killed. This pass cuts what actually holds the heap on phone settings.

Changes: dispose merged town source geometries (`Builder.parts`) after `mergeGeometries`; drop CPU-side texture images and canvases once they are on the GPU (reload from `userData.src` if the WebGL context is restored); skip the story-engine quiet preload on phones and evict a parked Story game when entering town; decode non-core SFX lazily on phones instead of pumping them all at boot; use a 2 m nav grid on phones (1 m still on desktop); cap visible dead zombies at 40 on phones; stream far wilds (ridge, river, cabins, south woods) in only when you walk toward them (`STREAM_R_PHONE` 150 m vs 220 m).

Fair Playwright iPhone / Medium / Practice Alone / GC, not a real phone:

- Title: 149.54 MB → 10.99 MB in the production preview (28.09 MB in Vite dev).
- Town spawn: 879.72 MB → 428.58 MB in the production preview (about 51% less, 451 MB saved).
- By category at town spawn: unique geometry 152.01 → 144.40 MB; CPU-side textures 86.03 → 0.06 MB (canvas textures 25.03 → 0.06); decoded audio 76.84 → 60.86 MB (183 clips still pending, loaded on demand); nav grid 5.22 → 1.30 MB; accounted total 320.10 → 206.63 MB.

The 350 MB town target is not fully reached. The remaining heap is mostly unique town meshes (~144 MB) plus about 222 MB of engine and object-graph memory outside those categories. Far wilds are unloaded at spawn on phones. Trees and many props were already `InstancedMesh`. Vite dev and production town heaps were similar after this pass; the title is much smaller in production.

Proof: tools/proof_133_mem.mjs (Practice Alone only, no real lobby). test:ctl must pass. Simulated iPhone / Pixel, not a real phone.

# v1.9.132 — Cloud-save merge, stale PWA, crash and audio-on-close hotfix (versionCode 160)

Cloud save no longer rewinds. A reinstall with an empty newer local save used to overwrite Chapter progress; `mergeSave` now floors cash, chapter, step, and the further checkpoint from the older copy, and the server `save_guard` (already applied as a function-only migration) floors those fields on future writes. An intentional New Game can still reset with `data.reset=true`. New players are asked to sign in with Google before first play (under-13 stays local-only). Progress, cash, looks, and unlocks flush to the account on checkpoint, pause, and leave. Signing in on another phone with the same account restores the cloud copy.

The Home Screen web app no longer stays on a stale build: the service worker cache is `atq-1.9.132`, HTML and `version.json` are fetched with no-store, and a newer `version.json` unregisters the worker, clears Cache Storage, and reloads once (skipped in the Capacitor APK). If the APK back button is pressed, the app only minimizes — it never calls `exitApp`. WebGL context-loss still recovers, and now mutes audio. Mid-session memory pressure can drop pixel ratio, shadows, and zombie caps, and far wilds zones are disposed (geometries and materials, not just hidden) then rebuilt when you walk back; shared road/water materials are kept. Auto quality on iPhones that hide `deviceMemory` stays at Medium, and phone High is tighter.

Closing or backgrounding the app (visibility hidden, pagehide, freeze, unload, Capacitor pause) immediately mutes the buses, stops wind/menu/engine/voice/loops, pauses media, and suspends the AudioContext. Audio only resumes in the foreground.

Keem's existing cloud row was left untouched (still rev 73, Chapter 5, $4854, 2026-11-24 00:32:00+00). The migration only guards future writes.

Proof: tools/proof_132_cloud.mjs (two simulated devices, mocked Supabase, no real lobby, ALL PASS). tools/proof_132_mem.mjs Practice Alone only: after dispose, far zones are empty and geometry drops (town-spawn 1321 → 1207, south woods 1322 → 1224, back in town 1335 → 1248). JS heap 867.1 → 842.4 MB at spawn, 894.9 → 876.3 MB back in town (Chrome does not report GPU memory). test:ctl passed. Simulated iPhone / Pixel, not a real phone.

Honest limits: the JS heap is still large because the core town stays loaded; zone dispose does not instantly shrink the heap until GC. The APK cannot auto-update from `version.json` — install the new APK. Play after Nov 23, 2026, 7:32 PM ET that only lived on a reinstalled phone is not in the cloud.

# v1.9.131 — Rocky ridges, wilds minimap, enterable cabins, hold waves (versionCode 159)

AQG-71 polish after the v1.9.130 close review of Ridge After Dark. Pine Ridge peaks are displaced rocky hills (jagged silhouette, rock colors, boulders and slope trees) instead of smooth green cones, with a clear valley for the trail and lookout. Far backdrop peaks sit farther north. The lookout is a low wooden deck with a lantern and a readable sign. Hunter cabins are enterable one-room interiors (door gap, wall colliders, table, bed, crate, lamp); cabin walls are double-sided so first-person inside does not see through them, and the cabins zone stays streamed.

The wilds minimap no longer paints solid zone fills over the roads; it draws wild roads and marks (trailhead, lookout, bridge, cabins). The local player's nametag is always hidden, so a close third-person or occluded body no longer leaves a floating name with no character (teammates still see remotes). Hold stages start a wave immediately and can spawn later packs in the forward arc.

The $0 cash on the reviewed 130 lookout-hold screenshot was a test-save artifact (a fresh proof page with no seeded `atq3_save`). Town cash is the shared story/Survival wallet. Proofs seed $1840 and show that same balance in town and on the mission HUD; the ridge reward ($600 + $50 no-down) pays out to $2490.

Proof: tools/proof_131.mjs (14/14) on a simulated iPhone. test:ctl passed. Practice Alone / local only — never the public lobby. Not tested on a real phone.

Honest limits: far backdrop peaks are still somewhat pyramidal; cabin rooms are simple; the "House" prompt can still show while you are inside; the car interior is unchanged. The ElevenLabs-voiced multiplayer story chain is not in this build — it is next (Keem's plan only, no Fal fallback).

# v1.9.130 — Easy, medium, hard and scary co-op missions (versionCode 158)

AQG-71 second increment. Practice Alone and Create Game now group co-op missions by Easy, Medium, Hard and Scary. Four new multi-part jobs use the v1.9.126 wilds: Cabin Check (west cabins, 6 parts), Hold the Bridge (Cedar River, 7 parts, recross twist), South Woods Hunt (8 parts, escort Reed out), and Ridge After Dark (8 parts, night and fog, the trail home is blocked). The older short jobs stay in those same lists. Playable solo or with 1–4 friends. Cash still goes into the shared wallet, with a $50 no-down bonus.

Mission waves can now spawn in the wilds (they were capped to the old town bounds). Escort names are no longer hard-coded to Marcus. A-pillars in the sedan cockpit sit at the screen edges (about 4% and 96% on iPhone landscape) instead of floating inboard.

Proof: tools/proof_130.mjs. Each flagship mission was playtested through every stage on a simulated iPhone (Practice Alone / local only — never the public lobby). Picker checked on iPhone and Pixel. Not tested on a real phone.

Honest limits: cabins are still closed huts you cannot enter; the bridge is a flat deck; mountains are simple hills; Reed can read small in the trees; Ridge After Dark forces midnight and fog, but the fog is soft; hold and kill timers were shortened only in the automated playtest, not in the shipped game. The ElevenLabs-voiced multiplayer story chain is next.

# v1.9.129 — Leaderboard button, Continue checkpoints, smaller steering wheel (versionCode 157)

- Removed the floating "Top Survivors" panel from the title art. A green LEADERBOARD button now sits under Survival and above Settings, and opens the full real-data board. #btnLobby and "Play as Keem" are kept. The stack clears the footer on iPhone landscape.
- Continue now shows for anyone with saved Story progress, including chapter 1 (step 0) once play has started. Quitting, pausing, or backgrounding saves a mid-chapter pose (`save.ck`). Continue resumes at that pose, not the chapter or beat start. Death/retry still uses the beat checkpoint.
- Cause: Continue only appeared when `save.played` or `save.step > 0`, but `checkpoint()` ran late in `loadStep` (after rig waits) and `start()` did not write `played`. Chapter 1 stays on step 0, so a mid-chapter quit left no Continue. Quit also did not snapshot position, and `loadStep` always respawned at `st.cp`.
- Steering wheel is about 63% of the v1.9.127 size and sits lower so the road and cars ahead stay visible. Thin A-pillars at the view edges; the roof bar is gone.
- Proof: tools/proof_129.mjs, tools/test_continue.mjs. Simulated iPhone and Pixel, not a real phone.

# v1.9.128 — iPhone Ultra crash-loop hotfix (versionCode 156)

- Saved Ultra on a phone is migrated to Medium on the next launch (no need to clear data), with a short on-screen notice.
- Ultra is hidden on phones; Auto no longer picks it. High is the top phone setting. If Ultra is still forced, pixel ratio, shadow maps, post/AO, and vegetation are capped so they stay within memory limits.
- Crash-loop protection: a launching flag is set at startup and only cleared after a stable ~20s. A mid-session WebGL context loss is also stored. If the previous launch did not clear the flag, graphics steps down (on phones, Ultra/High → Medium, Medium → Low) and a notice is shown.
- The earlier 2s frame heartbeat was clearing the flag too soon, so an iOS memory kill left Ultra saved and kicked the player out on every reopen.
- Proof: tools/proof_128_qual.mjs + tools/test_auto_quality.mjs (iPhone and Pixel migrate / crash / context-loss paths). Not tested on a real phone.

# v1.9.127 — First-person driving wheel and town camera fix (versionCode 155)

The v1.9.126 town sedan cockpit still left the 3D wheel small, flat, and low between the seats. The wheel is now larger, tilted toward the driver (~22° from vertical), and framed in the lower-middle of the view with the dash visible behind it. Checked up close in the town sedan, pickup (Kenney truck), and box truck, plus the Story truck, on simulated iPhone landscape and Pixel 7.

A leftover inspect hook in town was also treating the photo-mode helper object as a camera frame, which pushed the first-person driving camera forward out of the seat (default 1.2 m at 1.42 m height). That hook now only runs when a proof sets an explicit `dist`. It was a big reason the 126 town wheel looked small and low; Story was never affected. The 2D speed/fuel gauge stays shrunk and to the right of BRAKE in first-person driving. Touch-control layout was not changed. No Fal or Meshy spend. `#btnLobby` and "Play as Keem" are kept. Kemy was not touched.

Honest limits: the wheel and dash are stylized procedural meshes, not a photoreal interior; the 3D cluster is a simple bezel, not detailed gauges; Kenney windows stay painted so the exterior cabin is hidden in first-person driving. Proofs are simulated iPhone landscape and Pixel 7 (SwiftShader), not a real phone. Screenshots in `/workspace/atq-127-proof/`. Easy/medium/hard/scary missions and the voiced story chain are the next increment.

# v1.9.126 — Driving cockpit fix and a bigger Quiet Falls (versionCode 154)

AQG-71 first increment. The v1.9.125 town sedan cockpit left the 3D wheel small and low, with the 2D speed/fuel gauge covering the cluster. The wheel is larger and closer in the lower third of the view, and in first-person driving the 2D gauge shrinks and moves to the right, next to BRAKE (third-person driving is unchanged). Touch-control layout was not changed.

The multiplayer map grows beyond the original 424 × 352 m town to about 800 × 760 m, with zone streaming so far wilderness hides on the phone. New landmarks: Pine Ridge (foothills and mountains north of Main Street), Cedar River and a two-lane bridge east of town, Hunter Cabins on a dirt road to the west, and South Woods to the south. Core lots and existing co-op mission spots stay put. Nav fill is windowed so the bigger grid does not hitch. No Fal or Meshy spend. `#btnLobby` and "Play as Keem" are kept. Kemy was not touched.

Honest limits: mountains are simple cone hills, not sculpted ranges; cabins are closed procedural huts (not enterable yet); the river bridge is a flush deck with rails, not a high arch, and from the deck the water can read as dark side strips (it is clear from the bank). New easy/medium/hard/scary missions and the voiced story chain are not in this build — they are the next increment. Proofs are simulated iPhone landscape and Pixel 7 (SwiftShader), not a real phone. Screenshots in `/workspace/atq-map71-proof/`.

# v1.9.125 — First-person viewmodel, driving cockpit, higher-detail weapons (versionCode 153)

AQG-70. Keem chose to keep the v1.9.124 Kenney cars (no Meshy). First-person walking now has a proper viewmodel: arms, sleeves, and the held weapon, with the body hidden, a nearer clip plane, wall-pull so the gun does not clip into walls, and a 75° FP FOV (68° in the cockpit; third-person stays 62°). First-person driving puts you in a cockpit with a dashboard and a 3-spoke steering wheel that turns with steer input, for the Kenney cars and trucks. Kenney windows are painted, not see-through, so the exterior cabin is hidden while the cockpit is on and a custom dash, hood, and A-pillars are shown. Weapons use higher-detail original procedural meshes (slides, serrations, triggers, rails, muzzle brakes, wood furniture) with no brand logos — no third-party gun pack and no Fal or Meshy spend. Shared in Story, Survival, and multiplayer town. The flashlight origin was moved ahead of the viewmodel so it does not blow out the gun at night. `#btnLobby` and "Play as Keem" are kept. Touch-control layout was not changed. Kemy was not touched.

Honest limits: weapons are still stylized and boxy, not photoreal; fists are blocky palms; in the town sedan the 3D wheel can sit small and low, and the existing 2D speed/fuel gauge covers the cluster; Kenney interiors stay unused because the windows are painted. Proofs are simulated iPhone landscape and Pixel 7 (SwiftShader), not a real phone. Screenshots in `/workspace/atq-fp-proof/`.

# v1.9.124 — Kenney Car Kit vehicles (versionCode 152)

Redo of AQG-69 after v1.9.123. Up close, the procedural sedan still read as a 1930s box: tall flat cabin, slab door, and rims that were dark discs. Vehicles in Story, Survival, and multiplayer now use Kenney Car Kit 3.1 GLBs (CC0 1.0; official pack SHA-256 fac7dacac5c7874348cf19729af3ef205f3d366493edaf0a827d93f4fdf3d0c4, downloaded from the OpenGameArt mirror after kenney.nl returned 403). Recolored to the game palette. Custom 5-spoke rims replace Kenney's disc wheels. Semi uses the Kenney delivery-flat tractor plus an original trailer; military uses delivery-flat plus an original canvas cover. Night headlights still glow. Sources and licenses are in CREDITS.md and public/models/cars/KENNEY_LICENSE.txt. No brand logos. No Fal or Meshy spend.

Compared at the same angles, the new sedan is clearly a modern cartoon car (sloped windshield, visible spokes) versus the 123 box. Medium on a software renderer: p50 16.7 ms / p95 16.8 ms (123 was p50 16.6 ms), 402 draw calls, ~1.28M tris in an all-cars-visible town sample. Cars folder is 2.2 MB. `#btnLobby` and "Play as Keem" are kept. Touch-control layout was not changed. Kemy was not touched.

Honest limits: windows stay Kenney-painted, not see-through, so interiors are barely visible; the sports hatch can look patchy/two-tone from paint-atlas splitting; semi and military cabs can keep an orange hood leftover; the semi trailer is a simple box (Kenney has no tractor-trailer); military is a canvas flatbed, not a sourced 6-wheel army truck; added bumper lens boxes can read as a gray can on the nose. Proofs are simulated iPhone landscape and Pixel 7 (SwiftShader), not a real phone.

# v1.9.123 — Cars that look like cars (versionCode 151)

Redo of AQG-69 after v1.9.122. The last pass still looked like faceted slabs with hidden wheels and a huge KL hood badge. Vehicles in Story, Survival, and multiplayer now use a rebuilt procedural kit: the body sits above the tires, with arched fenders, so wheels and multi-spoke rims stay visible. Hoods, roofs, and bumpers are rounded (beveled extrusions), glass is tinted, interiors are visible through the windows, headlights and taillights have distinct shapes and glow at night (parking glow when parked, bright beams when the engine is running), plus chrome trim, door handles, and mirrors. The big KL hood emblem is gone; at most a tiny grille badge remains. Types: sedan, SUV, luxury SUV, hatchback, van, pickup, police, taxi, ambulance, box truck, semi, and military truck. No brand logos. Shared materials, merged meshes, LODs, try/catch.

Medium on a software renderer: p50 16.6 ms (same as v1.9.122's 16.7 ms), ~392 draw calls, ~1.26M tris. The town minimap was blank in some earlier day screenshots because it painted only after the first 0.12 s; it now draws once on enter so it is not a leftover empty circle. `#btnLobby` and "Play as Keem" are kept. Touch-control layout was not changed. Kemy was not touched.

Proof: `tools/proof_123_studio.mjs`, `proof_123_ingame.mjs`, `proof_123_modes.mjs` on iPhone landscape and in Story / Survival (SwiftShader, not a real phone). Before/after at the same angles: `123-compare-sedan-day.png`, `123-compare-pickup-night.png`, `123-compare-semi-day.png`. Screenshots in `/workspace/atq-car-proof/`. `npm run test:ctl` must pass before this ships. Not tested on a real phone.

# v1.9.122 — Name tags above hats, full vehicle makeover (versionCode 150)

AQG-69. Multiplayer name tags sit above hats and hair (height is taken from the avatar bounds, plus a small screen-space lift) so they no longer cover a cap, beanie, or tall hair. `#btnLobby` and "Play as Keem" are kept. Touch-control layout was not changed. Kemy was not touched.

Parked and driveable cars in Story, Survival, and multiplayer now use a shared procedural kit (`src/mp/town/carKit.js`) instead of the old blocky Kenney bodies: rounded extruded silhouettes, see-through windows, a simple interior (seats, dashboard, steering wheel), rims in visible wheel positions, bumpers, mirrors, a grille, and the KL emblem (no brand logos). Headlights and taillights glow when the engine is running, brighter at night. Types: sedan, SUV, luxury SUV, hatchback, van, pickup, police, taxi, ambulance, plus a box truck, a semi, and a military truck. Shared materials, merged meshes, quality LODs, and try/catch. Medium frame times on a software renderer stayed at p50 16.7 ms / p95 ~33 ms. Debris still uses the existing pieces.

Proof: `tools/proof_122_cars.mjs` / `proof_122_retake.mjs` / `proof_122_long.mjs` on iPhone landscape and Pixel 7 (SwiftShader, not a real phone). Close-ups in day and night, interiors through glass, name tag above a beanie, and the new truck types. Screenshots in `/workspace/atq-car-proof/`. `npm run test:ctl` must pass before this ships. Not tested on a real phone.

# v1.9.121 — Lone Keem full multiplayer creator (versionCode 149)

AQG-67. "Play as Keem" still uses the exact v1.9.70 `skin.keem_story` baked mesh by default (cap, glasses, beard, varsity, cargo, shoes). Once you change hair, take the hat off or swap it, change clothes, earrings, or face options, Lone Keem switches to a modular Avatar so those are real swaps, not tints. Hair styles and colors, brows and face options, shirts/jackets/pants/shoes, earrings and accessories (earrings hide when hair covers the ears; the hijab stays hidden), and a removable hat with several hat choices including a backwards cap matching the original look. The default stays the v1.9.70 look; Story mode's Keem is unchanged. The same saved customization applies in Survival when you pick Play as Keem (the picker subtitle says "Your look" once a custom look is saved, otherwise "Story look"). `#btnLobby` and "Play as Keem" are kept. Touch-control layout was not changed. Kemy was not touched.

Look is saved at `atq.mp.keemLook`. Reset to original clears it and returns to the baked story mesh. Custom looks keep `exclusive: skin.keem_story` so voice and identity stay Lone Keem.

Proof: `tools/proof_121_keem.mjs`, `tools/proof_121_keem_close.mjs`, `tools/proof_121_peer.mjs`, and `tools/proof_121_surv.mjs` on iPhone landscape and Pixel 7 (SwiftShader, not a real phone). Default town mesh is the story Keem; creator opens with Hair/Face/Clothes/Accessories and Reset to original; close-ups of no-hat hair, beanie, flat cap, hoop earrings shown on short hair and hidden under long hair, and a real clothes swap; custom look persisted after reload; Story mode stayed canon Keem; a second tab in a private `test-keem-121-*` room (BroadcastChannel, never the real lobby) saw Lone Keem with a mohawk and bomber jacket; Survival Play as Keem wore the saved messy hair / zip jacket look (`121-iphone-survival-custom.png`). `npm run test:ctl` passed against `http://127.0.0.1:4183/?step=0&god`. Screenshots in `/workspace/atq-keem-proof/`. Not tested on a real phone.

# v1.9.120 — Main menu, Survival Chapter 5 lock, Survival character pick (versionCode 148)

AQG-68. The title screen is now a normal game main menu: Multiplayer is the front-and-center action (World Lobby, leaderboard, clans, dailies, My Character stay under it, `#btnLobby` kept), with Story/Continue, Survival, and Settings beside a Top Survivors panel that loads real `lb_top` scores only (no mock names, no fake posts). Survival is locked until Story Chapter 5 is finished, with a lock and "Finish Chapter 5 to unlock." Anyone who already has Survival progress (`atq3.survBest` or a previous Survival start) keeps access. Starting Survival opens a picker: Play as Keem (Story look) or the player's multiplayer-created character, and Customize character uses the same creator as multiplayer. Story Keem is unchanged. "Play as Keem" text is kept. Touch-control layout was not changed. Kemy was not touched.

Proof: `tools/proof_120_menu.mjs` on iPhone landscape (59px camera cutout) and Pixel 7. Locked / unlocked / grandfathered access, character picker, real leaderboard rows (Lone Keem, Nova, Kemoy Li, and others from the live board), 0 page errors, 0 unexpected 404s. Screenshots in `/workspace/atq-menu-proof/`. `npm run test:ctl` must pass before this ships. Not tested on a real phone.

# v1.9.119 — Host-authoritative multiplayer zombie sync (versionCode 147)

AQG-56. In a shared multiplayer room the elected host (sticky while that host is still sending) simulates roaming zombies and broadcasts a compact snapshot (id, position, rotation, anim, hp, kind, look seed) at 8 Hz. Clients interpolate (~140 ms). Hits, melee, cars, guns, and grenades from any player go to the host and apply for everyone; dead zombies play a short death then despawn on every client. If the host leaves or goes silent for about 4 seconds, remaining peers re-elect and the new host takes over at the last interpolated poses without re-seeding a new town. A late joiner with a lower net id does not steal the live host. Practice Alone with no other tab does not broadcast (no added lag). Private test rooms (`test-…` / `local: true`) stay on BroadcastChannel and never join the live lobby.

Proof (two Playwright pages in one browser, room `test-zedsync-*`, never the real lobby): same 12 zombie ids, positions within 0.085 m, then 0.284 m after a pack spawned; a kill issued on the non-host removed that zombie on both clients; after the host tab closed the remaining peer became host and kept the zombies; a third joiner saw the same 20 ids within 0.22 m; bandwidth ~5.2 KB/s; 0 page errors, 0 unexpected 404s. `tools/proof_119_zedsync.mjs`, screenshots in `/workspace/atq-zedsync-proof/`. `npm run test:ctl` must pass before this ships. Touch-control layout was not changed. Kemy was not touched. Not tested on a real phone.

# v1.9.118 — Car-crash freeze, no hit vibration, in-place WebGL recovery, Medium memory soaks (versionCode 146)

Follow-up to the v1.9.117 commit already on main (shake/haptics/driving guards). Keem's iPhone video of a car-vs-car hit showed the real "vibrating" problem: the game froze at about one frame a second while the cars stayed clipped together, with "Hard crash!" then "Bump" toasts. Cause: `Car.update` treated leftover overlap as a fresh hit every frame, so `onCrash` fired `aud.crash()` / synth `glass()` (eight delayed noise/tone nodes) and a toast every frame. Fix: `_separate()` with up to 8 full passes; a 700ms per-pair impact cooldown; residual overlap only damps speed (`T.v *= 0.35`) and does not bounce, toast, or play sound; `P.crash` is 500ms debounced, prefers preloaded `car_hit_*` / `car_glass` samples, never the synth glass storm; concurrent impact plays are capped at 2. `SFX_VER` is `19117`. Knockback and hit sounds stay. Phone vibration, the Settings "Vibration on hits" toggle, and car-hit camera shake were already removed in v1.9.117 (`src/game/haptics.js` is unused and was left in the repo). Explosion shake and the 7ms tap buzz in `input.js` are unchanged.

Keem also said the game sometimes exits to the start screen in Multiplayer or any mode, and later confirmed it happened on Medium (not only High/Ultra). On iPhone Safari this is usually a WebGL context loss or a memory-pressure tab reload. The old story/town `webglcontextlost` handler showed a Reload button after 4s (`location.reload()`), which always returns to the title. New `src/game/glRecover.js` `installContextRecovery`: `preventDefault`, pause, recover textures and resize on `webglcontextrestored`, resume in place, no auto-reload. If the context is still lost after 6s, a "Graphics paused / Stay here — OK, wait here" prompt is shown instead of Reload. `heartbeatBootClear()` clears `atq_boot_pending` every 2s while a frame loop runs so a mid-session kill is not treated as a failed boot that steps quality down. Parked story contexts (while Multiplayer/town is running) do **not** hold the WebGL context: `park()` now also frees shadow maps, the env/PMREM target, and the composer, then `forceContextLoss()` so iOS can reclaim GPU memory; `unpark()` / `start()` rebuilds a new renderer on a fresh canvas if the old context is dead. A real iOS tab kill (jetsam) still cannot be intercepted and still reopens at the title — that is honest.

Town zombie corpses used to stay forever (only hidden past `deadVisible`). They are now capped at 20 disposable bodies; farther ones are `disposeChar`'d (shared rig geometry is kept). Story/Survival corpses are disposed after ~45s once more than 24 are dead (or after 90s if more than 40 characters are in the list). `disposeTree` is used so GPU geometry is actually freed.

Proof (Playwright, Chromium iPhone 14 landscape profile + SwiftShader, **not a real phone**): `/workspace/atq-carhit-proof/`.
- `tools/proof_117_crash.mjs`: Practice Alone, SUV held into a parked sedan for 4s. `crashN === 1`, one "Hard crash!" toast, cars not clipped (`minD` ~5, rad 0.95), `getShake() === 0`. Overlap hold frame times were no worse than the same-machine idle baseline (med 133ms vs 150ms, p95 350 vs 433). Car-vs-zombie still knocks (hard, killed, air, `vy` 5.85) with shake 0 and normal frames. 0 page errors.
- `tools/proof_117_gl.mjs` (Medium): story and Practice Alone `WEBGL_lose_context` show the stay-here prompt (no Reload), do not bounce to the title, and resume in place on restore. 0 page errors.
- `tools/proof_117_soak.mjs`: 10.5 minutes each in Story, Survival, and Practice Alone at **Medium** (`qual: 'med'`, pr 1.15) on the iPhone profile, snapshots every 30s of `renderer.info` memory and JS heap. **No bounce to the title, 0 page errors, `atq_boot_pending` clear** in every mode, before and after the recovery/corpse/park changes.

Medium soak, before → after the leak/recovery work (JS heap in MB):

| Mode | dGeo | dTex | heap start→end (peak) | title bounce |
| --- | --- | --- | --- | --- |
| Story | 307 → 312 | 4 → 4 | 143→127 (143) → 122→124 (127) | none |
| Survival | 357 → 355 | 16 → 16 | 138→133 (144) → 103→138 (138) | none |
| Practice Alone | 144 → 409* | 31 → 35 | 283→342 (362) → 279→344 (344) | none |

\* Town's after `dGeo` is mostly an early-load jump (692→1049 in the first 45s), then it flattens; after the 4-minute mark growth was +50 geometries vs +70 before. Story and Survival still add geometries as waves/characters spawn (unique look meshes); JS heap in those modes stays in the same band. Town JS heap stays high (~280–340 MB) because the parked Story engine remains in JavaScript while the town renderer runs — park frees the Story GPU context, not the JS objects. That plus a real iOS memory kill can still send Keem back to the title; this build reduces that risk (no crash-sound storm, no Reload-on-context-loss, no false boot quality drop, corpse cap, parked context released) but cannot guarantee it on a real iPhone.

Earlier v1.9.117 proofs still hold: 25s idle, 0 page errors / 0 404s on title, Story, Survival, and Practice Alone; leave-during-start does not restart the loop; Settings has no Vibration toggle and still has Show FPS; `#btnLobby` and "Play as Keem" kept. `npm run test:ctl` must pass against `http://127.0.0.1:4176/?step=0&god` before this ships. No live match was joined. Still not tested on a real phone. Lone Keem full MP customization (hair, brows, real clothes, earrings, hats) is queued after this release and was not started here. Touch-control layout was not changed. Kemy was not touched.

# v1.9.117 — No car-hit camera shake or phone vibration; guard missing truck.driving (versionCode 145)

Keem said hitting a zombie made "everything vibrate," which felt wrong. He is likely on iPhone, where the web vibrate API is a no-op, so the effect was the car-hit camera jolt (`GR.shake` on the town camera). The hit screen shake and camera jolt are removed. Phone vibration on hits is removed too: no haptics calls, and the Settings "Vibration on hits" toggle is gone. Knockback, tumble, damage, slowdown, and hit sounds are unchanged. Explosion camera shake (from other town effects) is unchanged. The small pre-existing 7ms tap buzz on touch buttons in `input.js` is unchanged.

The v1.9.116 live title check also logged `Cannot read properties of undefined (reading 'driving')` during a long idle. Cause: `game.start()` could finish `loadStep` after `leave()` (which bumps `stepTok` so the truck is never created) and then set `running = true`, so the frame loop hit unguarded `this.truck.driving` / `g.truck.driving`. Fix: `leave()` and `start()` share a generation token so a start that was left will not restart the loop, and reads go through `isDriving()` / `truck && truck.driving` in the story update path, town events, glow, and story drive objectives.

The leftover "Tutorial closed. Replay it from Jobs." text in earlier car close-ups is not a stuck bug: skipping the Quiet Falls tutorial shows that toast for 2 seconds on purpose (`src/mp/town/activities.js`). The town tutorial uses `atq.town.tut`, not the Story `atq.tut.seen` flag.

Proof (Playwright, Chromium iPhone profile + SwiftShader, not a real phone): `/workspace/atq-carhit-proof/`. `tools/proof_117.mjs` — 25s idle with 0 page errors and 0 404s on the title (including a leave-during-start race), Story step 0, Survival, and Practice Alone. Car hit: hard, killed, air, `vy` 5.85, `getShake()` stayed 0 for 8 frames after the hit (`117-car-hit-noshake.png`). Settings no longer has the Vibration checkbox; Show FPS remains. `npm run test:ctl` passed against `http://127.0.0.1:4176/?step=0&god`. No live match was joined. Still not tested on a real phone.

Touch-control layout was not changed. `#btnLobby` and "Play as Keem" kept. Kemy was not touched.

# v1.9.116 — Car hits, nicer cars, FPS, Multiplayer Settings, owned weapons, shop visuals, outfits on Story Keem (versionCode 144)

Combined update from Keem's requests after v1.9.115. Car-vs-zombie hits in Multiplayer are speed-based (bump under 4, mid 4–9, hard 9+): knockback mostly along the car's direction, a brief slowdown and camera jolt, tumble/spin in the air, and damage that scales with speed. Low-speed bumps only push. Hits stay local-driver-only (no new net messages). Optional phone vibration on a hit, on by default, with a Settings toggle; Android web uses `navigator.vibrate`, and the APK adds the VIBRATE permission. iOS Safari has no web vibrate API, so vibration is a no-op there. This was not tested on a real phone.

Cars keep the Kenney CC0 bodies. Dressing lives only in `src/mp/town/carLook.js` (try/catch, extras parented to the car group, clearcoat only on Ultra). The v1.9.114 `vis.js` pass was not reintroduced. Engine, skid, crash, glass, horn, and thud sounds plus original 512px paint/dirt/tire/glass/metal textures were made with Keem's ElevenLabs plan (about 1825.26 credits from generation price fields; the usage API was unread because of a missing `user_read` scope). Game audio never falls back to Fal.

Settings has a Show FPS switch (default off). The counter sits top-center under the iPhone safe-area inset and does not use pointer events, so it cannot cover the locked touch controls. Settings also opens from the Multiplayer town pause menu and the World Lobby, then returns there when you press Done or Escape. The locked touch layout is unchanged. `npm run test:ctl` passed against `http://127.0.0.1:4176/?step=0&god`.

Every Story-owned weapon now shows in Survival and Multiplayer. The gap was not missing `ITEMS` entries (all `WEAPON_ORDER` ids already had them). Multiplayer `seedLoadout` used `Bag.add`, and the 26 kg bag cap dropped later-chapter guns and melee (typically from the saw onward: lever, auto12, handcannon, harpoon, minigun, katana, tomahawk, longsword, crossbow, flamer, launcher, sniper). `Bag.give` now force-gives owned weapons, and gun/melee weight no longer fills the loot bag. Survival already used `save.owned`. Buying a weapon in the shop also equips it.

Bought gear is visible in-game: equipped weapons stay in hand, armor gets a vest mesh, and store outfits tint and overlay the body. Story characters keep their v1.9.70 base look when no bought outfit is chosen. The hijab stays hidden. Earrings still hide when hair covers the ears. Ammo, grenades, and meds still change counts only, not a 3D model.

Outfit change on Lone Keem / Play as Keem was blocked on purpose: `src/mp/profileui.js` stamped an exclusive `skin.keem_story` look and ignored `sel.outfit`, and `applyStoreOutfit` skipped `wearLook` for that exclusive skin. That is fixed without swapping to a dressable `mp_m1` body. The Story Keem mesh stays; a chosen owned outfit is stamped on the look (`L.outfit`), then `applyStoryShopLook` recolours the jacket/pants/shoes/cap and adds chest overlays plus an armor vest on the visible skeleton. Default outfits `classic` / `varsityB` restore the v1.9.70 look (store tints and overlays clear; admin skin tints stay). "Play as Keem" text and `#btnLobby` are unchanged. Because the varsity jacket, cap, and glasses are baked into the v1.9.70 texture, a tactical outfit looks like recoloured Keem plus a vest/overlays, not a full clothes swap. Hood and hijab overlays are not applied.

Proof (Playwright, Chromium iPhone / Pixel 7 profiles + SwiftShader, not a real phone): `/workspace/atq-carhit-proof/`. Mode-matrix `tools/proof_carhit.mjs` finished 0 fails, 128 checks (Story, Survival, Practice Alone town at Low/Medium/High/Ultra/Auto; 0 page errors, 0 404s). `tools/proof_shop_116.mjs` confirmed all 25 owned Story weapons in the Story, Survival, and Practice Alone pickers, and applied tactical + combat vest + launcher in those modes. A first town check failed only because the script entered as a custom "Tester" slot (`getPlayLook()` with no id), not Play as Keem. The dedicated `tools/proof_keem_outfit.mjs` entered with `getPlayLook(KEEM_ID)`: started as Story Keem (`isKeem`, exclusive `skin.keem_story`, default varsity), then after tactical stayed Story Keem with `outfit: tactical`, armor and accessory meshes on, 0 page errors, 0 404s. Screenshots: `story-outfit-before/after.png`, `survival-outfit-before/after.png`, `keem-outfit-before/after.png`, weapon pickers, town pause with Settings. Car-hit logic on Practice Alone: hard hit, killed, air, `vy` 5.85. Some car close-ups still show the town follow camera or a leftover tutorial toast; they are not beauty-reference shots. No live match was joined and Play as Keem was not clicked into a real lobby. Frame times on SwiftShader are not a phone regression measure.

Touch-control layout was not changed. `#btnLobby` and "Play as Keem" kept. Kemy was not touched.

# v1.9.115 — Emergency revert of the v1.9.114 visual pass (versionCode 143)

Keem reported that live v1.9.114 showed a blank screen and that Story, Survival, and Multiplayer would not load on his phone. The v1.9.114 visual-upgrade module (`src/game/vis.js`) and its hooks in world, env, gear, chars, zedKinds, and the MP town are reverted to v1.9.113 behavior. Quality presets, memory budgets, crash recovery, and the locked touch layout are unchanged.

Playwright against the live v1.9.114 site (Chromium iPhone profile + SwiftShader, not a real iPhone or Safari): Story `?step=0&god` rendered (bedroom, HUD, 0 page errors). The intro cinematic rendered. Survival, once the title was reached and `#btnSurvival` was clicked, also rendered (wave 0 street, HUD, 0 page errors). A first Multiplayer attempt failed because the test clicked `#btnLobby` before opening the Online submenu (`#btnOnline`); that was a test mistake, not a missing button. A typo warning `THREE.Material: 'rough' is not a property of THREE.MeshStandardMaterial` appeared during Story. The blank-screen failure was not reproduced in this Chromium test, so a Safari-only throw, OOM, or intro-video stall on Keem’s iPhone was not confirmed. Because the live game was broken for him and a certain cause could not be found quickly, the visual pass is rolled back rather than patched in place.

Proof: `/workspace/atq-visual-proof/v19115/` (Story, Survival, and the Multiplayer World Lobby at Low/Medium/High/Ultra on iPhone and Pixel 7 profiles). `npm run test:ctl` passed against the 1.9.115 preview. Still not tested on a real phone. The World Lobby UI was opened; no live match was joined and Play as Keem was not clicked.

# v1.9.114 — Visual quality pass, round 1 (versionCode 142)

No-cost visual upgrade (procedural textures, materials, lighting, and merged detail). No Fal/Meshy credits. v1.9.113 quality presets, memory budgets, and crash-recovery are unchanged. Extra detail is gated so Low and Medium stay light: Low is materials/weathering only (no new maps or trim meshes); Medium upgrades glass/rust/roughness on existing meshes; High adds merged trim (hubcaps baked into wheels, mirrors, handles, plates, headlight rings); Ultra also uses a MeshPhysical clearcoat. Story characters (Keem, Nia, Dad, Mom, Reyes, Tuck, Vance, Dube) keep their v1.9.70 look; only zombies get extra skin mottling and clothing rags. Touch-control layout was not changed. `#btnLobby` and "Play as Keem" kept. Kemy was not touched.

What changed:
- Vehicles (story + Quiet Falls): Kenney colormap classifies glass / trim / paint so windows stay glossy and untinted. Rust/dirt/burn weathering is preserved (default rustK=0.38, same as env.weather). High+ adds merged chrome/dark/lens/plate meshes and hubcaps baked into wheel geometry (0 extra wheel draw calls). Shared Quiet Falls plates (QF 17/42/88).
- Buildings / shops: High+ corner boards, foundation skirt, fascia, gutters, downspouts, chimneys, and house numbers, flushed into a few scene meshes (town extras go through the Builder so they stay batched). Town kit materials get generated normal/roughness maps. Story windows get muntins and a deeper sill (already batched).
- Weapons (viewmodel and held): shared metal / wood / polymer normal and roughness maps; slightly denser barrel segments on Medium+; UVs kept so those maps show. Muzzle positions and sizes are unchanged.
- Zombies: cloth/rag/armor maps, a little extra torn-cloth silhouette on High/Ultra, and zed-only skin mottling in the body shader (the uZed=0 path is unchanged, so the story cast is not affected). Hitboxes unchanged.
- Ground / roads / trees / lighting: merged oil-stain decals on story roads (Medium+), town ground normals, a slightly richer town sun/hemi plus a small shared environment map for reflections, and a modest night environment-intensity bump on Medium/High/Ultra. Tree and grass counts still come from the quality preset.

Perf (steady-state street camera, SwiftShader Playwright profiles — not a real phone). Median / p95 after warmup. iPhone landscape 852x393 @3x:

| Preset | Before calls / tris / texMB / med ms / p95 | After calls / tris / texMB / med ms / p95 |
| low | 667 / 362k / 193 / 3.2 / 4.1 | 663 / 363k / 193 / 3.2 / 3.7 |
| med | 215 / 633k / 278 / 3.0 / 8.7 | 214 / 670k / 278 / 2.4 / 3.2 |
| high | 879 / 1.28M / 278 / 8.1 / 11.6 | 968 / 1.19M / 279 / 9.6 / 11.9 |
| ultra | 904 / 1.40M / 278 / 10.3 / 19.1 | 989 / 1.42M / 279 / 8.3 / 9.9 |

Pixel 7 915x412 @2.5x:

| Preset | Before calls / tris / texMB / med ms / p95 | After calls / tris / texMB / med ms / p95 |
| low | 656 / 353k / 193 / 3.4 / 7.8 | 658 / 364k / 193 / 3.3 / 4.2 |
| med | 848 / 783k / 278 / 6.4 / 10.3* | 215 / 609k / 278 / 2.5 / 3.6* |
| high | 886 / 1.19M / 278 / 7.5 / 12.1 | 982 / 1.24M / 279 / 8.3 / 10.0 |
| ultra | 912 / 1.38M / 278 / 13.6 / 20.5 | 971 / 1.37M / 279 / 8.7 / 10.1 |

Low is flat. High is about +10% draw calls; iPhone High median +1.5 ms (p95 +0.3 ms), Pixel 7 High median +0.8 ms (p95 improved). Ultra is as fast or faster on the simulator. Texture memory is +~1.2 MB on High/Ultra. Quality caps (pr, shadow map, camFar, fog) are unchanged, including iPhone Ultra shadow 1024 / pr 2.15 and Pixel 7 Ultra shadow 2048 / pr 2.35.

\* Medium geometry counts sometimes land around 160 vs ~750 depending on streamed-zone timing, so Medium frame times are less comparable than Low/High/Ultra. When Medium fully streams (Pixel 7 before), it is still a mid-cost preset, not a Low-cost one.

Proof: `/workspace/atq-visual-proof/before/` (v1.9.113), `/workspace/atq-visual-proof/after/` and `/workspace/atq-visual-proof/after-ship/` (v1.9.114), close-ups in `/workspace/atq-visual-proof/closeups/`. `npm run test:ctl` must pass (0 page errors, 0 404s, classic layout locked). Not tested on a real phone.

Round 2 suggestions (ask first; paid assets would use Fal/Meshy credits): higher-res unique car/building textures, denser foliage, story-character models kept as-is unless Keem asks, optional ElevenLabs audio pass, more interior dressing, baked AO. If High still feels laggy on a real iPhone, Auto could default to Medium.


# v1.9.113 — Ultra is memory-safe on every phone (versionCode 141)

v1.9.112 Ultra used a full device pixel ratio (up to 3x) plus 8x MSAA, a large post target, and high-res shadows. On Keem's iPhone (Safari / home-screen, iOS 18.7) Safari killed the page ("A problem repeatedly occurred") and the saved Ultra setting locked him out.

Fix (all phones, tablets, Android Chrome / WebView, and the Capacitor APK — budgeted by memory and pixel count, not iOS detection alone):
- Drawing-buffer budget: ~1.6M px on 2 GB devices, ~2.6M (DPR cap ~2–2.15) on typical / iOS phones, up to ~3M on high-memory Android. Desktop Ultra is unchanged.
- Phone Ultra is a stable High+: slightly sharper than High where the budget allows, MSAA at most 4x (2x on iOS), no double MSAA, shadows 2048 max (1024 on iOS / tight memory), anisotropy 8, post targets capped to the same pixel budget.
- Crash recovery: `atq_boot_pending` is set just before a renderer is created and cleared after ~7s of a successful boot. If it's still set on the next load, quality steps down Ultra→High→Medium→Low, is saved, and a toast explains the switch. Never loops at Low.
- `?q=low` (also medium/high/ultra/auto) forces and saves that quality for this device, and works alongside `?atq=` cache-bust. Cloud settings sync still cannot overwrite this device's `qual`.

Touch-control layout was not changed. `#btnLobby` and "Play as Keem" kept.

# v1.9.112 — Graphics quality presets (versionCode 140)

Settings already had Auto / Low / Medium / High. This adds Ultra, makes Auto pick a better level on phones, and uses the same presets in online town.

Presets:
- Low: 0.75x scale (cap 1), no antialias, no shadows, no post, aniso 1, short view / dense fog, light vegetation and particles.
- Medium: ~1–1.5x scale, antialias, 1024 shadows, bloom/grade (no GTAO), aniso 4.
- High: up to 2x scale, 2048 shadows, GTAO + bloom, 4x MSAA in the post target, aniso 8, farther view.
- Ultra: full device pixel ratio (cap 3), 4096 shadows on desktop / 2048 on typical phones, stronger GTAO + bloom, up to 8x MSAA, aniso 16, farthest view, densest vegetation and motes.
- Auto: desktops High or Ultra; strong phones High (Ultra only when memory is clearly high); typical phones Medium; only weak devices Low. Previously Auto on phones almost always picked Low.

Live apply: resolution, shadows, fog, view distance, anisotropy and post effects update when you change the setting. Trees/grass/normals and the initial antialias flag need a reload. Cloud settings sync still keeps `qual` per device (it cannot overwrite this phone's choice). If FPS stays very low, a toast suggests lowering quality — it never changes the setting for you.

Touch-control layout was not changed. `#btnLobby` and "Play as Keem" kept.

## v1.9.109 — Android first-open landscape (versionCode 137)

Cause: the APK already declared `android:screenOrientation="sensorLandscape"`, but MainActivity never applied it in code, `goLandscape()` skipped every Capacitor native app, and that lock only ran after Play (not on first open). On Android 16 (targetSdk 36) the manifest orientation can also be ignored on large screens unless the app is marked as a game or opts out.

Fix:
- MainActivity calls `setRequestedOrientation(SENSOR_LANDSCAPE)` before `super.onCreate`.
- Manifest keeps `sensorLandscape`, adds `android:appCategory="game"`, and `PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY` so API 36 still honors the lock.
- `goLandscape()` now locks landscape on the Android APK at boot (no fullscreen request). Web / iOS still use the existing fullscreen-then-lock path only when Play / prologue starts, and the rotate prompt / portrait age-gate on the web are unchanged.
- Web manifest remains `"orientation": "landscape"`. Touch-control layout was not changed. `#btnLobby` and "Play as Keem" kept.


## v1.9.110 — Android still landscape on first open (versionCode 138)

v1.9.109 locked the APK (sensorLandscape + MainActivity), but Android Chrome / the website still stayed in portrait: `screen.orientation.lock` only works after fullscreen, and that lock only ran when Play was tapped. The first-launch age gate also hid the "Rotate your phone" overlay.

Fix:
- Android web/PWA (not iOS): if the phone is held upright, CSS-rotate the page to landscape (`html.atq-css-land`) and report landscape innerWidth/innerHeight to the game.
- First tap anywhere on Android requests fullscreen and locks landscape. The rotate overlay stays for non-Android touch (and is hidden once the CSS fallback is on).
- Web manifest keeps `"orientation": "landscape"` and adds `display_override` for installed PWAs.
- APK: re-apply sensorLandscape in onResume and onWindowFocusChanged. No JS unlocks orientation.
- iPhone (home-screen or Safari) is not given the CSS class and does not get the new first-tap fullscreen hook. Touch controls are unchanged.


## v1.9.111 — Fill the Android landscape screen + installable PWA (versionCode 139)

v1.9.110 rotated the Android website into landscape, but the game only filled a small strip in the middle. That showed up in Playwright and on Keem's phone, including inside an in-app browser / Chrome Custom Tab (purple toolbar), where fullscreen and orientation lock are not available and the visible height is shorter than the screen.

Fix:
- Size the CSS-rotate from `visualViewport` (and innerWidth/innerHeight), in pixels, and re-measure on visualViewport resize/scroll so a Custom Tab toolbar is respected. Do not use `screen` size or raw `100vh` for the rotated box.
- Force the WebGL canvas CSS size to the landscape box after every resize.
- Map touch and look/stick coordinates through the rotate so taps still hit the right buttons. Touch-control layout (positions/sizes) is unchanged.
- iPhone is still not given `.atq-css-land`.

PWA (Chrome on Android, so Keem can add the site to the home screen):
- Keep the existing manifest (`start_url`/`scope` `./` for `/lonekeem-studios/`, `display: fullscreen` + override, `orientation: landscape`, 192/512 icons including maskable).
- Add a service worker with a network-first fetch handler. Stop unregistering service workers on boot (that blocked Chrome's install prompt).
- Android title screen: unobtrusive "Install app" button using `beforeinstallprompt`. Hidden when already installed, on iPhone, or in the Capacitor app. In an in-app browser / Custom Tab, show "Open in Chrome to install".
- Android web title/menu screens (not iPhone, not the APK, not the in-game HUD): small "Rotate" button requests fullscreen + landscape lock, then falls back to the CSS rotate if lock is denied.

## v1.9.163 (versionCode 191) — AQG-87 iPhone black strip under the game
- Cause: on iPhone (iOS 26+ Safari / home-screen app) WebKit can leave its layout viewport shorter than the screen (known gap under full-screen `position:fixed` containers, and the home-screen viewport staying ~50 px short after the keyboard closes, e.g. after chat). `#stage` was `position:fixed; inset:0` and the canvas sized from `innerHeight`, so the whole game/HUD/controls stopped short and the black page background showed below.
- Fix (src/main.js `installIosFill`, src/style.css `html.atq-ios-fill`): iOS only. Measure the visible screen (max of innerHeight, clientHeight, visualViewport; in standalone mode the screen size when the width matches), set `--atq-fw/--atq-fh`, size #stage/#fade/.screen/#loading/#cine/#photo/#studio to it, return it from innerWidth/innerHeight so renderer + layout use it; re-measure on resize, rotation, visualViewport, focusout (keyboard close, plus scrollTo(0,0)), pageshow, visibility. Android path untouched.
- Proof: /workspace/atq-aqg87-proof (WebKit with a simulated 54/65 px short viewport: before strip, after full; control rects identical to a healthy v1.9.162 screen; Pixel 7 Chromium identical to v1.9.162). test:ctl ALL OK. Not verified on a real iPhone.


## v1.9.181 (versionCode 209) — AQG-100 standalone leaderboard
- Cause: the lobby leaderboard was stacked under the profile card, World Lobby/Leaderboard/Clans/Staff tabs, Players/Clans, Best Wave/Kills/Headshots, and four stat boxes. On iPhone landscape that left only enough room for the column header plus one row, so the other real scores looked missing. The database and `lb_top` RPC were fine: 7 distinct players, 18 Survival runs, no RLS hiding anyone. Only Survival runs post (story / free roam / horde / co-op never did). Did not invent or insert scores.
- Fix: Leaderboard is its own full-screen page (from the lobby tab, #btnBoard, or #btnLeaderboard) with Back, a scrolling top-100 list, sticky own-row, Players/Clans and Best Wave/Kills/Headshots tabs, and a Survival-only footer. Lobby chrome (profile + main tabs) is hidden on that page. Players | Clans is a true two-column row. `#btnLobby` and "Play as Keem" kept. `#touch` unchanged.
- Proof: /workspace/atq-aqg100-proof (Playwright 852x393, 915x412, 1024x471; real scores, no worldmock). test:ctl ALL OK. Not verified on a real phone.

## v1.9.186 (versionCode 214) — AQG-98 farm delivery mission
- New src/mp/town/farmDelivery.js: Dad offers a run (4 drop-offs, $330-$510), load 6 crates onto a real drivable pickup (parked in line with the north gate), GPS + map mark on road routes, bandit roadblocks (raider Chars, shootable, low cover), zombie waves, cargo + truck health, crates fall off, cash on delivery, co-op (starter's client is referee; events fdI/fdJ/fdA/fdL/fdD/fdB/fdS/fdE/fdR), abandon from pause menu or Dad.
- Dad refuses during horde night (HD.active / DN.hordeLock); dusk horde held off while a run is on. FARM.onHurt wired from town hurt(): Mom runs to the gate and heals inside the fence.
- camcol.js: tag 'fdblock' is low cover (1.1 m) so shots/camera clear it.
- Proof: /workspace/atq-aqg98-proof2/d-*.png (iPhone, Pixel 7, 1024x471). Not verified: real phones, real two-player lobby (co-op via injected events), audio, driver-side crash damage over the network, long real-time drives. No new voice lines (ElevenLabs not used).

## v1.9.196 (versionCode 224) — AQG-115 online air-dropped supply crates
- New src/mp/town/supplyDrop.js, wired in town.js (acts, minimap overlay, update, dispose, net events) and worldmap.js (pulsing crate icon + label).
- Host (lowest player id) drops a crate every 3-4 min (first ~2.5 min) at one of 9 open town zones, all outside the Keem Family Farm safe zone; parachute fall ~18 s, orange/gold smoke flare for 4 min (blinks last 20 s). Hold interact 1.5 s; host picks the first opener. Loot rolled from crate id: $300-$600, ammo, 2 medkits, 3 bandages, 2-3 grenades, one unowned high-tier gun + ammo. Late joiners get one sdsync. No automatic GPS waypoint (tap the crate on the world map instead).
- Proof: /workspace/atq-supplydrop-proof/{852x393,915x412,1024x471}-*.png, two private test clients (Supabase blocked), exactly 1 winner at each size. test:ctl ALL OK (/workspace/atq-supplydrop-notes/ctl.log).
- Not verified: real phones, real online lobby / real network.

## v1.9.198 (versionCode 226) — AQG-114 Weapon Upgrade Workbench at Keem Family Farm (Safe Haven)
- New open workshop lean-to (bench, vise, pegboard tools, "WEAPON WORKBENCH · Upgrades · Keem Family Farm" sign) just east of the barn. Walk up and tap the hand (Weapon Workbench) to open; Esc closes.
- Upgrades for owned guns paid with shared cash: Extended Mag (Tier I +35% rounds, Tier II +50%), Quick Reload (Tier I 25% faster, Tier II 35% faster), Suppressor (one tier, 70% quieter, zombies hear 17 m instead of 46 m, small suppressor on the barrel), Heavy Barrel (Tier I +15% damage, Tier II +25%).
- New src/game/workbench.js and src/mp/town/farmWorkbench.js; wired in farm.js, town.js, game.js, data.js, audio.js; unit test tools/workbench/unit.mjs.
- Upgrades saved in the shared save, work in Story Mode and online free roam, and ride along with cloud save merge. `#touch` unchanged (test:ctl ALL OK), `#btnLobby`, "Play as Keem", minimap size and "Keem Family Farm (Safe Haven)" kept.
- Proof: /workspace/atq-workbench-proof/ ({iphone,pixel7,wide471}-prompt/menu-*/sup-*.png, pixel7-sup-held-*.png, story-pistol-sup.png); logs in /workspace/atq-workbench-notes/ (run-*.log, story2-*.log, ctl.log).
- Known: the bottom row of upgrade cards is partly clipped at the panel's lower edge on 852x393 / 915x412 (Buy buttons still visible). Browser console shows a THREE texSubImage2D warning during the runs.
- Not verified: real phones, real online lobby / network.

## v1.9.199 (versionCode 227) — AQG-112 4-digit friend room codes for multiplayer
- World Lobby gets "Create Friend Room" (random 4-digit code; weak codes like 1234/0000 skipped; codes in use avoided via presence channel `atq-roomcodes`) and "Join by Code" (centered code pad with on-screen keypad, digits-only, Join Room enabled at 4 digits, message for unknown codes).
- Friend rooms use room id `code-NNNN` (channel `atq-mp-code-NNNN`), are never listed in the public lobby, and Quick Join never picks them.
- In a friend room: "ROOM 4821 · Copy" chip under the top-centre location banner, plus a "Friend room code … Copy Code" row in the pause menu. On short landscape phones the two friend-room buttons share one row.
- New src/mp/roomcode.js; changes in world.js, town.js, style.css. Rebased over v1.9.196–v1.9.198; exit() conflict resolved keeping supply-drop/revive/workbench cleanup plus the room-code release.
- `#touch` unchanged (test:ctl ALL OK), `#btnLobby`, "Play as Keem", minimap size and "Keem Family Farm (Safe Haven)" kept.
- Proof: /workspace/atq-roomcodes-proof/ ({iphone,pixel7,wide471}-lobby-*.png, iso-A/B/C-code-*.png); logs in /workspace/atq-roomcodes-notes/ (iso2.log ISOLATION PASS, ctl.log ALL OK, lobby-*.log).
- Not verified: real phones, real online network / real Supabase rooms between real players.

## v1.9.197 (versionCode 225) — AQG-117 clanmate revive in online free roam (Quiet Falls)
- New src/mp/town/revive.js, wired in town.js and pvp.js. In online free roam, a player who hits 0 HP while at least one living clanmate (same clan) is in the room goes DOWNED for 15 s instead of dying: collapsed, no moving/shooting, countdown panel "YOU'RE DOWN · Ns" with a Give Up button.
- Clanmates get a "Clanmate downed! Revive them!" toast, a pulsing green cross over the downed player and on the minimap (clamped to the rim when far). Walk up and hold the use button (E / hand) for 2.5 s on "Hold to Revive NAME" (green progress bar); the player stands up with 45 HP, 2 s protection and all gear (no loot box).
- Normal death (loot box, kill feed, bounty to whoever downed them, respawn) if the 15 s run out, Give Up is tapped, an enemy hits the downed player, or no living clanmate is left. Clan friendly fire stays off; zombies ignore downed players.
- Network: no new stream traffic; downed rides in existing state flags (bit 64 + bit 256), revive is one small 'pvprv' event sent twice; 24 msg/s budget unchanged.
- Pushed as e70f1ce; later releases v1.9.198 (workbench) and v1.9.199 (room codes) were built on top of it. Release https://github.com/lonekeem/lonekeem-studios/releases/tag/v1.9.197-debug (debug APK + AAB, tagged at e70f1ce; both assets contain version 1.9.197 / 225).
- Proof: /workspace/atq-revive-proof/ (852x393-*, 1024x471-*, 915x412-*, post-merge pm-915x412-*); logs /workspace/atq-revive-notes/ (run-*.log, postmerge.log RESULT ALL PASS, ctl ALL OK). Note: s1 screenshots show "87s" because the e2e test sets DOWN_T = 90 for S1; the real timer is 15 s (s3 screenshots).
- Not verified: real phones, real online lobby / real network.

## v1.9.200 (versionCode 228) — AQG-113 Farm Storage Chest at Keem Family Farm (Safe Haven)
- New wooden storage chest (iron bands, brass latch) against the front wall of the farmhouse living room. Walk up + hand button / E on "Open Storage Chest" opens a two-column panel: Your Bag | Farm Stash. Stash / All and Take / All move guns, ammo, meds, food, water and grenades; 24 slots / 150 kg; cash stays in the bag. Esc or Close shuts it. The chest is solid (added to the farmhouse wall list).
- New src/mp/town/farmStash.js and src/mp/town/farmStashCore.js; wired in farm.js, town.js (stored guns are not handed out again on town load), farmHouse.js (exports walls), cloud.js and savemerge.js (town.farmChest rides in the cloud save; the copy changed most recently wins).
- PvP: gear in the Farm Stash is not dropped in a loot box on a takedown (only bag items drop).
- Rebased onto v1.9.199 (workbench AQG-114, room codes, clanmate revive, supply drops); conflicts in farm.js / town.js resolved keeping both the workbench and the chest. `#touch` unchanged (test:ctl ALL OK), `#btnLobby`, "Play as Keem", minimap size and "Keem Family Farm (Safe Haven)" kept.
- Proof (before rebase, on v1.9.195 base): /workspace/atq-farmstash-notes/iphone-*.png, /workspace/atq-farmstash-proof/{pixel7,wide471}-*.png, pvp-*.png; logs /workspace/atq-farmstash-notes/ (proof-*.log, pvp.log, run2.log, ctl.log ALL OK); cloud merge unit test merge_test.mjs 6/6 PASS (re-run after rebase). After rebase only a vite production build was checked (passed); browser proofs were not re-run on the merged code.
- Not verified: real phones, real online lobby / real network, real Google-account cloud round trip.

## v1.9.201 (versionCode 229) — AQG-116 Nightfall packs: Night Horde waves with Night Runners + Armored Brute boss (Quiet Falls)
- When night falls in free roam (solo or online), a "Nightfall — Runners & a Brute spotted in town!" banner shows, fast Night Runners come in out of sight and one Armored Brute boss walks in (skull on the minimap, boss health bar). Horde Nights are skipped. Night Runners drop $18-$30 + ammo to the last hitter (more on headshot).
- Armored Brute: huge, slow, scrap armor (body shots x0.55; headshots / fire / explosions full damage); 800 hp solo, +300 per extra player up to 1,700. Contributors share a $400-$600 pot (partly equal, partly by damage) plus 30 ammo, a medkit and a grenade each; the whole town sees "ARMORED BRUTE DOWN". Body stays a while; at sunrise the pack gives up.
- The night pack never spawns in Keem Family Farm (Safe Haven) and stops chasing players inside it. Pre-dawn Butcher boss is skipped while a Nightfall Brute is active.
- New src/mp/town/nightboss.js; wired in town.js, zedSync.js (state rides in the zombie snapshot as `nb`), zombies.js, zedKinds.js, looks.js, farm.js (Z.inSafe), activities.js.
- Rebased onto v1.9.200 (farm storage chest); conflicts in farm.js / town.js resolved keeping the chest, workbench, supply drops, revive and room codes. `#touch` unchanged (test:ctl ALL OK), `#btnLobby`, "Play as Keem", minimap size and "Keem Family Farm (Safe Haven)" kept.
- Proof (before rebase): /workspace/atq-nightboss-proof/ (852x393-*, 915x412-*, 1024x471-*, *-closeup-*, e2e-852x393-*, diag-*); logs /workspace/atq-nightboss-notes/ (ctl.log ALL OK; unit ALL OK; vp-*.log and e2e2-852x393.log had failing checks traced to the test scripts: invisible #stickZone/#tbtns touch areas counted as HUD overlap, farm rect read from FARM.rect instead of FARM.F, zombie-host flag read before election; the later diag.log confirmed farm rules and the Brute corpse). Gameplay checks (spawn, hp, armor, drops, bounty, payout split, sync) passed on all three phone sizes. After rebase only a vite production build was checked.
- Not verified: real phones, real online lobby / real network.
