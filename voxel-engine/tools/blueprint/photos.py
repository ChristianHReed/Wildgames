"""Crops of the project's screenshots and model sheets for the blueprint: photos.py <folder of the pictures> <out>. Keyed by the thing they show."""
import sys, os, json
from PIL import Image
src, out = sys.argv[1], sys.argv[2]; os.makedirs(out + "/photos", exist_ok=True)
# thing: file, box as shares of the picture (left, top, right, bottom), what it is
P = {
 "place:lakeby": ("norse/longhouses/1-lake-road.jpg", (0, 0, 1, 1), "In the game"),
 "place:millwath": ("castle/millford-square.png", (0, 0, .66, .8), "In the game, December 24"),
 "place:castle": ("norse/castle/1-the-hall.jpg", (0, 0, 1, 1), "In the game"),
 "place:saltwick": ("harbour/saltmouth-quay.jpg", (.18, .16, .84, .92), "In the game"),
 "feast:lantern": ("feasts/candle-night-saltmouth.jpg", (.18, .16, .84, .92), "In the game"),
 "feast:vintage": ("feasts/harvest-home-millford.jpg", (.18, .16, .84, .92), "In the game"),
 "feast:derby": ("feasts/lake-fair-lakeside.jpg", (.18, .16, .84, .92), "In the game"),
 "season:spring": ("plants/round-two/one-wood-four-seasons.jpg", (.09, .1, .36, .42), "In the game"),
 "season:summer": ("plants/round-two/one-wood-four-seasons.jpg", (.59, .1, .86, .42), "In the game"),
 "season:autumn": ("plants/round-two/one-wood-four-seasons.jpg", (.09, .6, .36, .92), "In the game"),
 "season:winter": ("plants/round-two/one-wood-four-seasons.jpg", (.59, .6, .86, .92), "In the game"),
 "look:seasons": ("plants/round-two/one-wood-four-seasons.jpg", (0, 0, 1, 1), "One wood through the year"),
 "place:barrows": ("norse/barrows/barrows-in-game.png", (.5, 0, 1, .5), "In the game"),
 "monster:dead": ("norse/barrows/barrow-dead-look.png", (0, 0, 1, .54), "The models"),
 "monster:king": ("norse/barrows/barrow-dead-look.png", (.505, .622, .665, .92), "The model"),
 "person:Ketil": ("norse/barrows/barrow-dead-look.png", (.67, .622, .83, .92), "The model"),
 "person:Asa": ("norse/barrows/barrow-dead-look.png", (.84, .622, 1, .92), "The model"),
 "place:ironwood": ("norse/ironwood/ironwood-pack.jpg", (.18, .1, .8, .95), "In the game"),
 "monster:greatwolf": ("norse/ironwood/great-wolf-looks.jpg", (0, .065, 1, .2), "The iron mane, one of three looks"),
 "place:deep": ("norse/boats/knarr-in-rans-deep.png", (.24, .19, .72, .73), "In the game"),
 "boat:longship": ("norse/boats/three-boats.png", (0, 0, .5, .5), "The model"),
 "boat:knarr": ("norse/boats/three-boats.png", (.5, 0, 1, .5), "The model"),
 "boat:faering": ("norse/boats/three-boats.png", (0, .5, .5, 1), "The model"),
 "monster:troll": ("norse/trolls/troll-look.jpg", (0, .035, 1, .23), "Mossback's model"),
 "place:crags": ("norse/trolls/cragjaw-and-longshanks-by-the-toll-stone.jpg", (.3, .1, .95, .9), "In the game"),
 "mech:sunrise": ("norse/trolls/turned-to-stone-at-sunrise.jpg", (.3, .1, .95, .95), "In the game"),
 "place:pass": ("norse/giants/in-game.jpg", (.5, 0, 1, .333), "In the game"),
 "person:Bergel": ("norse/giants/in-game.jpg", (.02, .334, .48, .666), "In the game"),
 "monster:frost": ("norse/giants/in-game.jpg", (.5, .334, 1, .666), "In the game"),
 "place:grove": ("norse/grove/inside-the-grove.jpg", (0, 0, 1, 1), "In the game"),
 "item:Baldr's brow": ("norse/grove/herbs.jpg", (.18, .1, .72, .5), "In the game"),
 "bench:bower": ("norse/grove/bow-maker.jpg", (.2, .1, .9, .9), "In the game"),
 "people:giants": ("norse/giants/looks.jpg", (0, .072, 1, .335), "The frost giant's look"),
 "place:dwarfhall": ("norse/designs/dwarves-hall-a.jpg", (0, .07, 1, .39), "The design, not in the game"),
 "look:bodies": ("norse/blender/base-characters-6/1-the-five.jpg", (0, 0, 1, 1), "The five bodies"),
 "look:joined": ("norse/structure/lakeby-roofs.png", (0, 0, 1, 1), "In the game"),
 "animal:elk": ("wildlife/bog-elk-geese.jpg", (.1, .15, .9, .95), "In the game"),
 "animal:reindeer": ("wildlife/snow-reindeer-fox.jpg", (.1, .15, .9, .95), "In the game"),
 "animal:beaver": ("wildlife/lake-beavers-otters.jpg", (.1, .15, .9, .95), "In the game"),
 "animal:seal": ("wildlife/beach-seals.jpg", (.1, .15, .9, .95), "In the game"),
 "animal:dolphin": ("wildlife/sea-dolphins-hunting.jpg", (.1, .15, .9, .95), "In the game"),
 "animal:hare": ("wildlife/hares.jpg", (.2, .3, .74, .84), "In the game"),
 "animal:bear": ("wildlife/bear.jpg", (.2, .3, .74, .84), "In the game"),
}
made = {}
for k, (f, b, say) in P.items():
    im = Image.open(os.path.join(src, f)).convert("RGB"); w, h = im.size
    im = im.crop((int(b[0]*w), int(b[1]*h), int(b[2]*w), int(b[3]*h))); im.thumbnail((760, 760))
    n = k.replace(":", "-").replace(" ", "-").replace("'", "").lower() + ".webp"; im.save(f"{out}/photos/{n}", quality=76); made[k] = [n, im.size[0], im.size[1], say]
Image.open(out + "/pictures.png").save(out + "/pictures.webp", quality=88, method=6)
json.dump(made, open(out + "/photos.json", "w"))
print(len(made), "photos,", sum(os.path.getsize(f"{out}/photos/{v[0]}") for v in made.values()) // 1024, "KB; pictures", os.path.getsize(out + "/pictures.webp") // 1024, "KB")
