// "What's New" update screen (Lone Keem Studios). Shows ONCE automatically after a player opens a new version of After the Quiet,
// remembered per version in localStorage 'atq.whatsNew.lastSeen'. Also opens anytime from Settings -> "What's New".
// - Brand-new players (no save yet, Starter Pack not claimed) never get it on top of the Welcome Starter Pack + Tutorial: the current
//   version is just recorded as seen, so they see it from their first real update.
// - It waits until the title screen is clear (age gate, intro, Starter Pack, Tutorial offer, Daily Rewards, Online, rejoin prompt...)
//   for a few seconds in a row, and Daily Rewards / the Starter Pack wait while it is open, so popups never stack.
// - Skipped for automated browsers / test URLs (navigator.webdriver, ?noprologue=1, ?step=, ?god, ?prologue, ?nowhatsnew); ?whatsnew=1 forces it.
// Keep HIGHLIGHTS short and update them when a release adds something big.
import { landCss } from './landCss.js';
export const WN_KEY = 'atq.whatsNew.lastSeen';
export const HIGHLIGHTS = [ // v1.9.290 update
  { ic: '🩹', b: 'Medkit button moved to the right side', s: 'The medkit heal button is no longer under your level at the top left. It now sits on the right side, under the yellow hand button and above the big HIT button, near the edge. Tap it the same way as before to heal.' },
  { ic: '🛡️', b: 'Clan emblem moved next to your gamer tag', s: 'Your clan emblem no longer hangs on the back of your character. Other players now see it right beside your gamer tag above your character, next to your gold clan tag. Your ranked badge is back where it was, next to your level at the top left.' },
  { ic: '🎙️', b: 'Your chosen voice now speaks your mission replies', s: 'In co-op story missions, your character now answers in the player voice you picked for Say lines. Play as Keem still always uses the Jamal voice.' },
  { ic: '🎙️', b: '7 more player voices for Say lines', s: 'All 10 player voices can now be picked for Say lines: Jamal, Miles, Jett, J. Thomas and Jarnathan for guys, and Sia, Ivanna, Sabrina, Kayla and Katie for girls. Play as Keem still always uses the Jamal voice.' },
  { ic: '🎛️', b: 'Button size limit', s: 'The button size slider in Settings, then Controls, now stops at the largest size where the touch buttons do not overlap, in Classic, Left-handed and Compact / Pro. If you had picked a bigger size before, it is lowered to that size.' },
  { ic: '🧟', b: 'New zombie types', s: 'Three new zombies now mix in with the ones you know, in Story, Survival and Quiet Falls: a fast Runner in a torn hoodie, a huge slow Tank in a construction vest with three times the health and harder hits, and a hunched Crawler in a hospital gown that sneaks up on you. In multiplayer everyone sees the same type.' },
  { ic: '🧟', b: 'New zombie types', s: 'Three new zombies now mix in with the ones you know, in Story, Survival and Quiet Falls: a fast Runner in a torn hoodie, a huge slow Tank in a construction vest with three times the health and harder hits, and a hunched Crawler in a hospital gown that sneaks up on you. In multiplayer everyone sees the same type.' },
  { ic: '🎛️', b: 'Choose your own controls', s: 'Settings, then Controls, now lets you pick a layout: Classic (the original, still the default), Left-handed (mirrored), or Compact / Pro with a FIRE button on both sides. You can also change button size, button opacity, look sensitivity, invert look up and down, and choose tap to shoot or hold to fire. Your choices are saved and work in Story, Survival, and Quiet Falls.' },
  { ic: '🎮', b: 'Controller buttons fixed in Quiet Falls', s: 'Fixed PS4 and Xbox controller buttons working in Quiet Falls multiplayer.' },
  { ic: '🔭', b: 'Sniper scope fixed in Quiet Falls', s: 'Fixed sniper scope lens showing cleanly in Quiet Falls with all touch controls visible on top.' },
  { ic: '🎯', b: 'Scope controls, Quiet Falls 1P & run-and-heal fixes', s: 'Touch buttons now stay bright and tappable above the sniper scope, the scope button sits clear of JUMP, first-person weapons and hands show cleanly in Quiet Falls, you can reload and use health while running, and Story Mode sits right under Continue with full Chapter Select.' },
  { ic: '🎯', b: 'New Meshy AI tactical sniper rifle', s: 'The Hunting Sniper now uses a detailed Meshy AI sniper rifle model with its scope on top, held right-side up in both 1st and 3rd person.' },
  { ic: '🔫', b: 'Call of Duty style first person view', s: 'In first person you see your hands holding every gun and melee weapon in front of you, with a bright muzzle flash at the barrel tip and recoil kick when you fire, and a clear swing when you attack with melee.' },
  { ic: '🔭', b: 'Scope button and zoomed sniper scope', s: 'A new scope button above FIRE zooms in when you hold a gun in first person. With the sniper you look through a full zoomed scope with a tactical reticle, and other guns aim down sights with a closer zoom. Right click also aims on desktop.' },
  { ic: '💇', b: 'Short hair look restored', s: 'The short hair on Meshy AI characters is back to the way it looked in v1.9.276, with the earlier hair cap fit restored.' },
  { ic: '🔫', b: 'Handguns held forward, right-side up', s: 'The pistol, revolver and handcannon are now held out in front at chest height with the slide on top and the grip down, on both the Meshy AI and Classic characters.' },
  { ic: '💇', b: 'Short hair and beards fixed', s: 'Short hairstyles now cover the back of the head cleanly on every character, and beards and mustaches sit flush on the jaw, chin and lips.' },
  { ic: '↩️', b: 'Short hair look restored', s: 'The short hair on Meshy AI characters is back to the way it looked in v1.9.276, with the earlier hair cap fit restored.' },
  { ic: '✊', b: 'Real weapon grips and matching hands', s: 'Characters now curl their fingers around every weapon handle, in both 1st and 3rd person. Hands match the skin tone you picked, and 1st person hands now have connected forearms.' },
  { ic: '🌙', b: 'Survival sky fixed', s: 'In Survival, the daytime sky, the Night is falling change, and the starry night sky now look smooth all the way to the horizon on phones.' },
  { ic: '🔁', b: 'Reliable mode switching', s: 'After you exit any mode, starting another mode now loads cleanly every time, including switching between Story, Multiplayer and Survival.' },
  { ic: '🧑', b: '4 new real Meshy AI 3D characters', s: 'Four new multiplayer characters use the real Meshy AI 3D models and faces. You can fully customize them, including skin tones, hairstyles, eye colors, clothes and backpacks.' },
  { ic: '🧍', b: '4 Classic characters added', s: 'The 4 original characters are back as extra body options you can pick, so there are now 8 characters to choose from.' },
  { ic: '💎', b: 'Realistic earrings and piercings', s: 'Earrings and facial piercings now fit exactly and look realistic on the new Meshy AI characters.' },
  { ic: '🔫', b: 'Pistol hold and tank top fix', s: 'The Meshy 3D pistol is now held right-side-up, and the tank top fits cleanly.' },
  { ic: '🧑', b: '4 new Meshy AI multiplayer characters', s: 'Four new multiplayer characters keep their exact Meshy AI looks. Backpack straps now sit flat and clean over shirts, long hair falls nicely over backpacks, and there is a new 3D pistol plus a shoulder-height hold for rifles and shotguns.' },
  { ic: '📱', b: 'Phone crash fixes', s: 'Fixed phone white-screen flashes and sudden kick-out crashes. Graphics now recover automatically, and the game uses less memory on phones.' },
  { ic: '🎬', b: 'Chapter 1 opening video fixed', s: 'The Story Mode Chapter 1 opening video, Riverside, Maine · The Night Before, now plays with sound right when Chapter 1 starts, then goes straight into gameplay.' },
  { ic: '🧹', b: 'Cleaned up game modes', s: 'Removed Team Deathmatch and Free For All from the menus and lobbies. Multiplayer, Prop Hunt, Infection, Gun Game, Story, and Survival are all right where they belong.' },
  { ic: '🔄', b: 'Live looks in multiplayer', s: 'Other players now see your character change right away in multiplayer: skin tone, clothes, hair, earrings, piercings and bags. You can also use your own custom character in Survival mode.' },
  { ic: '🐕', b: 'New 3D pets', s: 'The German Shepherd and the Orange Tabby Cat are now new 3D pets with more detail. They trot, bounce and sway as they follow you in Story and in Quiet Falls.' },
  { ic: '🛍️', b: 'Outfit shop fix', s: 'Fixed the outfit shop: the Buy button now buys exactly the outfit you picked. If you tap Save while trying on something you have not bought, it asks if you want to buy it, and you never wear it for free.' },
  { ic: '🐾', b: 'Pets fix and six new pets', s: 'Fixed pets that looked doubled. Six new pets in the shop: Bunny, Turtle, Parrot, Fox, Goat and Panda. Your dog pet no longer shows next to a guard dog, and pets stay out of sight during Prop Hunt.' },
  { ic: '🎭', b: 'Prop Hunt hiders', s: 'Prop Hunt: if hiders are not found, everyone sees where they were hiding in a short movie-style reveal at the end of the round. Hiders can now run, dodge and change into something else, and a catch is a big dramatic moment. Prop Hunt now uses the same controls as the other modes.' },
  { ic: '🤖', b: 'Real-looking bots', s: 'Bots are now real people from the character creator, men and women with their own looks. They aim before they shoot, keep their distance, and hold real guns with muzzle flash. The town mission tracker no longer shows in match modes.' },
  { ic: '👕', b: 'Your look saves', s: 'Your look now saves exactly how you made it, shows right away when you tap it, and other players see it' },
  { ic: '🛠️', b: 'Small fixes', s: 'Friends: pressing Enter after typing a friend code now updates the list. Bullets now stop at the inside walls of the farmhouse.' },
  { ic: '🎯', b: 'Prop Hunt hit feedback', s: 'Prop Hunt: hits now flash and glow on props for everyone, with damage numbers, a CAUGHT banner and bigger confetti.' },
  { ic: '🧱', b: 'Infection and bullet fixes', s: 'Zombies can now roam the whole town just like survivors. Bullets and bot shots are stopped by house walls in every mode.' },
  { ic: '☣', b: 'Infection mode', s: 'Infection: survive the zombie horde online. Stay alive as a survivor, or turn everyone as a zombie. Tap the green Infection box in the main menu to play.' },
  { ic: '🎮', b: 'Controller support and photo mode', s: 'Play with a PlayStation or Xbox controller, and take pictures with the new photo mode. Open photo mode from the pause menu.' },
  { ic: '🚨', b: 'Town horde nights, boss raids and bounties', s: 'Town horde nights, boss raids and bounties: sirens warn the town before a big zombie horde, the World Boss charges in a red lane, and a Bounty Board in the plaza gives you jobs. Team up and share the rewards.' },
  { ic: '👥', b: 'Add friends with a code', s: 'Friends: there is now a clear Add Friend box where you can type or paste a friend code and tap Add. Your own code is big and easy to copy, and party invites can be accepted right on the Friends screen.' },
  { ic: '🏅', b: 'Ranked seasons', s: 'Ranked is here: win online matches to climb from Bronze to Legend each month and earn badges, frames and weapon finishes.' },
  { ic: '👥', b: 'Friends and parties', s: 'Friends and parties: add friends with a short code, team up in a party of up to 6, and jump into a game together.' },
  { ic: '🏆', b: 'Free Season Pass and trophies', s: 'A free Season Pass is here, with daily login rewards and 43 trophies to collect. Keep playing any mode to earn your way up.' },
  { ic: '⏰', b: 'Friendly reminders', s: 'Friendly reminders: the game can now remind you when your daily streak is about to end and when a seasonal event starts. You can switch them off in Settings.' },
  { ic: '🤝', b: 'Town trading and crews', s: 'Safer trading in town: both players check the deal and both tap confirm, so nobody gets cheated. Plus a weekly crew board for zombie kills and cash.' },
  { ic: '🎨', b: 'Big Prop Hunt Update', s: 'Big Prop Hunt Update: 10 stages, paintball pistol, confetti pops, new objects, private codes and more' },
  { ic: '🎣', b: 'Races, fishing and cooking', s: 'New things to do in town: street races, fishing and cooking. Catch a fish, cook it at a campfire and eat it for a tasty boost.' },
  { ic: '🔫', b: 'Gun Game', s: 'New mode on the main menu! Everyone plays for themselves. Every kill gives you the next gun on the ladder, and the first player to finish the ladder wins. Bots fill empty spots, and you earn XP, cash and Gun Game rewards.' },
  { ic: '🎄', b: 'Holiday Events', s: 'The game now changes for Christmas, New Year, Valentine’s Day, Halloween and more. Each season turns on by itself on its dates, with its own look on the menu, a small event banner, and decorations around town like snow, a snowman, gifts or pumpkins.' },
  { ic: '🐶', b: 'Pet Companions', s: 'Adopt a pet that follows you around in Story, Survival and the online town. Pick your pet from the new Pets button on the main menu or in My Character, and give it a name. Some pets help out, like dogs that bring you zombie drops.' },
  { ic: '🧱', b: 'No More Walking Through Walls', s: 'Players can no longer slip through walls, fences, poles, steps or props, even when the game lags for a moment. Jumping or climbing onto things still works.' },
  { ic: '🏠', b: 'Build Your Own Base in the Town', s: 'In Quiet Falls multiplayer, tap a house to claim it as your base. Tap a big piece icon to put up walls, gates, spike traps, a lookout or an auto turret, then tap the big check mark. Quick Fortify walls up your doors and windows in one tap, and Repair all fixes everything at once. Invite friends to build with you, and defend your base from zombies, especially on horde nights.' },
  { ic: '💇', b: 'New Hairstyles, New Clothes & No More Bald Dreads', s: 'Dreads, locs and braids no longer look bald on top - they now start right at the crown so the head looks full. There are 26 new hairstyles (cornrows, box braids, twists, bantu knots, puffs, buns, bobs, curly cuts and more), 55 new clothes and accessories (tops, jackets, pants, shoes, gloves, hats, bags and necklaces) and 5 new shirt prints. Look for the green NEW badges and the new category buttons in the character creator' },
  { ic: '✨', b: 'Graphics Stays on Auto Quality', s: 'The game now always stays on Auto graphics quality unless you change it yourself in Settings. If the game ever closes unexpectedly, it no longer switches to Low for good. Auto also gives newer phones the best quality they can run smoothly.' },
  { ic: '🎨', b: 'Paint & Prop Hunt Is Its Own Mode', s: 'Prop Hunt now has its own PROP HUNT button on the main menu, right under Multiplayer, and it is no longer inside the Multiplayer lobby. Tap it, then pick Quick Match or a Friend Room. Hiders turn into a white mannequin you can paint with brushes, colors, the eyedropper, Fill and Auto-Camo, strike poses, or become a real prop to blend in. Hunters play as their own character with a Paint Blaster and search a colorful film-studio arena. Taunt for cash, drop decoys, and hunters can scan. Bots fill in empty spots, and teams swap every round' },
  { ic: '🚩', b: 'Clan Safehouses & Turf Defense', s: 'Clans can now claim up to 2 landmarks in Quiet Falls: Fire Station 1, Town Hall, the Police Station, or Falls Diner. Fly your clan\'s 3D banner, refill health and ammo at your Clan Stash, and defend turf waves or Horde Night for bonus clan cash and Clan Turf Points' },
  { ic: '🔐', b: 'Locked Vaults & Secret Loot Rooms', s: 'Find the Bank Vault, Police Armory, and Hospital Supply Room in Quiet Falls Online Multiplayer. Unlock one with a Vault Keycard or pry it open with a Crowbar to grab big cash, guns, meds, and grenades. Opened doors are synced so everyone in the room sees them, and the vaults lock again and restock every 4 minutes' },
  { ic: '🐕', b: 'Loyal Survivor Dogs', s: 'Open the new Guard Dogs tab in the Cosmetics Shop and choose No Dog to go solo, or adopt one of 4 stronger breeds: German Shepherd, Husky, Golden Retriever, or the Armored Tactical Hound. Better dogs run faster, bite zombies harder, and bark sooner when a zombie sneaks up behind you. Your dog joins you in Quiet Falls and Survival, and other players can see it online' },
  { ic: '🏆', b: 'Weekend Survival Tournaments', s: 'Every weekend from Friday 6 PM to Sunday 11:59 PM ET, compete on the live tournament leaderboard for the most zombie kills and the longest no-death streak in Quiet Falls and Survival. Hit the Weekend Milestone or finish in the Top 3 to unlock exclusive trophy rewards you can never buy: the Champion\'s Obsidian-Gold gun skin, the Champion Jacket and the Golden Crown' },
  { ic: '🔫', b: 'Real 3D Guns in the Cosmetics Shop, Clothes Saved in Multiplayer & Solid Cars', s: 'The Cosmetics Shop now shows real 3D previews of each gun, with a clean button layout, so you can see it before you equip it. Your character\'s clothes now save properly and show up when you play Online Multiplayer. Cars are now solid, so players can no longer walk through them' },
  { ic: '📱', b: 'Smoother iPhone Online Multiplayer & Friend Room Join Fix', s: 'Online Multiplayer uses about half the memory it did, so iPhones no longer get kicked out during busy fights with lots of players, cars and zombies. Fixed the freezes when the first gun shot or a grenade went off, graphics stay sharp instead of getting blurry mid-game, and typing a 4-digit code to join a friend room works again' },
  { ic: '🧟', b: 'Throwing Zombies Removed from Online Multiplayer', s: 'Acid-throwing Spitter zombies no longer appear in Online Multiplayer, including free roam, horde nights, infestations, and co-op town missions. Story Mode and Survival still have them' },
  { ic: '📦', b: 'Upgraded Online Multiplayer Air-Drop Supply Crates', s: 'Air-drop supply crates in Online Multiplayer now drop guns, melee weapons, generous ammo, and health supplies (med kits, bandages, canned food), and your weapon bar and Medkit button update right away when you open one' },
  { ic: '🔌', b: 'Online Multiplayer Stability & Disconnect Fix', s: 'Fixed players getting dropped out of Online Multiplayer: memory is now cleared between matches, the game no longer reloads itself while you are in the lobby or loading, graphics step down to low-memory mode after a crash, and connections are smoother with 3 or more players. Your player also stays in the game during brief app switches' },
  { ic: '📲', b: 'Get the App Moved Under QR on the Home Screen', s: 'The Get the App button now sits right under the QR button on the Home Screen, stacked with Messages and QR on the top-left for a cleaner layout' },
  { ic: '📱', b: 'Share QR Code on the Home Screen', s: 'Tap the small QR button on the Home Screen to open a scannable QR code for After the Quiet. Friends can scan it with their phone camera to open the game, or you can tap Copy Link or Share to send it to them' },
  { ic: '💊', b: 'Medkit Button No Longer Covered', s: 'Fixed the Server Status pill in Online Multiplayer and the Lv level badge covering the Medkit button under your health bar. The Medkit button now always stays fully visible and easy to tap in Story, Survival and Online Multiplayer' },
  { ic: '🧟', b: 'Faster Dead Zombie Cleanup & Online Multiplayer Stability', s: 'Dead zombies are now cleaned up much faster: bodies lie on the ground for about 6.5 seconds and sink away by 8 seconds. In Online Multiplayer, no more than 6 dead zombie bodies stay on the ground at once, and the oldest are removed first during big fights. Memory no longer builds up when lots of zombies are killed, zombie textures no longer break, and Online Multiplayer sends fewer updates when you hit zombies, for smoother play with lots of players' },
  { ic: '📲', b: 'New "Get the App" Button on the Home Screen', s: 'Tap the Get the App button on the Home Screen for step-by-step instructions to install After the Quiet on your phone. iPhone: open it in Safari, Chrome, or Edge, tap Share, then Add to Home Screen. Android: open it in Chrome, Samsung Internet, Edge, or Brave, open the browser menu, then tap Install app or Add to Home screen, or download the Android APK' },
  { ic: '🛡️', b: 'Easier Create Clan Screen', s: 'Clan tags are now a short 2–3 letters or numbers, and the tag box fills itself in from your clan name (Quiet1 becomes QUI). Creating a clan now costs $10,000 in-game cash, and the Create Clan screen fits cleanly on phones held sideways, with the tag box and join options fully visible' },
  { ic: '💊', b: 'Dead Zombies Drop Ammo & Health in Online Multiplayer', s: 'In Online Multiplayer, some dead zombies now drop ammo, health or a med kit, just like Story Mode. Walk over a drop to collect it, and drops that are left behind disappear after about 26 seconds' },
  { ic: '🧪', b: 'Slower, Fairer Spitter Zombies', s: 'Spitter zombies now spit more slowly, about every 5 seconds instead of every 4, and take longer to get ready before their first spit. Their wind-up is easier to see and the acid glob flies slower, so you have more time to dodge. Applies to Online Multiplayer, Story and Survival' },
  { ic: '🎯', b: 'Normal White Crosshair & Headshot Decapitation in Online Multiplayer', s: 'In Online Multiplayer your gun crosshair now stays the normal white + while you shoot, with no orange flash, and guns aim exactly like Story Mode. Shooting the head off a lower-end zombie (walkers, runners and night runners) pops its head off and kills it instantly; tougher zombies and bosses stay tanky' },
  { ic: '🪦', b: 'Multiplayer Body Cleanup & Memory Fix', s: 'In Online Multiplayer, dead zombies now lie on the ground briefly, then sink into the ground and disappear within about 8 seconds. Dead players sink away after 9 seconds and come right back when they respawn. Nametags no longer leak memory when players join, leave or rank up' },
  { ic: '🚗', b: 'Zombies Damage Cars in Online Multiplayer', s: 'In Online Multiplayer, zombies now claw, spit at and slam the car you are sitting in. A car health bar shows while you drive; a badly damaged car smokes, and if it is wrecked you are thrown out and the car recovers on its own' },
  { ic: '🩹', b: 'Separate Medkit Button', s: 'The medkit is no longer in your gun loadout: it has its own Medkit button, top-left under your health bar. Tap it (or press H) to heal +50 with the 3D med kit, and your gun comes straight back. Works in Story, Survival and Online Multiplayer' },
  { ic: '📶', b: 'Live Server Connection Status Pill', s: 'Online Multiplayer shows a small Server pill under your level badge: ● Good, ● Low, ● Bad or ● Offline. Tap it to see your exact ping' },
  { ic: '🎯', b: 'Manual Aim Restored (Auto-Aim Removed)', s: 'Auto-aim and auto-lock are completely gone in Online Multiplayer: guns, melee and the camera now aim exactly where you point, just like before' },
  { ic: '📳', b: 'No Screen Shake & No Vibrations', s: 'The camera no longer shakes during explosions, crashes or hits, and your phone no longer vibrates from button taps, impacts or notifications' },
  { ic: '🧗', b: 'Jump Fix & Obstacle Climbing', s: 'Jumping works again in Online Multiplayer, and you can now hop up onto crates, dumpsters, benches and parked cars, then walk off and drop' },
  { ic: '⚙️', b: 'Auto / Low / High Graphics', s: 'Graphics Quality now defaults to Auto, which picks the smoothest setting for your device. Choose Low or High anytime in Settings' },
  { ic: '💬', b: 'World Chat & Quick Team', s: 'A live chat bar on the title screen with World, Friends and Clan tabs, plus open games you can Join, Team Up or Quick Join' },
  { ic: '🏆', b: 'Full-Screen Leaderboard & Endless Survival', s: 'A roomier leaderboard with Best Wave, Kills, Headshots, Level and Clans tabs, and Survival waves that keep going with no wave cap' },
  { ic: '🏠', b: '3D Waiting Lobby', s: 'See everyone in 3D before a match: levels, clan tags, dances, invites and a 3-2-1 start' },
  { ic: '🎙️', b: 'Voice Chat', s: 'Talk to your squad in multiplayer: mic on/off, push-to-talk, mute, block or report' },
  { ic: '⭐', b: 'Level 1000 Ranks', s: 'Climb to Lv 1000 with new legend tiers. Everyone’s level shows in lobbies. Clans unlock at Lv 10' },
  { ic: '🩹', b: 'Equip Med Kits', s: 'Hold a med kit, heal while running, heal teammates, and find med kits and medical air drops' },
  { ic: '🪵', b: 'Board Up Doors & Windows', s: 'Nail planks on doors and windows in Quiet Falls. Zombies break them, you rebuild' },
  { ic: '🧱', b: 'Walls Block Zombies', s: 'No more spit or bites through walls. Crouch behind cover to stay hidden' },
  { ic: '💇', b: '128 Reworked Hairstyles', s: '72 men’s and 56 women’s 3D styles, with filters in the character creator' },
  { ic: '📱', b: 'Smoother Phone Screens', s: 'Cleaner menus on small and rotated phones, and friendlier offline messages' },
];
const LSo = () => { try { return localStorage; } catch (e) { return { getItem: () => null, setItem: () => {}, removeItem: () => {} }; } };
const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const curVer = () => { try { return String(window.ATQ_VER || '').trim(); } catch (e) { return ''; } };
export const lastSeen = () => { try { return LSo().getItem(WN_KEY) || ''; } catch (e) { return ''; } };
export function markSeen() { const v = curVer(); if (v) { try { LSo().setItem(WN_KEY, v); } catch (e) { /* private mode */ } } }
/** True for a player with no history at all (fresh install): no save and no Starter Pack claim yet. */
function brandNew() { try { const L = LSo(); return !L.getItem('atq3_save') && !L.getItem('atq3_save.bak') && !L.getItem('atq.welcome.v1'); } catch (e) { return false; } }

let panel = null;
function ensurePanel() {
  if (panel) return panel;
  panel = document.createElement('div'); panel.id = 'whatsNew'; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', "What's New");
  document.body.appendChild(panel);
  panel.addEventListener('click', e => { const t = e.target && e.target.closest ? e.target.closest('button') : null; if (t && t.id === 'wnGotIt') { e.preventDefault(); closeWhatsNew(); } else if (e.target === panel) closeWhatsNew(); });
  return panel;
}
function render() {
  if (!panel) return;
  const v = curVer();
  panel.innerHTML = `<div class="wnCard"><div class="wnHead"><div class="wnTitle"><h2>What’s New</h2><span class="wnBy">After the Quiet · Lone Keem Studios</span></div>${v ? `<span class="wnVer" id="wnVer">v${esc(v)}</span>` : ''}</div>
    <ul class="wnList">${HIGHLIGHTS.map(h => `<li><i aria-hidden="true">${h.ic}</i><div><b>${esc(h.b)}</b><span>${esc(h.s)}</span></div></li>`).join('')}</ul>
    <div class="wnFoot"><span class="wnMsg">Thanks for playing! Find this anytime in Settings → What’s New.</span><button type="button" class="wnGot" id="wnGotIt">Got it</button></div></div>`;
}
export function openWhatsNew() { ensurePanel(); render(); panel.classList.add('on'); markSeen(); try { window.__atq && window.__atq.audio && window.__atq.audio.ui && window.__atq.audio.ui('open'); } catch (e) { /* sfx */ } }
export function closeWhatsNew() { if (panel) panel.classList.remove('on'); markSeen(); }
export const whatsNewOpen = () => !!(panel && panel.classList.contains('on'));

const CSS = `
#whatsNew{position:fixed;inset:0;z-index:97;display:none;align-items:center;justify-content:center;background:rgba(2,8,4,.86);padding:max(6px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));box-sizing:border-box}
#whatsNew.on{display:flex}
#whatsNew .wnCard{width:min(720px,96vw);max-height:100%;overflow:auto;display:flex;flex-direction:column;gap:9px;background:linear-gradient(170deg,rgba(14,34,22,.98),rgba(8,20,13,.98));border:1px solid #7fd49a;border-radius:14px;padding:12px 16px;box-sizing:border-box;color:var(--tx,#e6efe8);box-shadow:0 0 0 1px #0008,0 10px 36px #000b,0 0 24px #7fd49a22}
#whatsNew .wnHead{display:flex;align-items:center;justify-content:space-between;gap:10px}
#whatsNew .wnTitle{display:flex;flex-direction:column;gap:1px;min-width:0}
#whatsNew h2{margin:0;color:#9be37a;letter-spacing:.05em;font:800 20px/1.15 system-ui,sans-serif;text-transform:uppercase}
#whatsNew .wnBy{font:600 11.5px/1.2 system-ui,sans-serif;color:#c9a227;letter-spacing:.04em}
#whatsNew .wnVer{flex:none;padding:5px 12px;border-radius:999px;background:linear-gradient(#ffd34a,#e0a91f);color:#1b1404;font:800 14px system-ui,sans-serif;border:1px solid #ffd34a;box-shadow:0 0 12px #ffd34a44}
#whatsNew .wnList{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:1fr 1fr;gap:7px}
#whatsNew .wnList li{display:flex;align-items:center;gap:9px;padding:7px 9px;border-radius:10px;background:rgba(0,0,0,.3);border:1px solid #2f6b45;min-width:0}
#whatsNew .wnList li:first-child{border-color:#9be37a;background:rgba(47,107,69,.32)}
#whatsNew .wnList i{flex:none;font-style:normal;font-size:22px;line-height:1;width:30px;text-align:center}
#whatsNew .wnList div{display:flex;flex-direction:column;gap:1px;min-width:0}
#whatsNew .wnList b{font:800 13.5px/1.2 system-ui,sans-serif;color:#ffd34a}
#whatsNew .wnList span{font:11.5px/1.25 system-ui,sans-serif;opacity:.88}
#whatsNew .wnFoot{display:flex;align-items:center;gap:10px}
#whatsNew .wnMsg{flex:1;font:12px/1.35 system-ui,sans-serif;opacity:.85}
#whatsNew .wnGot{min-height:46px;padding:6px 30px;border-radius:10px;border:1px solid #9be37a;background:linear-gradient(#8ee07a,#3f9a55);color:#06200f;font:800 16px system-ui,sans-serif;cursor:pointer;margin:0;width:auto;white-space:nowrap;box-shadow:0 0 14px #7fd49a55}
@media (max-height:430px){#whatsNew .wnCard{padding:8px 14px;gap:6px}#whatsNew h2{font-size:17px}#whatsNew .wnList{gap:5px}#whatsNew .wnList li{padding:5px 8px}#whatsNew .wnList i{font-size:19px;width:26px}#whatsNew .wnList b{font-size:12.5px}#whatsNew .wnList span{font-size:11px}#whatsNew .wnGot{min-height:44px}}
@media (max-width:620px){#whatsNew .wnList{grid-template-columns:1fr}}`;

const visible = el => { if (!el || el.classList.contains('hidden')) return false; try { const c = getComputedStyle(el); return c.display !== 'none' && c.visibility !== 'hidden'; } catch (e) { return true; } };
const qsHas = re => { try { return re.test(location.search); } catch (e) { return false; } };
const BLOCKERS = ['#gateIntro', '#gateAge', '#gateAgree', '#gateKids', '#warning', '#accountGate', '#charSel', '#prof', '#mpc', '#online', '#tutOffer', '#mpRejoin', '#stage:not(.hidden)', '#welcomePack.on', '#loginRw.on', '#settings:not(.hidden)'];
let autoDone = false, clear = 0;
function autoOpen() {
  if (autoDone || whatsNewOpen()) return;
  const force = qsHas(/[?&]whatsnew=1\b/);
  if (!force) {
    if (typeof navigator !== 'undefined' && navigator.webdriver) { autoDone = true; return; }
    if (qsHas(/[?&](nowhatsnew|noprologue|prologue|step|god)\b/)) { autoDone = true; return; }
    const v = curVer(); if (!v || lastSeen() === v) { autoDone = true; return; }
    if (!lastSeen() && brandNew()) { markSeen(); autoDone = true; return; } // fresh install: Starter Pack + Tutorial come first; next update shows it
  }
  if (!visible(document.getElementById('title'))) { clear = 0; return; }
  if (BLOCKERS.some(q => visible(document.querySelector(q))) || document.querySelector('.gate:not(.hidden), #gate:not(.hidden)')) { clear = 0; return; }
  if (++clear < 3) return; // title has been clear for ~3 s (lets the Starter Pack / Daily Rewards / Tutorial claim the screen first)
  autoDone = true; openWhatsNew();
}

export function initWhatsNew() {
  if (document.getElementById('wn-css')) return;
  const st = document.createElement('style'); st.id = 'wn-css'; st.textContent = landCss(CSS); /* v1.9.209 QA: rotated-portrait copy, see landCss.js */ document.head.appendChild(st);
  const b = document.getElementById('btnWhatsNew'); if (b) b.addEventListener('click', () => openWhatsNew());
  const ai = setInterval(() => { autoOpen(); if (autoDone) clearInterval(ai); }, 1000);
  if (typeof window !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
    window.__atqWhatsNew = { open: openWhatsNew, close: closeWhatsNew, isOpen: whatsNewOpen, lastSeen, reset: () => LSo().removeItem(WN_KEY), HIGHLIGHTS };
  }
}
