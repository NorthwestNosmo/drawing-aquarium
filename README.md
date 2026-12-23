# Drawing Aquarium

A self-hosted "draw a fish, watch it swim" installation. Kids color a fish on paper, someone
photographs it with a phone, the white paper is cut away automatically, and the fish swims
onto the big screen within a second.

No dependencies: only [Node.js](https://nodejs.org) 18 or later.

## Run it

```powershell
node server.js
```

The console prints the addresses to use:

| Page | What it's for |
|---|---|
| `http://<this-pc-ip>:8080/aquarium` | Live view. Open it on the projector/TV PC and press **F** (or double-click) for fullscreen. Tap/click the water to scatter the fish. |
| `http://<this-pc-ip>:8080/upload` | Open it on a phone or tablet on the same Wi-Fi. Take a photo of the drawing, check the swimming preview, then release it. **Start over** at the bottom clears the drawings from the ocean, the countryside or both (tap twice to confirm), for example before a new class. |
| `/template` | Printable coloring sheets (landscape): fish, turtle, crab, seahorse, jellyfish, cow, sheep, pig, horse, prince, princess, and a blank "any animal" sheet. Ready-made PDFs of all of them are in the `Coloring Pages` folder. |
| `/admin` | Remove drawings (moderation). |

On Windows, allow Node through the firewall the first time it starts (Private networks), or phones won't be able to connect.

### Options

Environment variables:

- `PORT=8080`: port to listen on
- `ADMIN_TOKEN=secret`: require this token to delete drawings on `/admin` and to use **Start over** on the upload page
- `DATA_DIR=/path`: where drawings and settings are kept (default `data/` next to `server.js`)

```powershell
$env:ADMIN_TOKEN = "secret"; node server.js
```

Aquarium URL parameters, e.g. `/aquarium?ambient=6&jelly=4&fill=15&rotate=30&size=1.2&hint=0`:

- `ambient`: number of built-in fish (default 4; they thin out to 2 as drawings arrive)
- `jelly`: number of jellyfish (default 3)
- `fill`: how many drawings to keep on screen (default 12 in the ocean, 9 in the countryside)
- `rotate`: seconds between swaps, when one drawing leaves and another comes in (default 25)
- `size`: scale every fish
- `hint=0`: hide the "Add your fish" address in the corner
- `scene=ocean` or `scene=country`: lock this screen to one scene, ignoring the switch on the upload page
- `butterflies`: number of butterflies in the countryside (default 4)

## Hosting on a server (Proxmox, Docker)

The whole app is one Node.js file plus a folder of pages: about 200 KB, no packages to install. Uploaded
drawings are kept in the data folder (`DATA_DIR`), so back that up and keep it when you update.

### Option A: a Proxmox LXC container (smallest)

1. In Proxmox, create a container from the **Debian 12** template: 1 core, 256 MB RAM and a 2 GB disk
   are plenty. Start it and open its console.
2. Inside the container:

   ```sh
   apt-get update && apt-get install -y git
   git clone https://github.com/kingnosmo69/drawing-aquarium.git
   cd drawing-aquarium
   sh deploy/install-lxc.sh
   ```

   This installs Node.js, copies the app to `/opt/drawing-aquarium`, keeps drawings in
   `/var/lib/drawing-aquarium`, and runs it as a service that starts on boot. It prints the addresses
   and a random admin token (saved in `/etc/default/drawing-aquarium`).
3. To update later: `cd drawing-aquarium && git pull && sh deploy/install-lxc.sh`. Drawings are kept.

Logs: `journalctl -u drawing-aquarium -f`.

### Option B: Docker

```sh
git clone https://github.com/kingnosmo69/drawing-aquarium.git
cd drawing-aquarium
# edit ADMIN_TOKEN in docker-compose.yml first
docker compose up -d --build
```

Drawings are kept in `./data` next to `docker-compose.yml`. Update with `git pull && docker compose up -d --build`.

### Good to know

- Phones and the projector PC must be able to reach the server on port 8080. On a home or school
  network, give the container a fixed IP (or a DHCP reservation) so the address on the screen never changes.
- The app is made for a local network. Anyone who can open `/upload` can add drawings, switch the
  scene and (unless `ADMIN_TOKEN` is set) clear the screen, so don't expose it to the open internet without a login in front of it (for example a reverse
  proxy with a password).
- Screens reload themselves when the server is updated, so a projector can be left running.

## Scenes

There are two scenes: the **ocean** and the **countryside**. The buttons at the top of the upload page
switch what every big screen shows (the choice is saved in `data/state.json`, so it survives a restart).
The animal buttons follow the scene. Every drawing belongs to one scene, so sea creatures only appear
in the ocean and farm animals only in the countryside.

In the countryside, animals walk around the meadow, wander nearer and further away, stop to graze
(head down, nibbling), and swish their tails. Butterflies flutter about and birds pass overhead.
Tap an animal to make it hop and trot away.

## Creatures

Pick **Fish**, **Turtle**, **Crab**, **Seahorse** or **Jellyfish** on the upload page.

- **Fish** can be drawn freehand. The whole picture wiggles as it swims.
- **Turtles, crabs, seahorses and jellyfish must be coloured on the printed sheet** (`/template?type=turtle`, `crab`, `seahorse`, `jelly`).
  The outline is fixed, so the aquarium knows where the flippers, claws and legs are and moves
  them separately: turtles glide slowly with flipper strokes, and crabs scuttle sideways along the
  sand, stop, and snap their claws (tap near one to make it snap and run). Seahorses hover upright,
  fluttering their fin and curling their tail. Jellyfish pulse their bell to rise and drift down with
  swaying tentacles. Kids can colour however
  they like, but drawing outside the lines or adding extra pictures on the page moves the parts out
  of place. The geometry lives in `public/creatures.js`.
- **Cows, sheep, pigs and horses** (countryside) also use printed sheets, so their legs walk and
  their head lowers to graze. Leaving parts white is fine: the paper inside the outline is kept.
- **Prince and Princess** (countryside) are printed sheets of a rider on a horse. The horse walks and
  grazes like the others while the rider bobs along in the saddle. Every so often (or when tapped)
  the horse rears up on its hind legs, gallops across the field kicking up dust, then slows back to a walk.
- **Any animal** (countryside) can be drawn freehand, from the side and facing right. It bounces
  along as it walks and leans down to graze.

### Keeping the screen full

The big screen keeps `fill` drawings on screen. When there aren't enough drawings yet, the same drawing
appears up to 3 times, each copy a different size (normal, small and big). Every 20 to 30 seconds one
drawing walks or swims off the nearest edge and another comes in from the opposite side, so with lots of
drawings each one gets its turn. Drawings that haven't been on screen yet, or not for the longest time,
come next. A brand-new upload always comes straight in with the artist's name.

Open aquarium screens reload themselves within about 10 seconds whenever a file in `public/` changes,
so a projector left running never shows old code.

## Tips for clean cutouts

- Use white paper and bold colors; outline the fish with a dark marker so the outline is closed.
- Get the whole sheet in the photo with a little table showing around it. The sheet's corners are
  found and the photo is straightened (like a scanner app), so a tilted or angled phone photo is fine.
  If the paper fills the whole photo, nothing can be straightened, so hold the phone square over it.
- Shadows from the phone or a hand are fine; a hard-edged shadow straight across the drawing is not,
  and neither is a dark, sharp shadow that covers a corner of the sheet (the corners can't be found).
- Turn the flash off. Flash photos still work, but the flash leaves a bright spot that washes out the
  colours, and shiny crayon or marker reflects it as white patches. See *Flash photos* below.
- A photo taken sideways is turned the right way round automatically for printed sheets; for freehand
  drawings use **Rotate**.
- If the fish swims backwards, tap **Flip**. Stored fish always face right.
- If parts go missing, open **Adjust**: raise *Sensitivity* for light crayons, raise *Close gaps* if
  the inside of the fish disappears (the outline had a gap).

## Sheet check (no horses in the aquarium)

After the cutout, the upload page compares the drawing's silhouette with the outline of every printed
sheet (`public/sheetcheck.js`). A coloured-in sheet matches its own outline almost exactly (scores of
0.94 or more), while freehand drawings stay around 0.5, so the check is reliable:

- **A clear match to a different sheet** switches the animal, with a note saying where it will go
  ("That's the horse sheet, so we picked horse. It goes to the countryside") and a button to undo it.
- **A printed animal that doesn't match its sheet** (a freehand drawing sent as "Cow") gets a suggestion
  to send it as "Any animal" or "Fish" instead, since the sheet's moving parts wouldn't line up.
- **A freehand "fish" with legs** gets a suggestion to send it to the countryside as "Any animal".

It never blocks sending: the child can always keep their own choice.

## Flash photos

A flash (or a bright lamp right above the sheet) makes a bright spot in the middle of the paper, and
shiny wax crayon or marker reflects it as white patches. The cutout notices the bright spot and:

- **Fills white patches inside coloured areas** with the colour around them, so a brown horse doesn't
  come out spotted.
- **Repairs broken outlines on printed sheets.** Glare on a marker outline can wipe out pieces of the
  line, so the white inside "leaks" out with the paper and the animal loses half its body. When a
  photo doesn't clearly match a sheet, the upload page lines every sheet's known outline up with the
  lines that are left, picks the one that fits, and uses it to plug the gaps (about a second). The
  repair is only kept if the result then clearly matches that sheet, so freehand drawings are left
  alone. A repaired drawing is also trimmed to the sheet's outline, so specks left by the glare are
  dropped.
- **Shows a gentle tip** to turn the flash off next time.

When a drawing is cut into moving pieces (legs, tail, head), any bits of line that fall just outside
the pieces are moved onto the nearest piece. For farm animals, only the body stays still, so nothing
of a leg or tail is left behind hanging in the air while the animal walks.

Tested on simulated flash photos of the printed sheets: crayon pages always came out whole and were
recognised. Marker outlines with glare that cut the body off came back whole (cow 0.23 to 0.98, horse
0.41 to 0.84; a repaired drawing counts as a clear match from 0.80, since it was already lined up
with the sheet). Once the outline is known, even a large glare patch across the body is filled. Colours under the brightest part of the spot stay paler than in a photo without the
flash; that can't be recovered.

## How it works

- `public/cutout.js` processes the image in the browser: it estimates the paper brightness in each area
  (so phone shadows don't matter), finds the sheet and straightens it if the photo was tilted, corrects
  the colour of the light from the paper's tint, fills flash glare inside coloured areas, marks "ink" (darker than the paper, or colorful),
  flood-fills the paper from the outside so white areas enclosed by the outline stay part of the fish,
  drops specks and stray printed text, makes the paper pure white, then crops and uploads a transparent PNG.
- `server.js` stores PNGs in `data/fish/` with an index in `data/fish.json`, and pushes new fish to
  every open aquarium over Server-Sent Events.
- `public/fishrender.js` animates swimming by drawing the sprite in vertical slices that follow a
  traveling sine wave, strongest at the tail.

Back up or clear the `data/` folder to keep or reset the aquarium.

## License

MIT: see [LICENSE](LICENSE).
