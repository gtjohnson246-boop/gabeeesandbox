# Test Map — Sword Sandbox

A first-person browser sandbox on a clean test map. Explore the space, pick up the short sword, and try it out on the practice targets. The hand and sword are loaded from the glTF models in `models/`.

## Play locally

Serve this folder over HTTP (ES modules and model files need a web server), then open the local address in a browser:

```sh
python3 -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000) and select **Enter Sandbox**. Three.js and the GLTF loader are bundled locally in `vendor/three/`.

## Controls

- **W A S D** — move; **Shift** — run; **Space** — jump
- **Mouse** — look around
- **E** — pick up the sword when nearby
- **Left click** — swing the sword or punch
- **Esc** — pause; click **Back to the Map** to resume
