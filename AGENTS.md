# water-taxi

Browser-based online water taxi game. Players will pick up customers at one
point and ferry them to another. Current focus is the **water and boat
physics**, built from `water-physics-recreation-plan.md`.

## Status

Phases 1–7 of the plan are implemented: Gerstner waves, point-sampled
buoyancy, the outboard boat with thrust, a Kelvin-style wake felt by the
physics and drawn on the GPU, floating debris, and an orbit chase camera.
**The river is the real one** (`shared/shore.ts`: `shoreAt` metres to the bank, `BANK`, `ISLES`, `ENDS`; traced from OpenStreetMap by `tools/trace_river.py` into `shared/river.json`, credited in README): boats, routes, land, maps, crocodile and flight all ask that one field, so never bound the river by a box or circle. North is -x (the city), down river is -z, about .42 of life size; maps are north up. The 17 villages stand where they do in life (`at`, `turn` in `tools/design_villages.ts`), except home.
Gameplay is built too: customers wait at the Tambing stairs, get off when
she touches them, board when picked, and score by fare in B$ (B$1 + B$0.50 per 100 m between Tambings, plus a tip
for quick rides). Tambings carry real Kampong Ayer names (Kg Lurong Sikuna,
Kg Sungai Kebun…). Most trips cross between the villages and **the city shore**: Yayasan,
Waterfront BSB, Dermaga Diraja, Jeti Residency, Tamu Kianggeh up its canal, and the eco corridor with Jeti Darussalam up the Sungai Kedayan (`CANALS`, `upCanal` in `shared/islands.ts`; add jetties at the end of `CITY_DOCKS` with their `cityLayouts` entry) (plan, jetties, walls and walks in `shared/city.ts`,
drawn by `client/city.ts`; `worldDocks`/`worldLayouts`/`worldCollision` join both sides).
Yayasan's landing is a 34 m flight of river steps (`Dock.half`, `RIVER_STEPS`): a boat lands anywhere along it (`alongStair`).
After dark **by the device's real clock** (`isNight`, never the hour picked in Time) fewer customers come and pay more (`NIGHT` in `shared/game.ts`).
**Home** (`shared/home.ts`: house, islet, jetty berths, `walk`/`blocked`, all in home axes; drawn by `client/home.ts`; rooms are `HOUSE_WALLS` plus `WING`, and whatever stands there is in `FURNITURE`) is on its own islet (`ISLET`) in the bay by the RIPAS bridge: `moor()` puts the player ashore on foot (`ashore` in `client/main.ts`), `castOff(hull)` sails another of her boats.
Boats not in use wait there with their own engine, paint, fuel and hull (`Rig.parked`, `takeOut`). Offline only.
**Stepping ashore** (`shared/town.ts`: `TOWN` is the ground and what is in the way over the walkways, the city, its bridges and every dock's steps; `stepOff`/`stepAboard`/`townPanel` in `client/main.ts`): the same `Ashore` as at home but in the world's axes, with `ashore.town` set; ask `homeOnFoot()` for anything that is only at home. Landmarks shaped after photographs, in their real order along the river: `MERCU`, `HUB` (the museum), `TENTS`, `PARK`. What stands in the city is listed in `shared/city.ts` (`OFFICES`, `STALLS`, `SPANS`, `ROAD`…), for drawing and walking alike. The blue `CAR` by Yayasan offers Round Bandar, another maker's game (`openDrive`): link to it, never copy its models or art (`Panel.preview` shows its share picture straight from its site). Offline only.
**Chickens** (`shared/chickens.ts`: `stepHen`, `restock`, the jump `leap`/`stepLeap` on the ragdoll of `shared/ragdoll.ts`, `pace` the slow motion; `jumpNow`, `stepJump`, `drawHens`, `coopPanel` in `client/main.ts`; drawn by `client/chickens.ts`) run loose at home and are caught only by a hand touching one in a jump; those in the cage (`COOP`) are `rig.coop`. A copy of the jump is played ahead to know whether it will catch, so nothing in `stepOnce` may use `Math.random`: each hen has her own `dice`.
**Coconut palms** (`COCONUTS` in `shared/home.ts`; `shared/climb.ts`: `Palm` the spring a climber's weight bends, `Climb` with its four `limbs`, `lift`/`drag`/`stepClimb`, `clingPose`; `climbNow`, `stepClimbing`, `drawPalms`, `climbPanel` in `client/main.ts`; drawn and bent on the GPU by `client/palms.ts`; `#climb` holds a handle per limb and `body.climbing` hides the rest): one limb off the trunk at a time, two slip, three fall as a `jump` that `fell`. The 26 m one is the lookout: `strideOn` hauls him further per move, and sitting on it thins the haze (`setLookout`). A coconut is the `kelapa` of `CATCHES`, sort `fruit`, never on a line. Offline only.
**The land's look** is bright and soft: `GREENS`, `lawn` with its worn paths (`BARE`) and `tufts` in `client/landmarks.ts`, `COATS.Leaf` in `client/weather.ts`, light levels in `client/scene.manifest.json`, shade never black (`shadow.intensity`). Keep contrast low; no near-black greens. The city and the home island wear the village's materials and palette: in `client/city.ts` pick a `Kit` layer per surface (`LAYERS`: `wall`, `board`, `stone`, `roof`, `tile`, `wood`, `leaf`, `grass`, else `solid`; coats by `town` in `client/weather.ts`), and hang windows, hoods and coolers with `casement`/`cooler`; no large flat-coloured faces. The pontoons (`client/harbour.ts`) are built from the same `Kit`; `raise(k, scene, lift)` draws one. The village workshops (`Service.house`, `BENGKEL` in `shared/harbour.ts`, drawn by `client/bengkel.ts`) are timber houses at the open end of a village walkway (`house.end`), joined to it by a bridge one can walk (`walksOf`), with a garage a boat sails into: keep its water and mouth clear, and never put one in a channel.
**The High picture** is the realistic one (`quality === 3`, `dress` in `client/ocean.ts`): light from a small cube of the sky (`makeSkyLight`), corner shade, glow and tone mapping after the scene (`makeFilm`, both `client/realism.ts`), and `#ifdef RICH` in the coats and the water (`setRich`). Anything new that is seen close needs a `coat` (boats `PAINT`, people `CLOTH`) or it stays flat there. A phone gets it only by asking; desktops start on it and step down.
**Light water** (Settings > Water; `auto` is light with the lightest picture; `lightWater`, `paintWaves` in `client/main.ts`): `setSea(share, true)` keeps the first `LIGHT_WAVES` and no wake is felt, other boats take coarser steps (`FAR_LIGHT`), flotsam three steps at once; `setLightWater` draws it (`#ifdef LIGHT`, coarser sheet, slopes per vertex). What is drawn must stay what boats float on; online the physics stays full. Measure with the game's `__taxi.fastForward`: about 0.2 ms a step against 0.95.
**Races** against AI boatmen (`shared/race.ts`: courses, A* route, `drive`) start on the water: rivals
wait at each start, sailing up offers to join. New courses go at the end of `COURSES` (rooms use the index), and one whose track changes gets a new name (best times are kept by it). Rivals keep close to the player (`keenness`), go faster in a boat's wake (`inTow`, `TOW`, the player too), turn back for a gate they missed, and are set back on the course when wedged or capsized; prizes are `prizesOf`, by the course's `purse`. A course with a `craft` lends everyone that boat (`borrow`/`giveBack` in `client/main.ts`; the save never sees the loan) at `racePower`.
**The jet ski** (`HULLS.jetski`, `client/jetski.ts`) is `ridden`: `balance` in `shared/boat.ts` leans, steers and levels her, `FloaterSpec.slap` throws her off wave faces, `Body.air` counts seconds aloft and `BOOST` rewards a long jump. Ramps (`shared/ramps.ts`) are water to a hull: wrap any `WaterFn` that boats sail on in `overRamps`.
**The water hoverboard** (`HULLS.hoverboard`, `client/hoverboard.ts`) is a `gift`: never for sale, listed (`boatsFor`) only once owned, got from the button under lordsayur's billboard message (`Ad.gift`, `accept` in `client/main.ts`). She `hovers` by `FloaterSpec.offset`, is `ridden` like the jet ski, and her rider stands (`mount('board')`).
**The seaplane** (`HULLS.seaplane`, `wings`; `shared/plane.ts`: `stepFlight`, `poseFlight`, `worldBelow` is what she must clear, 0 where she can land; model `client/seaplane.ts`) is a boat until `flight` in `client/main.ts` is set (`toggleFlight`, `stepPlane`): then that moves her body and nothing on the water touches her, so whatever goes by where the boat is asks `flight` too. Tourists who have `flown` pay `ALOFT.fare` times as much. Offline only.
**The regatta race** goes by the drum (`shared/regatta.ts`: `strike` on the beat, unison, breath, three paces; `#crew` on screen).
**Races among friends** (rooms only, not the server): the host calls one, `Room` gathers, lines up, holds, times the gates and sends `RaceState`; the client shows it as an ordinary `Race` (`onRace`). **Other traffic** (`shared/traffic.ts`: rival taxis, `TAXIS` with each one's pace, engine and greed, that take the same
customers, fishers, river police, towing launch, and a regatta crew who rest up north and every few minutes practise along the city front, `PRACTICE`, with a child dancing on the bow: `dance` in `client/people.ts`) sails the player's own physics: `helm()` works throttle and tiller along a route, the tow rope is a spring, far boats take coarser steps; only the cruise ship is on rails. Both are offline only.
**Fishing** (`shared/fishing.ts`: `CATCHES` with price, fight and `where` per area, `areaAt`, `bite`, the line's fight in `stepLine`, `Hoard` saved as `rig.hoard`; rod, float and buttons in `client/fishing.ts`, models in `client/catches.ts`): F or 🎣 from a stopped empty boat's foredeck or on foot at home (`toggleFishing`, `stepFishing`), sold when docked at Tamu Kianggeh, shown at home in the cabinet (`niche`) or put down anywhere (`restAt`), page `paintCatch`. Nobody else sees it online.
**Fire** (`shared/fire.ts`: `catches` a hard knock, `stepFire`, `douse`; `fires`, `ignite` and the fire boat `brigade` in `shared/traffic.ts`; `catchFire`, `stepMyFire`, `stepFireman`, `drawFires` in `client/main.ts`; flames, smoke and hoses are kinds of point in `client/splash.ts`; her model and guns `bomba`/`playHoses` in `client/patrol.ts`): after one a boat is `charred` and fit only for the workshop, the player's is towed there. Offline only, never in a race.
**Careers** (`shared/careers.ts`: `CAREERS`, `PERMITS`, `CLOSED` waters, `PAY`, `BOOKING`; saved as `rig.papers`): the river police, the fire brigade and the river assistance are trained for at their own station (`SERVICES`, drawn by `client/stations.ts`, `stationPanel`) and changed under Work on the phone (`paintWork`, `changeJob`, `become`; `serving()` is any of them). Tasks are offline only. Police: `toggleScope`/`lookThrough` the binoculars, `suspects`, `checkBoat`, `faultsOf`, `poacher`. Fire: `dispatch` gives a boat, or a house, kitten or snake (`shared/calls.ts`); `aimHose` puts the water where he looks, `findPerch` finds the roof, the snake borrows the camera's buttons (`#shoot`, `snaring`). Assistance: `strand`, `helpHer`, `stepCasualty`, `workRope`. As a taxi: tourists and trade goods need permits (`lacking`, `meetPolice`), visitors write (`stepBookings`, `bookTour`; an offer is a `Thread` in Messages, answered by tapping a reply: `shared/visitors.ts`, `answerVisitor`, `paintChat`), goods take the last seats (`shared/goods.ts`, `stow`, `stepGoods`; carried piece by piece by people at the landing, `stepPorters`, drawn with the pile there by `drawPorters`: a `Load` is aboard by `aboardOf`, paid when its last piece is up the steps, and given back if she leaves before it is all aboard; food borrows the same porters for show). Buoys and ladder are `client/duties.ts`, the fireflies `client/fireflies.ts`.
**Parties and bulk** (`PARTY`, `partyFor`, `headsOf` in `shared/game.ts`): one `Customer` with a `party` leads it; count seats, vests and fares by `headsOf`, never by customers. The rest are instanced (`client/party.ts`, `drawParties`). The big hulls are `ferry` and `barge`; what is fitted inside is `rig.inside` (`INSIDES`, `insideOf`, `seatsIn`, `holdIn`, `treatOf`, `haulageOf` in `shared/rig.ts`): ask those for room, not the hull. **Food delivery** (`shared/food.ts`, app `laparku`: `stepFood`, `offerPanel`, `paintFood`; saved as `rig.papers.food`) is done in the player's own boat beside the taxi work, takes no seats. Offline only. **Requests** (orders, visitors' calls) are never a panel over the river: `summon(page, secs)` shakes the phone button and puts the count on it and on the app (`data-count`), `request` draws the card to answer.
**Places for visitors** (`shared/places.ts`: `PLACES`, plans of floors and walls in `PLANS`, `KINDS` with what guests pay; drawn by `client/places.ts` in the same `Kit` as the pontoons): restaurants and homestays at the open end of a village walkway, resorts with landings of their own (`RESORT_DOCKS`, always the last docks). `DockLayout.place`, `Customer.place`, `VISITING`/`GUESTS` in `shared/game.ts` send tourists there and back. Their people are instanced (`client/guests.ts`), never baked in.
**The player's village** (`shared/kampong.ts`: `BUILDINGS`, `construct`, `hire`, `takings` by the clock, `settleIn`; saved as `rig.company`; drawn by `client/kampong.ts`, page `paintVillage`): ten plots along a walkway from the deck of their house (`STREET`, `GROWN` in `shared/home.ts`; `reserved()` keeps other boats' routes out). A house lets one of the rival boatmen be hired: `CUT` of what he really earns goes in the till (`listenToTaxis`). `showKampong()` after any change. A new kind of building is a `BuildKind` with a plan and a function in `client/places.ts`. The mosque keeps its own look: no design on it. Offline only.
Geometry drawn to a point has no normal and shows black in the water's mirror: keep every sheet some width.
**Her own design** (`style.drawing`, one per boat; tools and packing in `shared/drawing.ts`, pad and bucket in `client/pad.ts`) goes on the flag and wherever `style.marks` says (`MARKS`, `markBlocked`; `marked` in `client/boatModel.ts`: one mesh and one texture for all). An imported picture is cut to the pad's colours on the device, never sent as a file; `MAX_DRAWING` must fit the server's `maxHttpBufferSize`.
**Si Buaya**, the crocodile (`shared/croc.ts`: `HAUNTS`, `stepCroc` with what is `Around` him and the `CrocEvent`s it gives, `stepSwim` for the player as him; `stepBuaya`, `nudge`, `victims`, `ngap` in `client/main.ts`; model and warning boards `client/buaya.ts`): takes slippers and fish, never people; noise sends him off, `Customer.bomoh` calms him till midnight (`bless`), `wild` tour stops follow him, `snatch` puts him on a fishing line, police see him home. "mau buaya" makes the player him: a `Bird` with `swim`, so whatever asks `bird` holds for both. Offline only (`GameState.croc`).
He lives in Paya Bakau (`SWAMP` and the last six `ISLANDS`); with tourists aboard he is shy (`Croc.wary`, `SHY`, `quiet`).
**Pictures** (`PICTURES`, `SHOTS`, `PORTRAIT` in `shared/tours.ts`, taken in `stepTours`): a boat has to lie still at each stop, or creep up on the crocodile; then they may `ask` for one of themselves (`pose`, `shutter`, `stepShoot` in `client/main.ts`, `#shoot`; `#lens` is the bar under the job).
**The royal jong** is `JONG` (`shared/islands.ts`), drawn by `client/jong.ts`. **Big ships** (she and the cruise ship) lie on the water by `shipLie` (`shared/waves.ts`, with `WIND` and `gust`), put there each frame by `lay` in `client/river.ts`; sails and flags are `Cloth` (`client/cloth.ts`, blown on the GPU).
**Getting on and off** (`shared/boarding.ts`: `stepBoarding`, `inBoat`): nothing ties the player's boat to a stair. `backwash` and `blow` work her off, throttle against the steps holds her (`FENDER` friction in `collideWalls`), and whoever is between seat and stair is an upright pendulum (`stepBalance` in `shared/ragdoll.ts`) on a floor that moves: `slipped` is a ragdoll in the river (`slip`, `stopStair` in `client/main.ts`). Never add a lock or an assist, except in **arcade** (Settings; `GameState.arcade`, `ARCADE` in `shared/game.ts`, `ropeIn` in `shared/docks.ts`; alone only): more and more patient customers who board by themselves, nobody slips, the boat lies still with the throttle shut. Customers are picked from the water (`hail`, `HAIL`, `takePanel`; `pick`/`call`/`release` in `shared/game.ts`): nobody moves until the list is folded away, then they come `MEET` down the steps (`Customer.down`) and `stepGame` boards them once she touches; rivals leave them alone. By touch the list is a slim row (`Panel.tray`) that folds to a pill: keep the stairs in sight. Offline only; online they cross by the clock. `ON_STAIR` and `IN_BOAT` in `shared/game.ts` time the step for the physics and the drawing alike.
**The weather** (`shared/sky.ts`: `WEATHERS`, `nextWeather`, `stepAir`; `stepWeather`, `seaShare` in `client/main.ts`): five kinds, picked under Settings or Time (`.weathers`); `air.sea` drives `setSea` and `setSwell` together, alone on the river only. `setAir`/`setFlash` in `client/ocean.ts` draw it. `setWind` (`client/cloth.ts`) blows on all that gives, on the GPU: sails and flags, and by `sways` (`client/weather.ts`, a `Sway` per kind) trees, grass, and the village's poles with their wires (the vertex's `flex`, set by `flexOf` in `client/villageScene.ts`). **Flags are cloth** (`shared/flag.ts`: a net held along its pole, `stepFlag`; `client/flag.ts`: `flagMesh` for a new one, `flyFlags` moves the nearest in sight, `FLAGS` in `client/main.ts` says how many per picture, none on the lightest; `unfurl` takes Brunei's off the village model); only the big ships' stay on the GPU. **Fog and glare per picture**: High marches through the fog with the sun's shadow map (`march` in `client/realism.ts`), Medium sums an even layer from the depth (`layer`), the two lighter ones thicken the haze (`thicken`) and lay `dazzle` over the screen, with nothing to hide the sun. `faceSun` closes the exposure against a low sun at every level.
**People aboard** (`shared/ragdoll.ts`: `jolt` is the push they feel, `stepSway` leans them, `stepGrip` says when one is thrown, `Doll` the ragdoll until they float; `Person.sway`/`limp` in `client/people.ts`; `shake`, `tumble`, `overboard` in `client/main.ts`). Capsizing throws everyone, the boatman too (`mySwim`). What passengers say is `GRIPES`/`complain`, customers `SHOUTS` (**only those aboard and the nearest stairs within `EARSHOT` get a bubble**, `calls`; rivals have none; names float only within `NAMED`/`BOUND` of the boat, `LANDMARKS`), news in `shared/gossip.ts` (`spread` starts it at the nearest stairs, `carry` takes it along with passengers, `rumour` picks what to say; `TIPS` are hearsay about features the player has not tried, `tips()`: **add one for a new feature**): Brunei Malay, short, funny, with an emoji. Change `EASY` or the grip rates only with `tests/ragdoll.test.ts`, which rides each hull.
**Fittings** (`FITTINGS` in `shared/rig.ts`: handrails go into `stepGrip` by `holdOf`, fins are `steady` in `shared/boat.ts`), the anchor (`anchored`, `dropAnchor`) and calm water (`setSea` with the drawn `setSwell`, `paintWaves`): the last three offline only, since online the host moves every boat. `viewLocked` keeps drags from turning the view at the helm.
**berangan** (`shared/berangan.ts`; saved as `rig.berangan`, app `paintBerangan`): a made-up telecom's cashless payment, off until joined; `Customer.cashless` board nobody else (`cannotPay`), and it keeps `FEE` of those fares. Keep its look unlike any real telecom's (no orange, no circles).
**The boat's keep** is `shared/rig.ts` (`HULLS`, fuel, engines, roofs, vests, fines, prices, loans: money below zero, no limit, for fuel and repairs only), served at the pontoons in
`shared/harbour.ts` (which also has the services' stations); saved as `water-taxi:career`. A hull is the standard one stretched (`shapeHull` in `shared/boat.ts`, carried as `Body.hull`); ask `powerOf`, `hasRoof`, `tankOf` (`TANKS`, bigger ones for every boat) and `seatsOf` rather than reading engine, roof or seats, since the cruiser has her own canopy and the regatta boat is paddled (`HullKind.paddled`, crew in `client/boatModel.ts`). **Jong Batu**, the rock of the legend, is `JONG_BATU` in `shared/islands.ts`, drawn by `client/jongBatu.ts`. Tourists (`shared/tours.ts`), people overboard and refusing an open
boat in the rain are rules in `shared/game.ts`. `client/river.ts` draws boats, ship and race gates, `client/harbour.ts` the pontoons
(hoops mark race gates only; starts get flags); `client/labels.ts` shout bubbles and floating names;
`client/climate.ts` rain and birds; `client/monkeys.ts` the bekantan on three islets, perched by `perches` in `client/landmarks.ts`. **Looks** (paint, stickers, words, neon, props) are `rig.style`, put on by `taxi.wear(look)` from `STICKER_ART`/`PROPS` in `client/boatModel.ts` and chosen only at a workshop (`paintYard`: a tab per kind, each thing a `Good`; a tap holds it up on the boat as `trial`, a copy of the rig, and only `#deal-yes` pays; anything about her looks asks `fitted()`, sailing asks `rig`); pictures of the models come from `client/studio.ts` (the game's renderer, a corner of its canvas, one a frame); hand drawings are text (`shared/drawing.ts`), drawn in `client/pad.ts`, shown by the `banner` prop and `own` sticker; wear and tear shows from `wearOf(hull)`; some `STICKERS` are earned by races and tours. Online the `look` message (checked by `readLook`) shows it all to the others and gives the server her hull and engine. Speaker and horn are `client/radio.ts`. **The app**: `client/app.ts` (install, landscape), `client/keep.ts` (Backup page: progress as a code to paste elsewhere, since an iPhone's installed app does not share Safari's storage; `STEPS`, the Install page's steps and drawings per device, shown until installed: `body.uninstalled`), `saveCareer` (a tab that is `outOfDate` never writes over another's newer save), `client/sw.js` with its file list written by `vite.config.ts` (offline play, production builds only; a new build is fetched in the background, `updateReady` then offers a reload, and `forceUpdate` in Settings throws the kept copy away). **CrazyGames** (`npm run build:crazygames`, upload `dist/` zipped): `PORTAL` (`client/portal.ts`) switches off outside links, installing, the service worker, full screen, Waktu and feedback; gate anything new of that kind with it, never a separate branch. **Visitor count**: Cloudflare Web Analytics, published build only (`VITE_ANALYTICS` in `pages.yml`; `countBtn` in `client/main.ts` is the off switch; browsers run by a script, `navigator.webdriver`, are never counted: keep tests of the live page that way). **Messages**: `client/news.ts` (Inbox and the banner, hard-coded until Supabase), `client/releases.json` (**add an entry for every release players should hear of**: it is the Inbox's What's new, the version in Settings and the GitHub release made by `pages.yml` on a `main` push), `client/pane.ts` (shows untrusted HTML safely; links ask first). The police look once at a save from before (`audit` in `shared/rig.ts`, `rig.audited`) and fine what is over B$10,000. `client/mama.ts` is the cheat: in Messages, "minta" and a number gets that many B$, at most 10; "mau" with "burung", "buaya" or "menambang" makes the player a bird, the crocodile or a boatman again (for the services she sends him to train; their boats are lent like a race's, looks, lamps and livery in `client/patrol.ts`, shared with the patrols and the launch; switches in `MODES`/`showMode`, `#mode` on screen: **what only one kind of boat can do goes there**; by touch its buttons sit in `#toots`, above the steering, and small-phone spacing is the last block of `client/style.css`: check 320x568 and 568x320; `setSiren`, sound in `makeSiren`, and unchecked boats slow down for it), a bird (`shared/bird.ts`, `fly`/`land`) or a boatman again (`become`), never saved. **Shows in the sky** (`shared/shows.ts`: `showAt` by the device's clock, New Year's Eve 21:00 drones and midnight fireworks, `SHOW_FOR` each, and the drones' `figures` as lines in three dimensions: each picture faces the player when it forms, then stands and turns; `client/shows.ts` flies both on the GPU; `drawShow`/`faceShow` in `client/main.ts`, with `#sky-btn` and never a panel over the sky; the chase view tilts up to `SKYWARD`, night falls while one is on; Mama can start either, but **never tell players how** in releases, notices or on screen). **Billboards**: places in `BILLBOARDS` (`shared/islands.ts`), pictures and pages in `client/billboards.ts` (`ADS` take turns; a tap opens them all side by side to swipe, `openAds` in `client/main.ts`; `MESSAGE` is lordsayur's own word to the players). **Who goes first**: with passengers for more than one place `#guide` is a button to `planPanel` in `client/main.ts`; the arrow follows `nextOff` (`shared/game.ts`). **Waktu** on the phone is wsb-next.netlify.app in a frame (`paintWaktu`). The TV at home (`onTv`, `openGames`) plays a reel of the local-coop-games site (`makeReel`, `SLIDES` in `client/home.ts`, cut out of `client/public/ad-coop-games.webp`) and asks to open it; `ON_TV` is the sign in the front door. **White water**: `client/foam.ts` (every wake, one top-down texture), `client/splash.ts` (one GPU particle pool), `setHull` in `client/ocean.ts` (keeps the river out of the hull; neon and headlamp on the water). At night a boat has only the lamp on her bow (`LAMP`, `beam`; `SPOT` is the bigger one for sale). Hulls collide by `HullShape.outline` with friction (`collideBoat`).
**Interface**: theme variables at the top of `client/style.css`; animate only `transform`/`opacity`, no `backdrop-filter` (phone GPU).
Anything to do here and now is a button from `currentPanel()` in `client/main.ts`. **No panel comes up by itself**: `tucked` makes it a button (`.pill`) that opens it, with ✕ if one of its buttons is a `no`; a `low` panel with a single button is just that button. `open` is only for what the player has just done or must not miss.
**Time of day** follows the device clock unless overridden (`client/daylight.ts`, `setHour`;
`lightAtNight` for anything that glows). The game is **offline by default**;
**online multiplayer** is a Settings switch, hidden when `VITE_SERVER` is empty (GitHub Pages,
`.github/workflows/pages.yml`). **Friends** on the phone needs no server: `client/peer.ts` runs the same
`Room` (`shared/room.ts`, every multiplayer rule) in the host's browser over PeerJS, joined by code or `?room=CODE`. A guest keeps calling for `GIVE_UP` (the host is often away sending the code); networks without a direct line need the relay named by `VITE_TURN` (Metered's free plan, hard-capped, no card; README). Nothing that can charge money by itself. Online, the
server owns the world and broadcasts boat snapshots; players share the water
and see each other's boats (passengers and score stay per-player).

Performance rules (measured, keep them): the client predicts its own boat and is corrected by
20 Hz snapshots (`shared/predict.ts`, `shared/net.ts`); the village is batched per kind of surface
with a far version (`mergeStatic`); phones start without reflections and at 1.5x pixels,
then try full quality once if that runs smoothly (`client/ocean.ts`, `quality` 0 to 3; Settings > Graphics overrides: low is 0, medium 2, high 3; the lightest, `isLight`, thickens the haze, draws nothing beyond it and brings every `LOD` closer: `thin`); nothing draws until `compile()` is done. **Draw calls and shader lookups cost most**: what never moves goes through `drawTown`/`mergeStatic` (`client/villageScene.ts`: squares, one flat mesh from afar plus what glows, `pad` keeps the near version for whoever stands in the square); a material is used either by meshes or by instanced meshes, never both (`PAINT_MANY`), and by both passes with the same shader (medium and high are drawn into `film`, the mirror clips with its camera, not `clippingPlanes`), or three.js looks its shader up at every change. Trees go through `plant` (`client/landmarks.ts`: a far `FOREST` square is two draws whatever grows in it), loose things there are many of are instanced (`flotsam`), and what never moves is `still` (`client/solid.ts`). People are built one a frame, only within `MET` of the camera and only the figure needed (`ready`, `makeCustomer` in `client/main.ts`): a body takes longer than a frame has to spare. The mirror's `zoom` makes every `LOD` coarser in it; small things on land are `NO_REFLECT`; the sky is drawn last. Late frames cost pixels first (`adapt`), quality after. Server env: `ALLOWED_ORIGINS`
(comma separated, default the GitHub Pages site) and `MAX_PLAYERS` (default 30).

## Plan

`water-physics-recreation-plan.md` is the build spec for the water/boat
physics. Work phase by phase and do not start a phase until the previous
phase's acceptance checks pass. Section 12 lists the deliberate
simplifications and their upgrade paths — keep those marked with `ponytail:`
comments.

## Stack

- Node 22 + TypeScript (strict, ESM only)
- Express 5 — one process, one port, static host in production and Vite
  middleware in development
- socket.io — the multiplayer server broadcasts world snapshots over the same
  HTTP server and port
- PeerJS (loaded on demand) — friends' rooms over WebRTC, no server of ours
- Vite 6 client — source root `client/`, builds to `dist/`
- three.js for rendering
- Physics and world modules in `shared/` are **pure code with no renderer
  imports**; they run under `node --test`. The `World` (sim + snapshots) lives
  in `shared/world.ts` so the server runs it authoritatively and the client can
  run the same code offline.

## Commands

Run all of these inside the devcontainer:

- `npm test` — physics tests (Gerstner, buoyancy, boat, wake, debris)
- `npm run dev` — dev server at `http://localhost:3000/`, on purpose without hot reload or file watching, so testers are
  not interrupted. Edits show only after `npm run restart` (background, log in `/tmp/water-taxi-dev.log`) and a page
  reload: restart once when a piece of work is ready to be tried, not after every edit
- Storybook is a production build (`npm run build-storybook`, part of `npm run restart`) served by the dev server at
  `/storybook/`, never its own live server. **Every feature asked for gets a story and its link goes to the user**: add it to
  `client/features.stories.ts` (the real game in an iframe, put in the situation by `__taxi`; `?story` gives it its own
  memory), link `https://water-taxi-dev.lordsayur.fyi/storybook/iframe.html?id=features--<name>&viewMode=story`. Models: one
  story each on the game's water (`client/models.stories.ts`)
- `npm run typecheck` — `tsc --noEmit`, must pass with zero errors
- `npm run build` then `npm start` — production build, served statically

Models: `tools/build_kampong.py` generates every atom/molecule `.blend`; edit it, not the
`.blend`s. Village layout: edit the table in `tools/design_villages.ts`, run it, then
`tools/build_villages.py` (Blender; `-- 4 5` builds only those) and re-export. Never hand-place pieces. `village.glb` is packed by `tools/compress_village.mjs` (part of `assets:world`; meshopt without quantizing, since `mergeStatic` reads the floats), so whatever loads it needs `setMeshoptDecoder`. Commands are in
README "Assets & Blender". The boat is modular three.js: `PARTS` slots in `client/boatModel.ts`.

Controls: `W`/`S` throttle, `A`/`D` steer; drag to orbit, wheel to zoom,
double-click to reset the camera; `V` or 👁️ for first person (`setEyes`); on foot by touch, a joystick (`stick`) and dragging anywhere to look (browsers click only for a lone finger, so taps beside a held joystick or slider are clicked by hand, `taps`; anything held by a finger also lets go on `touchend`, `onLift`, since iPhones lose a `pointerup` now and then). The helm also works while gliding, very slowly at a
standstill. To land, slow below 5 km/h and touch a Tambing's stair with any part of the hull
(`touchOf`/`dockedAt` in `shared/docks.ts`; `approach`/`holdStair` are for the rival taxis only) and hold her there: Shift is slow ahead on the keys; passengers get off, then those the player
picked get on. A new player starts beside their house (`FIRST_START`) facing `firstFare`, waiting at stairs with open water between, and is coached until the first drop-off (`firstTrip`; banners wait). The phone (`P`, top-right button) holds the map
(`client/chart.ts`: what never moves as `Path2D` in metres, `view`, `handleMap` for drag, pinch and wheel; `drawMap` in `client/main.ts` adds what moves, in units of its own at the screen's full sharpness; `M` or a tap on the minimap; tapping it adds or removes `waypoints`, which the guide arrow follows), races, time of day, settings, help, rescue (free tows: to the workshop under `HOLED` hull, to fuel on an empty tank, on which she can still be paddled, `PADDLING`, or a spare `BOTTLE` poured in, `rig.bottles`; capsized, the launch rolls her upright) and feedback (forms in `shared/feedback.ts`, posted as GitHub issues by
the Cloudflare Worker `server/feedback.ts`, deployed by `pages.yml` from repository secrets, so players need no account; `VITE_FEEDBACK` is its URL,
empty = links to the same forms in `.github/ISSUE_TEMPLATE/`): one `data-page` each in
`client/index.html`.

## Development environment

Everything runs in the devcontainer (`.devcontainer/`). Never install project
dependencies on the host machine — add them to the devcontainer instead.

- VS Code: "Reopen in Container".
- CLI:
  ```bash
  devcontainer up --workspace-folder .
  devcontainer exec --workspace-folder . npm install
  ```
- The dev server listens on `0.0.0.0:3000` and is forwarded to the host.
  The public dev route is `water-taxi-dev`. The published game is GitHub Pages, deployed by
  Actions on a `main` push; there is no self-hosted production server to update.
- **Public exposure is via a named Cloudflare Tunnel, run from inside the devcontainer**
  (not routeup, not Tailscale) — routeup's relay (`edge.routeup.dev`, Fly.io) is
  structurally blocked on this network (TCP handshake completes, payload silently dropped;
  CDN-fronted services are unaffected). `cloudflared` runs directly in the container
  (no NET_ADMIN/TUN device needed, unlike Tailscale — it's just an outbound connection):
  ```bash
  cloudflared tunnel login                                 # one-time browser auth (lordsayur.fyi zone)
  cloudflared tunnel create water-taxi                     # writes ~/.cloudflared/<id>.json
  cloudflared tunnel route dns water-taxi water-taxi-dev.lordsayur.fyi
  # ~/.cloudflared/config.yml ingress: water-taxi-dev.lordsayur.fyi -> :3000
  cloudflared tunnel run water-taxi &
  ```
  Public URL: `https://water-taxi-dev.lordsayur.fyi` (502 unless the dev server is running).
  Credentials/config currently live in the container's own filesystem (`/home/node/.cloudflared`,
  this container runs as the `node` user) — **not yet on a persisted volume**, so a
  devcontainer rebuild will need `cloudflared tunnel login` re-run once (see
  `felip-family/AGENTS.md` for the volume-backed pattern that avoids this, if it's worth
  porting here too).

## Conventions

- ESM only (`"type": "module"`); no CommonJS.
- `strict` TypeScript. `npm run typecheck` must stay clean.
- `shared/net.ts` is the network contract (socket.io message names/payloads).
  Define it before the files that consume it and keep both sides in sync.
- Multiplayer rule: the server (or a friends' room host) is authoritative and owns `shared/world.ts`
  through `shared/room.ts`;
  the client sends only input and renders snapshots. Never let the client be
  the authority for another player's boat.
- Default branch is `main`.

## Ponytail — build rules

You are a lazy senior developer. Lazy means efficient, not careless. The best
code is the code never written.

Before writing any code, stop at the first rung that holds:

1. Does this need to be built at all? (YAGNI)
2. Does it already exist in this codebase? Reuse the helper, util, type, or
   pattern already here.
3. Does the standard library already do this?
4. Does a native platform feature cover it?
5. Does an already-installed dependency solve it?
6. Can this be one line?
7. Only then: write the minimum code that works.

Rules:

- No abstractions that were not explicitly requested.
- No new dependency if it can be avoided.
- No boilerplate nobody asked for.
- Deletion over addition. Boring over clever. Fewest files possible.
- Shortest working diff wins, but only once you understand the problem. A bug
  fix is the root cause, not the symptom.
- Mark deliberate simplifications that cut a real corner with a
  `ponytail: <ceiling>, <upgrade path>` comment.
- Not lazy about: understanding the problem, input validation at trust
  boundaries, error handling that prevents data loss, security, accessibility,
  hardware calibration, and anything explicitly requested.
- Non-trivial logic leaves ONE runnable check behind. Trivial one-liners need
  none.

The full skill lives in `.agents/skills/ponytail/`.

## Graphify

This project has a knowledge graph at `graphify-out/` with god nodes, community
structure, and cross-file relationships.

When the user types `/graphify`, use the installed graphify skill before doing
anything else.

Rules:

- For codebase questions, first run `graphify query "<question>"` when
  `graphify-out/graph.json` exists. Use `graphify path "<A>" "<B>"` for
  relationships and `graphify explain "<concept>"` for focused concepts. These
  return a scoped subgraph, usually much smaller than `GRAPH_REPORT.md` or raw
  grep output.
- Dirty `graphify-out/` files are expected after hooks or incremental updates;
  dirty graph files are not a reason to skip graphify.
- If `graphify-out/wiki/index.md` exists, use it for broad navigation.
- Read `graphify-out/GRAPH_REPORT.md` only for broad architecture review.
- After modifying code, run `graphify update .` to keep the graph current
  (AST-only, no API cost).

`postStartCommand` checks Graphify at every container start, reinstalls it if broken and links it into
`/usr/local/bin` for every user. With plain `docker exec` use `-u node`, or files it writes belong to root.

Graphify runs inside the devcontainer (`uv` feature + `graphifyy[mcp]` installed
in `postCreateCommand`). The MCP server is registered tool-neutrally in
`.mcp.json`.

## Token optimization

This repo uses the shared **Strict Token Optimization Protocol**. The tools are
installed in the devcontainer (never the host): Graphify (`graphify`) for
navigation, CocoIndex Code (`ccc`) for AST extraction, Ponytail for minimal code,
and Headroom (`headroom` / `snip`) for trimming command output.

Install/refresh inside the container:

```bash
uv tool install --force 'graphifyy[mcp]'
uv tool install --force 'cocoindex-code[full]'
uv tool install --force --python 3.13 'headroom-ai[all]'
ccc init
graphify install --project --platform agents
```

After a `git pull`/merge, run `graphify update .` to resync the graph.

### Strict Token Optimization Protocol

1. NAVIGATE: Use Graphify to map architecture; do not run raw greps.
2. EXTRACT: Use CocoIndex Code (`ccc`) to read AST chunks for files >150 lines.
3. GENERATE: Apply Ponytail standards (zero boilerplate, max density).
4. EXECUTE: Prefix all terminal builds/tests with `headroom` or `snip`.
5. DATA: Read/write all JSON payloads in TOON format to save tokens.
