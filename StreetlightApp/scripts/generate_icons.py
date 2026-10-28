import os
from PIL import Image

def create_padded_icon():
    src_path = 'assets/LandSky_logo.png'
    if not os.path.exists(src_path):
        print(f"Error: {src_path} not found.")
        return
        
    im = Image.open(src_path).convert('RGBA')
    
    # 1. Bounding box check using a tolerance threshold to crop the logo properly
    w, h = im.size
    pixels = im.load()
    xmin, ymin, xmax, ymax = w, h, 0, 0
    tol = 15
    for y in range(h):
        for x in range(w):
            r, g, b, a = pixels[x, y]
            # check if pixel is not white
            if r < 255 - tol or g < 255 - tol or b < 255 - tol:
                if x < xmin: xmin = x
                if y < ymin: ymin = y
                if x > xmax: xmax = x
                if y > ymax: ymax = y
                
    print(f"Logo bbox: {xmin, ymin, xmax, ymax}")
    
    # Crop the logo
    cropped = im.crop((xmin, ymin, xmax, ymax))
    cw, ch = cropped.size
    print(f"Cropped size: {cw}x{ch}")
    
    # Generate adaptive-icon.png (1080x1080 with 550 max size for safe area, transparent background)
    adaptive_size = 1080
    adaptive_bg = Image.new('RGBA', (adaptive_size, adaptive_size), (255, 255, 255, 0))
    
    # Scale to max 550 pixels to fit Android adaptive icon 66% circle mask
    scale = 550.0 / max(cw, ch)
    target_w = int(cw * scale)
    target_h = int(ch * scale)
    resized_adaptive = cropped.resize((target_w, target_h), Image.Resampling.LANCZOS)
    
    # Paste centered
    px = (adaptive_size - target_w) // 2
    py = (adaptive_size - target_h) // 2
    
    adaptive_bg.paste(resized_adaptive, (px, py), resized_adaptive)
    adaptive_bg.save('assets/adaptive-icon.png', 'PNG')
    print("Saved assets/adaptive-icon.png")
    
    # Generate icon.png (1024x1024 with 650 max size for standard/iOS icons, transparent background)
    icon_size = 1024
    icon_bg = Image.new('RGBA', (icon_size, icon_size), (255, 255, 255, 0))
    scale_icon = 650.0 / max(cw, ch)
    icon_w = int(cw * scale_icon)
    icon_h = int(ch * scale_icon)
    resized_icon = cropped.resize((icon_w, icon_h), Image.Resampling.LANCZOS)
    
    px_icon = (icon_size - icon_w) // 2
    py_icon = (icon_size - icon_h) // 2
    icon_bg.paste(resized_icon, (px_icon, py_icon), resized_icon)
    icon_bg.save('assets/icon.png', 'PNG')
    print("Saved assets/icon.png")

if __name__ == '__main__':
    create_padded_icon()
