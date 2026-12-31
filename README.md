# Puzzle World

A free jigsaw puzzle website: 10 unlockable rounds, Easy (20), Medium (36) and Hard (49) pieces.
It is a static site: no server, account or build step.

## Publish from an Android phone (Vercel Drop)
1. Download puzzle-world-upload.zip. Do not unzip it.
2. In Chrome open https://vercel.com/drop and choose the file.
3. Copy the live link.
4. The site is temporary until you tap "Claim Project" and create a free account. Do this right away.

## Publish with GitHub Pages (easiest from a computer)
1. Unzip the project. Create a public repository on github.com.
2. "Add file" > "Upload files": drag in everything inside the folder, so index.html is at the top level.
3. Settings > Pages > Deploy from a branch > main > / (root) > Save.
4. After a few minutes the link appears on that page.

## Folders
- index.html – the page
- css/style.css – colours and layout
- js/data.js – the 10 rounds
- js/store.js – saving
- js/app.js – round cards
- js/game.js – the puzzle
- assets/ – logo, pictures and sounds (assets/sounds/tedau.mp3 plays when a piece snaps into place; assets/images/bah-ki-smart.png pops up with assets/sounds/bah-ki-smart.mp3 when half the puzzle is solved; assets/images/nice.gif pops up with assets/sounds/nice.mp3 at the end of every round)

Pictures were supplied by the site owner.
Unlocked rounds, best times and unfinished puzzles are saved per browser and device.
