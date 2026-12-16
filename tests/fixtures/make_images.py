# Erzeugt Testbilder (ohne EXIF) für die Abnahmetests. Aufruf: python3 -I tests/fixtures/make_images.py tests/fixtures
import sys
from PIL import Image, ImageDraw, ImageFont
out = sys.argv[1]
B = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
R = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
L = {'A': ['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'],
     'B': ['0100111','0110011','0011011','0100001','0011101','0111001','0000101','0010001','0001001','0010111'],
     'C': ['1110010','1100110','1101100','1000010','1011100','1001110','1010000','1000100','1001000','1110100']}
P = ['AAAAAA','AABABB','AABBAB','AABBBA','ABAABB','ABBAAB','ABBBAA','ABABAB','ABABBA','ABBABA']
def ean13(code):
    d = [int(c) for c in code]
    bits = '101' + ''.join(L[P[d[0]][i]][d[i+1]] for i in range(6)) + '01010' + ''.join(L['C'][d[i]] for i in range(7, 13)) + '101'
    return bits
def check(code12):
    s = sum(int(c) * (3 if i % 2 else 1) for i, c in enumerate(code12))
    return code12 + str((10 - s % 10) % 10)
CODE = check('400000000001')
open(f'{out}/barcode.txt', 'w').write(CODE)

def front(path, title, sub):
    im = Image.new('RGB', (900, 1200), (236, 226, 200)); d = ImageDraw.Draw(im)
    d.rectangle([150, 250, 750, 950], fill=(250, 246, 236), outline=(160, 20, 40), width=12)
    d.text((450, 500), title, font=ImageFont.truetype(B, 130), fill=(160, 20, 40), anchor='mm')
    d.text((450, 680), sub, font=ImageFont.truetype(R, 44), fill=(30, 30, 30), anchor='mm')
    im.save(path, 'JPEG', quality=90)

def back(path):
    im = Image.new('RGB', (900, 1200), (245, 240, 228)); d = ImageDraw.Draw(im)
    d.text((80, 120), 'Bier / Biere / Beer', font=ImageFont.truetype(B, 48), fill=(20, 20, 20))
    d.text((80, 220), 'Alc. 8,5 % vol.   330 ml', font=ImageFont.truetype(R, 46), fill=(20, 20, 20))
    d.text((80, 300), 'Zutaten: Wasser, Gerstenmalz, Hopfen, Hefe, Zucker', font=ImageFont.truetype(R, 30), fill=(20, 20, 20))
    bits = ean13(CODE); x0, w = 150, 6
    for i, b in enumerate(bits):
        if b == '1': d.rectangle([x0 + i * w, 650, x0 + i * w + w - 1, 950], fill=(0, 0, 0))
    d.text((450, 990), CODE, font=ImageFont.truetype(R, 44), fill=(0, 0, 0), anchor='mm')
    im.save(path, 'JPEG', quality=92)

front(f'{out}/front-base.jpg', 'DUVEL', 'Testetikett')
back(f'{out}/back-base.jpg')
# Screenshot ohne EXIF (PNG)
im = Image.new('RGB', (750, 1334), (255, 255, 255)); d = ImageDraw.Draw(im)
d.text((375, 400), 'Screenshot', font=ImageFont.truetype(B, 70), fill=(0, 0, 0), anchor='mm')
im.save(f'{out}/screenshot.png')
print('ok', CODE)
