# CubeLab

CubeLab scans and solves **2×2, 3×3, 4×4, 5×5, 6×6, and 7×7 cubes**, plus **Pyraminx, Skewb, Ivy Cube, Megaminx, and Square-1**. Camera frames and sticker data are processed in the browser.

## Run locally

From the project directory, run:

```sh
python3 serve.py
```

Open [http://localhost:3000](http://localhost:3000) in a camera-capable browser. For access over the network, serve the app over HTTPS so that the browser can grant camera permission.

Open CubeLab in a dedicated browser tab for 5×5, 6×6, and 7×7 solving. Their WebAssembly engine uses shared memory and requires the cross-origin isolation headers sent by `serve.py`.

## Scan and solve

1. Choose a puzzle and open **How to scan** for the face order and orientation.
2. Select **Start camera**, allow access, and hold one face flat inside the guide. Line up the stickers with the grid and select **Capture face**.
3. Check the detected colors. To change a sticker, select its color and then select the sticker. Save the face and repeat for the remaining faces.
4. Select **Solve puzzle**. Follow the move list using **Next move** and **Previous**.

Use **Manual** to enter stickers without a camera or **Try example** to load a scramble. The 2×2 infers its opposite color pairs from the scanned corners.

Square-1 has a separate guide. Enter pieces in order around each layer, choose narrow or wide pieces, and capture or enter the stickers one at a time. Confirm the middle layer orientation before solving.

The app includes the Cube.js two-phase solver and local solver engines for the larger cubes, Megaminx, and Square-1. Source and license notices are in [vendor](vendor).
