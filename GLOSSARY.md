# Three Days

The language of a two-day tactical roguelike in which one civilian tries to survive an alien invasion. It covers what the game is made of today, not what is planned for it.

## Language

### Run and days

**Run**:
One complete attempt at the game, from picking traits to the run end.
_Avoid_: Game, session, playthrough

**Day 1**:
The first part of a run: an apartment escape on a procedurally assembled map, finished by reaching an exit. In this glossary a day is always a part of the run, never a day of the build plan.
_Avoid_: Level 1, act 1

**Day 2**:
The second and last part of a run: the final stand, fought on a handcrafted map that has no exits.
_Avoid_: Level 2, act 2, day three

**Objective**:
What the player must do to finish the current day. On Day 1 it is to reach an exit. On Day 2 it wins the run: kill the commander in the Lobby, or survive a set number of turns on the Rooftop.
_Avoid_: Quest, mission, goal

**Run End**:
The final outcome of a run: won by completing the Day 2 objective, or lost when the protagonist dies on either day.
_Avoid_: Game over, escape

### Maps

**Map**:
The grid of tiles on which one day is played. Each day has its own map.
_Avoid_: Level, stage, Day 1 map (for a Day 2 map)

**Lobby**:
The Day 2 map reached by the stairwell: a ground-floor space with cover, held by the commander.

**Rooftop**:
The Day 2 map reached by the fire escape: an exposed space without cover, where ranged aliens are the main threat.

**Start Tile**:
The tile on which the protagonist begins a map.
_Avoid_: Spawn, spawn point, entrance

**Chunk**:
A small hand-authored piece of apartment that is joined to others to form a Day 1 map. An **entrance chunk** contains the start tile; every other chunk is an **interior chunk**.
_Avoid_: Room, prefab, back room

**Doorway**:
An opening on the edge of a chunk where another chunk can be joined. Doorways left unjoined are the places where exits can appear.
_Avoid_: Connector, door

**Spawn Slot**:
A position marked in a chunk where an enemy may be placed. Not every spawn slot is used.
_Avoid_: Spawn point, start tile, item slot

**Item Slot**:
A position marked in a chunk that always holds a particular item when the map is built.
_Avoid_: Spawn slot

### Exits

**Exit**:
A Day 1 tile that ends the day when the protagonist finishes a move on it, and decides which Day 2 map follows.
_Avoid_: Escape, door, goal

**Stairwell**:
The exit open to every protagonist. It leads to the Lobby.

**Fire Escape**:
The exit behind a trait gate. It leads to the Rooftop.

**Trait Gate**:
A restriction on an exit that only a protagonist with the named trait can pass.
_Avoid_: Lock, requirement

### Characters

**Protagonist**:
The lone civilian whose survival the run is about. The player is the person at the controls, not the character on the map.
_Avoid_: Player, hero, survivor, character

**Enemy**:
Any hostile alien on the map. Every enemy is either a melee alien or a ranged alien.
_Avoid_: Monster, mob, unit

**Melee Alien**:
An enemy that closes in and attacks only when adjacent.

**Ranged Alien**:
An enemy that seeks line of sight to the protagonist and shoots from a distance.
_Avoid_: Shooter, ranger

**Commander**:
The tougher melee alien in the Lobby whose death wins the run, even if other enemies are still alive. It is a role given to one enemy, not a third type of enemy.
_Avoid_: Boss

### Traits

**Trait**:
A lasting quality of the protagonist that bends the rules for the whole run. The player picks a pair of different traits before the run starts.
_Avoid_: Perk, skill, class, profession

**Athletic**:
The trait that opens the fire escape's gate and gives extra AP on the first turn of each map.

**Hypochondriac**:
The trait that trades a better starting supply of medkits for lost AP on the turn after first being hurt on each map.

**Vigilant**:
The trait that reveals every tile in a ranged alien's line of sight, at the price of never being able to use a medkit.

**Resourceful**:
The trait that starts the run with a flashbang and an extra magazine, and puts an additional medkit on the start tile of each map.

**Marksman**:
The trait that makes pistol shots cost less AP. Reloading is not affected.

### Turns and AP

**Turn**:
One full round of play: the player turn followed by the enemy turn. The count starts again on Day 2.
_Avoid_: Round (a round is a pistol shot), cycle

**Player Turn**:
The half of a turn in which the protagonist acts, lasting until the player ends it.
_Avoid_: Player phase

**Enemy Turn**:
The half of a turn in which each enemy acts, one after another.
_Avoid_: Enemy phase

**AP**:
Action points: the budget spent on moving, attacking, reloading and using items. It is renewed every turn, and whatever is left unspent is lost.
_Avoid_: Energy, stamina, moves

### Combat

**Adjacent**:
Sharing an edge with another tile. Diagonal neighbours are not adjacent.
_Avoid_: Nearby, next to (for diagonals)

**Improvised Melee**:
The close-quarters attack of the protagonist and of melee aliens, usable only against an adjacent target.
_Avoid_: Knife, unarmed

**Pistol**:
The protagonist's ranged weapon, limited by its rounds. It is carried alongside the improvised melee weapon.
_Avoid_: Gun

**Alien Pistol**:
The weapon ranged aliens shoot with. It never runs out.
_Avoid_: Pistol (without "alien")

**Round**:
A single pistol shot's worth of ammunition, spent whether the shot hits or misses.
_Avoid_: Bullet, ammo (as a count of magazines)

**Magazine**:
A spare full load of rounds for the pistol. The rounds already in the pistol are not counted as a magazine.
_Avoid_: Mag, clip

**Reload**:
The action that uses up one magazine to fill the pistol. Rounds still in the pistol are lost.

**Line of Sight**:
An unobstructed straight line between two tiles, required for any ranged attack. Only walls break it; cover and other enemies do not. It always holds in both directions.
_Avoid_: Line of fire, vision cone, LoS cone

**Cover**:
A low obstacle that makes a ranged attack less likely to hit when it lies between attacker and target, whichever of the two is attacking. Standing on a cover tile gives no protection by itself.
_Avoid_: Half cover, wall, obstacle

**Hit Chance**:
The likelihood that an attack lands, expressed only as one of four named tiers: certain, probable, risky or unlikely.
_Avoid_: Accuracy, to-hit, percentage

**Certain**:
The hit chance of every melee attack, whatever the cover.

**Probable**:
The hit chance of a ranged attack with no cover in the way.

**Risky**:
The hit chance of a ranged attack through cover at close distance.

**Unlikely**:
The hit chance of a ranged attack through cover from farther away.

**Miss**:
An attack that does no damage but still costs its AP and, for the pistol, its round.

### Items

**Item**:
A single-use consumable, either a medkit or a flashbang. Weapons and magazines are not items.
_Avoid_: Loot, equipment, consumable

**Medkit**:
An item that restores some of the protagonist's lost HP.
_Avoid_: Health pack, potion

**Flashbang**:
An item that stuns every enemy adjacent to the protagonist. It goes off around the protagonist and is not thrown at a target.
_Avoid_: Grenade

**Inventory**:
The items the protagonist is carrying, kept from Day 1 to Day 2.
_Avoid_: Backpack, loadout

**Pickup**:
Collecting an item by finishing a move on its tile, at no extra AP.
_Avoid_: Loot, drop

**Stun**:
The state of an enemy that will skip its next enemy turn.
_Avoid_: Disable, freeze, daze

### Choosing an action

**Action**:
Something the protagonist spends AP on during the player turn: a move, an attack, a reload or the use of an item. Ending the turn and changing the weapon in hand are not actions.
_Avoid_: Command, ability

**Consequence**:
One thing that happens because of an action or during the enemy turn, such as a hit, a pickup or reaching an exit. Consequences happen in a fixed order.
_Avoid_: Event, effect, outcome (the run end is the outcome of a run)

**Selection**:
The one thing the player is currently inspecting: the protagonist, an enemy or a tile. Selecting commits to nothing.
_Avoid_: Target, focus

**Inspection Panel**:
The permanent area of the screen that describes the current selection and offers its actions.
_Avoid_: Tooltip, popup, info box

**Targeting**:
Showing the player's options directly on the map before any choice is made: every reachable tile with its AP cost, and every enemy the weapon in hand can hit with its hit chance.
_Avoid_: Selection, aiming, preview

**Weapon in Hand**:
The one carried weapon the protagonist attacks with now. The player chooses it; the others stay carried.
_Avoid_: Equipped weapon, active weapon, selected weapon

**Reachable**:
Describes a tile the protagonist can move to with the AP left this turn.
_Avoid_: In range (range is about weapons)

**Staged Action**:
An action the player has proposed but not yet confirmed. It costs nothing and can be dropped by choosing something else.
_Avoid_: Queued action, pending action, selected action

**Confirm**:
The second, deliberate step that carries out a staged action and spends its AP.
_Avoid_: Commit, execute
