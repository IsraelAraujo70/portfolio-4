# Where Pingo and the machines come from

`shape.py` is his anatomy as one distance field; `sculpt.py` meshes it with numpy and writes
the skinned `pingo.glb`, plus a dense skin and 88,000 hair guides for the path tracer.
`pingo_set.blood` models the machines. `pingo.blood` grooms and lights him.

In a [bloodshot](https://github.com/anomalyco/bloodshot) checkout, with the two `.blood` films in
`src/examples/flagship/` and `target/pingo3d/` created:

```sh
python3 sculpt.py target/pingo3d && python3 sculpt.py target/pingo3d rest 0 0
./scripts/bloodshot build pingo_set && ./target/pingo_set --export-glb target/pingo3d/set.glb --at f0
./scripts/bloodshot build pingo && BLOODSHOT_TRACE=wgpu ./target/pingo --still hero.png --at f0 \
  --size 1600x1000 --scale 1 --set az=41 --set dist=7.6 --set height=1.25 --set lx=-0.2 --set ly=1.05 --set lz=0.35 --set key=1900 --set sky=0.42 --set spp=192
```

Then, here: `node bloodshot/pack.mjs pingo.glb set.glb assets/world.bin`. The still becomes `assets/pingo.avif`.

`walk.ts` holds his path, his footfalls and everything he can stand on. After changing it, a machine or
the layout, run `node designs/pingo3d/check.mjs http://localhost:5203/designs/pingo3d/` from the root
(`--tune 5,6,7` searches for a stride that clears the stairs, `--words` checks only the layout).
