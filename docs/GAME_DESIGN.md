# Game design

## Story

Eleanor Reed was looking into the books of the Gray Lantern Company and disappeared. Her brother Elias, once a courier, follows her messages and learns that people are held in forced labor through invented debt, and that he carried some of the papers himself. The people of the barracks, Mercy Station and Copper Bend lead the resistance; Elias helps them and does not rescue them in their place. Testimony is taken only with consent. Violence is not shown graphically. People are never goods, and nobody can be bought.

## Main chapters

| Chapter | Summary | Choice |
|---|---|---|
| M01 The Letter Beneath the Bell | Last Ember, Miriam, Eleanor's envelope | |
| M02 Ledgers of Ash | Clara Moss and the debt ledger (E1) | a copy with her permission, or a public record; protecting the witness |
| M03 People Without Numbers | Amos, Lottie, supplies for the shelter (E2) | how to approach the testimony |
| M04 Horses Across the River | Tracking, calming and returning the mare Juniper | |
| M05 The Silver Seal | Smugglers in the mine (E3) | a fight or Jonah's help; working with the sheriff |
| M06 A Voice Behind the Door | Two messages and the station safe (E4) | |
| M07 Lanterns Before Dawn | Five people leave the compound (E5) | a public warrant or a night entry |
| M08 A Debt of Blood, a Debt of Truth | The master ledger (E6) and Silas Vane | arrest, exposure or a reckoning |
| M09 The Valley's Oath | The meeting in the saloon | who keeps the evidence |

Evidence found early counts when its stage begins. Each reward is paid once per instance key. The ending is computed once in M09: revenge leads to a victory without peace; an independent inquiry needs all six pieces, community 30 and three allies; the court needs four; otherwise the community keeps the evidence.

## World

Towns and villages: Last Ember, Copper Bend, Willow Crossing, Mercy Station. New in 1.1: Halfway Inn, Bellweather Farm, Sweetwater Orchard, Tanner Ranch. Wild places: Ashfall Canyon, Pineglass Ridge, Gray Lantern Yards, Widow's Ford, Crow's Rest. One real second is one minute in the game, so a day lasts 24 minutes.

## People

40 story characters and 47 residents. A resident has a home and a role, and picks a spot that fits the hour: field, barn, counter, bench, bar, well. A spot holds one person at a time. Shots scatter people; they drop their work and return later. Residents exist only near the player and are recreated from the clock, so distance costs nothing. At midday Last Ember has at least 24 people in the street and buildings. Story characters are never removed by the density setting.

## Food, rest and rooms

Both values run from 0 to 100 and change only with played time. A normal day costs about half of each. Stamina recovery is 65 % to 110 % of normal. A room lasts 24 hours and heals fully; sleep restores 11 rest an hour, or 14 in the better room. At least one room is always free.

| Lodging | Price | | Meal | Price | Nourishment |
|---|---|---|---|---|---|
| Hotel room / corner room | $6 / $9 | | Coffee | $1 | 4, rest 6 |
| Halfway Inn | $4 | | Bread & cheese | $2 | 20 |
| Saloon room | $5 | | Bean stew | $3 | 30 |
| | | | Packed meal | $3.50 | 35 |
| | | | Frontier breakfast | $4 | 40 |
| | | | Roast dinner | $6 | 60 |

## Economy

Money is a whole number of cents and starts at $25. Community reputation changes purchase prices by −15 % to +20 %; buying always costs more than selling. Stock is renewed every morning.

| Weapon | Price | Damage | Range | Rounds | Seconds between shots |
|---|---|---|---|---|---|
| Ember Six | owned | 24 | 28 m | 6 | 0.45 |
| Trail Warden | $45 | 20 | 26 m | 6 | 0.34 |
| Dust Twin | $60 | 48 | 12 m | 2 | 0.85 |
| Copper Carbine | $75 | 37 | 55 m | 7 | 0.70 |
| Iron Creek Repeater | $115 | 30 | 44 m | 10 | 0.52 |
| Silver Ridge Rifle | $150 | 62 | 80 m | 4 | 1.35 |
| Black Mesa Special | $210 | 42 | 34 m | 6 | 0.56 |

Dustrunner costs $85 and Ironhoof $110. The main story pays $307 in total. Hauling farm produce pays $6 a load, once a day per farm.

## Law

An offense becomes a pursuit once a witness reports it (2.5 s). Levels 1 to 3 bring at most 1, 3 or 5 deputies. After 20 s without contact they search, then the level drops every 12 s. The bounty stays until it is paid or you surrender.

## Architecture

`src/systems` and `src/world` do not depend on a browser and can be played in a test. `src/render` only reads state. `src/ui` calls domain actions. The simulation runs at a fixed 1/60 s, with at most seven catch-up steps per frame, and drawing interpolates. `src/world/places.ts` derives every map marker from the same buildings, shops and inns the world is made of. `src/app/Audio.ts` holds the sound registry; footstep and hoof sounds are triggered by the animation phase that places the foot.
