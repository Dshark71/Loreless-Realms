# Loreless Realms v0.16.0 — Local artwork setup
## Install and verify separately
For the Windows AMD RX 6600 host, a candidate is the community AMD DirectML WebUI fork:
https://github.com/lshqqytiger/stable-diffusion-webui-amdgpu
Follow its current Windows instructions, install a compatible SD 1.5 checkpoint from a trusted source with suitable license, and select it in the WebUI. Do not install CUDA-only packages. Enable its local API using --api and the documented DirectML launch option. Keep the engine bound to 127.0.0.1:7860; do not use --listen, --share, or Tailscale Funnel. Generate a 512x512 test image in WebUI first. Compatibility and speed on this exact PC are not verified.
In PowerShell, verify:
```powershell
Invoke-RestMethod http://127.0.0.1:7860/sdapi/v1/options | Select-Object sd_model_checkpoint
```
## Enable Loreless integration
Stop the old Loreless server. Copy server.py, host.js, host.html, dm_academy.json, Start-Loreless-Art.bat and this guide into the existing folder, preserving private-campaigns and Start-Loreless.bat. Start the local image engine first, then Start-Loreless-Art.bat. In the game open More > Local artwork studio > Check artwork engine. Generate a single portrait, verify shared display after refresh, then test an ordinary DM turn.
Quality profiles are host launcher settings: fast (384 square / 640x384 wide, 12 steps), balanced (512 square / 704x448 wide, 20 steps), detail (576 square / 768x448 wide, 28 steps). Start with fast if memory is tight. Rendering is single-job, manually requested, and pauses DM actions. Ollama is unloaded before rendering, and artwork checkpoint release is attempted afterwards. The next DM action loads Ollama again. Checkpoint release is best effort; if memory errors persist close the WebUI and restart normal Loreless. Some backends may need manual checkpoint reload. The first image may take significantly longer. No cloud API or per-image fee is required by this integration.
To disable, stop Loreless, close the artwork engine and launch Start-Loreless.bat normally. Existing generated images remain accessible.
Sources: https://github.com/lshqqytiger/stable-diffusion-webui-amdgpu and https://docs.ollama.com/faq
