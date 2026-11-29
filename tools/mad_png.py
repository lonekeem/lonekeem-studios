from PIL import Image
import sys
A = Image.open(sys.argv[1]).convert('RGB')
B = Image.open(sys.argv[2]).convert('RGB')
w = min(A.size[0], B.size[0]); h = min(A.size[1], B.size[1])
A = A.crop((0, 0, w, h)); B = B.crop((0, 0, w, h))
pa, pb = list(A.getdata()), list(B.getdata())
s = 0
for sa, sb in zip(pa, pb):
    s += abs(sa[0]-sb[0]) + abs(sa[1]-sb[1]) + abs(sa[2]-sb[2])
print(f"{s/max(1,len(pa)):.4f} {w} {h}")
