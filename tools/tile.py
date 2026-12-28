"""python3 tools/tile.py out.jpg width files...  puts pictures side by side"""
import sys; from PIL import Image
w = int(sys.argv[2]); a = [Image.open(f).convert('RGB') for f in sys.argv[3:]]; a = [i.resize((w, i.height * w // i.width)) for i in a]; o = Image.new('RGB', (sum(i.width + 8 for i in a), max(i.height for i in a)), '#888'); x = 0
for i in a: o.paste(i, (x, 0)); x += i.width + 8
o.save(sys.argv[1], quality=90)
