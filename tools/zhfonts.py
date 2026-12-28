"""Cut Noto Sans SC down to the characters the page uses. Usage: python tools/zhfonts.py NotoSansSC.ttf  (variable font from github.com/google/fonts)"""
import re, sys
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset
t = open('src/words.js', encoding='utf8').read(); used = ''.join(sorted({chr(int(h, 16)) for h in re.findall(r'\\u([0-9a-f]{4})', t)} | {c for c in t if ord(c) > 0x2000}))
f = TTFont(sys.argv[1]); o = subset.Options(); o.layout_features = ['kern', 'locl']; s = subset.Subsetter(o); s.populate(text=used); s.subset(f); f = instantiateVariableFont(f, {'wght': (450, 650)}); f.flavor = 'woff2'; f.save('src/zh.woff2'); print(len(used), 'characters')
