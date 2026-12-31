# Marina Bay, replanned

A 3D simulation of Singapore's Marina Bay. Plant trees, turn roads into parks, switch
cars to electric and add rooftop solar, then see how CO2, air quality, street
temperature and oxygen change.

**Try it:** https://nicholas1811.github.io/marina-bay-simulation/

You can also download `index.html` and open it directly. It works offline.

## About the numbers

The figures are rough estimates for an illustrative district, not measurements. They
all live in `src/model.js`, so they are easy to replace with sourced data. Haze is
exaggerated to make air quality visible. Building positions and shapes are approximate.

## Changing it

Needs Node.js 20.11 or later.

```
npm install
npm test
npm run build
```

`npm run build` bundles `src/` into `index.html`. Commit that file to update the site.
