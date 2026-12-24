<div align="center">

<img src="docs/logo.png" width="112" alt="RogueCompanion logo">

# RogueCompanion

A Chrome extension that adds a helper panel beside [PokeRogue](https://pokerogue.net).

It reads your current battle and suggests a move for each of your Pokémon, when to switch and which enemies are worth catching.

[Features](#features) · [Install](#install) · [Shortcuts](#keyboard-shortcuts) · [Privacy](#privacy-and-fair-play) · [Development](#development)

<img src="docs/images/duo.png" valign="top" width="300" alt="Now tab in a double battle, with a suggested move for Dialga and another for Charizard"> <img src="docs/images/run.png" valign="top" width="300" alt="Team tab with the wave count, a to-do list, the next big fight and the gaps in the team">

</div>

> [!NOTE]
> The panel is in English. You can switch it to Brazilian Portuguese in the ⚙ options. The screenshots use sample teams and battles.

## Features

### Battle

<img src="docs/images/plan.png" width="280" align="right" alt="Now tab warning that Earthquake also hits the partner and suggesting Bulk Up before attacking">

- Suggests a move and a target for each active Pokémon, in single and double battles.
- Estimates the damage, who moves first and how many turns each side lasts.
- Suggests a status or setup move when a simulated fight goes better with it than with attacking right away.
- Plays the rest of the fight ahead with each move and each switch you could make, and changes the suggestion when another option ends better. The card says which option it beat.
- Warns you when a suggested move also hits your partner in a double battle.
- Shows the enemy's most dangerous attack and who on your team takes it best.
- Marks enemies worth catching, such as a species missing from your Dex or one that would improve your team.

The catch plan says whether to weaken the target first, which ball to throw and the chance of catching it. That chance allows for missed status moves, for the target waking up between throws and for your own Pokémon fainting along the way.

<br clear="right">

### Switching

<img src="docs/images/switch.png" width="280" align="right" alt="Switch suggestion: Blastoise in for Pikachu, with a 71% chance of winning against 0% for staying in">

When another Pokémon on your team has a better matchup, the panel names it and compares your chance of winning if you switch with your chance if you stay in.

When one of your Pokémon faints, or you leave with a move such as U-turn, the panel says who to send in next.

<br clear="right">

### Team building

On the starter screen, the panel suggests a team that fits your points. Click **＋** to add one Pokémon to your team in the game, or **Add team** to add them all. Each one comes with the suggested nature, ability and starting moves, picked from those you have unlocked. You still review the team and start the run yourself.

### Double battles

The panel chooses both moves together, in the order the Pokémon will act. If the first one should knock out a target, the second aims at the other enemy. If no move works on the other enemy, the panel says the second Pokémon is free to use any move.

### Learning moves

When a Pokémon can learn a new move, the panel says whether to take it and which move to replace. If an evolution needs a certain move, as Clobbopus needs Taunt, the panel tells you to learn it and does not suggest replacing it before the evolution.

### Team

<img src="docs/images/goals.png" width="280" align="right" alt="Team tab with candy goals for Charmander, Dratini and Larvitar, and what the run earned: new shinies, species, hidden abilities, egg moves and candies">

The Team tab, shown at the top of this page, has:

- a to-do list with moves to replace, items to remove and Pokémon to catch;
- how ready your team is for the rival, the Elite Four, the Champion and other big fights;
- which Pokémon should hold the team's items for the Champion and the final rival;
- the types your team is weak to and the ones it cannot hit well;
- candy goals: pick one on a Pokémon's page in the Dex, such as unlocking its passive, and follow your progress here;
- what each run earned: candies, new species, shinies, hidden abilities, egg moves and first Classic wins;
- the best Tera type for each Pokémon;
- a history of your runs, which you can export as CSV.

<br clear="right">

### Dex

<p>
<img src="docs/images/dex.png" valign="top" width="240" alt="Dex tab listing starters with their IVs, colored from low to high, and candies for the passive">
<img src="docs/images/search.png" valign="top" width="240" alt="Searching for blast in the Dex shows Squirtle, with Blastoise named under it">
<img src="docs/images/sheet.png" valign="top" width="240" alt="Poliwag's page with its evolution tree, what is left to unlock and where to find it">
</p>

- Browse your starters with their IVs and candies, and filter them by what is missing.
- Open **Eggs** to see your eggs, how soon a rare one is guaranteed, today's Legendary and your vouchers.
- Search by the name of an evolution: "Blastoise" finds Squirtle.
- Open a starter to see its evolution tree, what you have left to unlock and which biomes it appears in.

### Daily Run

During a Daily Run a **Daily** tab appears. It shows how far you are, the level cap and the set fights. You can also choose to reveal the day's waves, catches, route and final boss.

### Rewards

<img src="docs/images/rewards.png" width="280" align="right" alt="Now tab recommending Leftovers and a Hyper Potion from the shop">

After a battle, the Now tab rates each reward for your current team, says whether a reroll is worth the money and points out useful items in the shop.

<br clear="right">

### Mystery events

<img src="docs/images/training.png" width="280" align="right" alt="Training Session event recommending the Medium option, with the nature to pick for Garchomp, Charizard and Blastoise">

When a mystery event appears, the panel suggests which option to pick. In a Training Session it also lists the nature or ability to choose for each Pokémon.

<br clear="right">

### Compact mode

Press <kbd>Alt</kbd>+<kbd>C</kbd> to shrink the panel to a strip that shows only the suggested moves.

<img src="docs/images/mini.png" width="540" alt="Compact strip with one suggested move for each active Pokémon">

## Install

The extension is not on the Chrome Web Store, so you load it by hand.

1. Get the `RogueCompanion` folder. Either download the zip from the [latest release](https://github.com/fernandolirola/RogueCompanion/releases/latest) and extract it, or [build it from source](#development), which creates a folder called `dist`.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** in the top right corner.
4. Click **Load unpacked** and pick the folder that contains `manifest.json`.
5. Open or reload [pokerogue.net](https://pokerogue.net).

Keep the folder where it is, because Chrome loads the extension from there.

### Updating

A gold dot on the ⚙ button means there is a new version. Open the options and follow the steps there:

1. Click **Download** to get the zip.
2. Extract it and copy the `RogueCompanion` folder over your old one and replace the files.
3. Click **Reload extension**.
4. Reload the game page, ideally between battles.

## Keyboard shortcuts

| Keys | Action |
|---|---|
| <kbd>Alt</kbd>+<kbd>1</kbd> to <kbd>Alt</kbd>+<kbd>4</kbd> | Open the tabs in the order shown |
| <kbd>Alt</kbd>+<kbd>C</kbd> | Turn compact mode on or off |
| <kbd>Alt</kbd>+<kbd>R</kbd> | Show or hide the panel |

The ⚙ button opens the options: the language, sounds for shinies and good catches, card art in the Dex, and export or import of your settings. The panel can sit at the side of the game or float over it.

## Privacy and fair play

- The extension does not change your save, items or battles, and it does not play for you. The one thing it can do in the game is add suggested starters to your team, and only when you click the button.
- Settings and run history stay in your browser.
- The extension asks GitHub at most once an hour whether there is a new version. The request contains nothing about you or your game.
- Card art is off by default. When you turn it on, the extension downloads card images from public image sites.
- Enemy IVs, nature and moves that the game hides stay hidden unless you turn on **Show hidden information**. The panel warns you that this amounts to cheating, and the option never works in the Daily Run.

## If something stops working

PokeRogue is updated often, and an update can break how the extension reads the game. If the panel is empty or looks wrong, reload the page first, then check for a newer version of the extension.

## Development

You need Node.js 20 or newer.

```sh
npm ci
npm run build      # writes the extension to dist/
npm run typecheck
npm run pack       # builds and writes the zip to release/
```

| Folder | Contents |
|---|---|
| `src/main` | Reads the game, calculates the suggestions and draws the panel |
| `src/isolated` | Saves settings and run history in the browser |
| `src/background.ts` | Downloads and caches the optional card art |
| `tools` | Scripts that generate the data files and the panel previews |
| `docs` | Images used on this page |

To retake the screenshots on this page, run `node tools/preview/shoot.mjs --readme`. Set `PW_CHROME` to the path of your Chrome or Chromium executable first.

## Credits

This is an unofficial fan project, not affiliated with PokeRogue, Nintendo, Game Freak or The Pokémon Company. Pokémon names and images belong to their owners.
