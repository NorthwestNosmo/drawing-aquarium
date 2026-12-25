# Drawing Aquarium

A self-hosted "draw a fish, watch it swim" installation. Kids color a fish on paper, someone
photographs it with a phone, the white paper is cut away automatically, and the fish swims
onto the big screen within a second.

| Ocean | Countryside |
|---|---|
| ![The ocean scene: hand-colored fish, jellyfish, seahorses and crabs swimming over sea grass](docs/ocean.jpg) | ![The countryside scene: hand-colored horses, a cow, a sheep, a pig, a dog and a prince and princess on horseback in a meadow](docs/countryside.jpg) |

*Every creature here is a colored-in drawing sheet (simulated for these screenshots), cut out and animated.*

## Inspiration

This project was inspired by teamLab's *Sketch Aquarium* in Tokyo, where children's drawings are
scanned and come to life in a giant digital aquarium ([see it in this Euronews report](https://www.youtube.com/watch?v=7KUO8_gd0p4)).
I wouldn't have made this if they hadn't made that first, so huge thanks to teamLab for the idea and the
joy it brings. If you're ever in Tokyo, go and see the real thing.

This is an independent, from-scratch project. It isn't affiliated with or endorsed by teamLab, and
it uses none of their code, artwork or sounds.

No dependencies: only [Node.js](https://nodejs.org) 18 or later.

## Run it

```powershell
node server.js
```

The console prints the addresses to use:

| Page | What it's for |
|---|---|
| `http://<this-pc-ip>:8080/aquarium` | Live view. Open it on the projector/TV PC and press **F** (or double-click) for fullscreen. Tap/click the water to scatter the fish. Click once (or press any key) to turn on the background sound; **M** mutes it. |
| `http://<this-pc-ip>:8080/upload` | Open it on a phone or tablet on the same Wi-Fi. Take a photo of the drawing, check the swimming preview, then release it. **Start over** at the bottom clears the drawings from the ocean, the countryside or both (tap twice to confirm), for example before a new class. |
| `/template` | Printable coloring sheets (landscape): fish, turtle, crab, seahorse, jellyfish, cow, sheep, pig, horse, prince, princess, and a blank "any animal" sheet. Ready-made PDFs of all of them are in the `Coloring Pages` folder. |
| `/admin` | Remove drawings (moderation). |

On Windows, allow Node through the firewall the first time it starts (Private networks), or phones won't be able to connect.

### Options

Environment variables:

- `PORT=8080`: port to listen on
- `ADMIN_TOKEN=secret`: off by default. Set it to require this token to delete drawings on `/admin` and to use **Start over** on the upload page
- `DATA_DIR=/path`: where drawings and settings are kept (default `data/` next to `server.js`)
- `PUBLIC_URL=aquarium.example.com`: the address the big screen shows for uploading. Normally not needed:
  the screen shows the address it was opened with (see *The address on the screen* below)

```powershell
$env:ADMIN_TOKEN = "secret"; node server.js
```

Aquarium URL parameters, e.g. `/aquarium?ambient=6&jelly=4&fill=15&rotate=30&size=1.2&hint=0`:

- `ambient`: number of built-in fish (default 4; they thin out to 2 as drawings arrive)
- `jelly`: number of jellyfish (default 3)
- `fill`: how many drawings to keep on screen (default 12 in the ocean, 9 in the countryside)
- `rotate`: seconds between swaps, when one drawing leaves and another comes in (default 25)
- `size`: scale every fish
- `hint=0`: hide the "Add your drawing" address in the corner
- `sound=0`: no background sound; `volume=0.3`: quieter (0 to 1, default 0.6)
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
   git clone https://github.com/NorthwestNosmo/drawing-aquarium.git
   cd drawing-aquarium
   sh deploy/install-lxc.sh
   ```

   This installs Node.js, copies the app to `/opt/drawing-aquarium`, keeps drawings in
   `/var/lib/drawing-aquarium`, and runs it as a service that starts on boot. It prints the addresses.
   Optional settings (an admin token, the address shown on screen) go in `/etc/default/drawing-aquarium`;
   none are on by default.
3. To update later: `cd drawing-aquarium && git pull && sh deploy/install-lxc.sh`. Drawings are kept.

Logs: `journalctl -u drawing-aquarium -f`.

### Option B: Docker

```sh
git clone https://github.com/NorthwestNosmo/drawing-aquarium.git
cd drawing-aquarium
# optional settings (ADMIN_TOKEN, PUBLIC_URL) are in docker-compose.yml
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

### The address on the screen

The big screen's corner says where to upload, for example *Add your drawing: aquarium.example.com/upload*.
It uses whatever address the screen itself was opened with, so it is right automatically:

- opened as `http://192.168.1.50:8080/aquarium`, it shows `192.168.1.50:8080/upload`
- opened through a domain such as `https://aquarium.example.com/aquarium`, it shows `aquarium.example.com/upload`
  (no port, because the standard one is used)
- opened on the server itself as `localhost`, which phones can't reach, it shows the server's network address instead

Set `PUBLIC_URL` only if the screen is opened one way but people should be told another, for example the
projector uses the IP address but the poster says the domain name.

## Background sound

The big screen plays a looping ambience recording for each scene, an underwater recording in the ocean
and a mountain meadow in the countryside, and fades from one to the other when the scene is switched.
The recordings are in `public/sounds` (see *Credits*). `public/ambience.js` blends the end of each
recording into its start when it loads, so the loop has no gap or jump, and evens out their loudness.
To use your own, replace `public/sounds/ocean.mp3` or `country.mp3` (any length; a minute or more sounds best).

Browsers only allow sound after someone has clicked or pressed a key on the page, so the screen shows
*Click or press any key for sound* for a few seconds; one click on the projector PC is enough, and it keeps
playing through scene switches. On a kiosk that should start with sound by itself, launch Chrome with
`--autoplay-policy=no-user-gesture-required`. Use `?sound=0` to turn it off or `?volume=0.3` to make it quieter.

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

- `/aquarium` is a small outer page that plays the sound and holds the scene (`/screen`) in a frame, so
  switching scenes reloads only the frame and the sound carries on.

Back up the `data/` folder to keep the drawings; **Start over** on the upload page clears them.

## Credits

Background sounds, from [Freesound](https://freesound.org):

- Ocean: [Underwater Ambience](https://freesound.org/s/482167/) by Tim_Verberne, [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (public domain)
- Countryside: [Benasque Ambience](https://freesound.org/s/506958/) by emilijoan, licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

The animal outlines on the drawing sheets are traced from these OpenClipart drawings, via
[FreeSVG](https://freesvg.org), all [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) (public domain):

- Horse (horse, prince and princess sheets): [Standing Horse Outline Drawing](https://freesvg.org/standing-horse-outline-drawing)
- Cow: [Large cow outline silhouette vector clip art](https://freesvg.org/large-cow-outline-silhouette-vector-clip-art)
- Sheep: [Detailed Sheep Silhouette](https://freesvg.org/detailed-sheep-silhouette)
- Pig: [Black Pig Silhouette Side View](https://freesvg.org/1548546245)
- Fish: [Trout fish silhouette vector image](https://freesvg.org/trout-fish-silhouette-vector-image)
- Turtle: [Sea Turtle Swimming With Orange Shell](https://freesvg.org/sea-turtle-swimming-with-orange-shell)
- Crab: [Crab](https://freesvg.org/crab-1643925970)
- Seahorse: [Sea horse (#5)](https://freesvg.org/sea-horse-5)
- Jellyfish (the bell; the tendrils are drawn): [Jellyfish Silhouette](https://freesvg.org/jellyfish-silhouette)

Drawings coloured on the first, cartoon sheets still work and keep moving the way they always did.

## License

The code is MIT: see [LICENSE](LICENSE). The sound recordings in `public/sounds` keep their own
licenses, listed under *Credits*.
