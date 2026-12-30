import { defineConfig } from 'vite';

export default defineConfig({
  root: 'demo',
  // Relative asset paths: the demo runs from file://, any static host,
  // or a subpath (e.g. GitHub Pages) with zero config.
  base: './',
  server: { port: 5173 },
  build: {
    outDir: '../dist-demo',
    rollupOptions: {
      input: {
        main: 'demo/index.html',
        v10: 'demo/v10.html',
        living: 'demo/living.html',
        director: 'demo/director.html',
        import: 'demo/import.html',
        deadramp: 'demo/deadramp.html',
        desktop: 'demo/desktop.html',
        blenderInverse: 'demo/blender-inverse.html',
        voice: 'demo/voice.html',
        guide: 'demo/guide.html',
        complete: 'demo/complete.html',
        quest: 'demo/quest.html',
        studio: 'demo/studio.html',
        ceiling: 'demo/ceiling.html',
        quantum: 'demo/quantum.html',
        liveQuality: 'demo/live-quality.html',
        selfImprove: 'demo/self-improve.html',
        batch: 'demo/batch.html',
        integrated: 'demo/integrated.html',
        sensors: 'demo/sensors.html',
        biosignals: 'demo/biosignals.html',
        synesthesia: 'demo/synesthesia.html',
        blocks: 'demo/blocks.html',
        gambit: 'demo/gambit.html',
        anim: 'demo/anim.html',
        surfaces: 'demo/surfaces.html',
        versions: 'demo/versions.html',
        romInverse: 'demo/***REMOVED***',
      },
    },
  },
});
