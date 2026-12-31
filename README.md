# Home solar guide

An interactive 3D guide to home solar in South Africa: how it works, how it connects to a house, and what happens when there is no sun.

**Open it: https://emmanuel-esplin.github.io/home-solar-guide/**

![A 3D house with solar panels, an inverter and batteries beside the system controls](docs/screenshot.png)

## What you can do

- **Build a system** from Sunsynk inverters (3.6 to 16 kW), Sunsynk batteries (L5.1, W5.3, W10.6) and Canadian Solar panels (410, 600 and 620 W), and watch solar, load, battery and grid change through the day
- **Check that it fits together**: string voltage on a cold morning, panel current, panel power and battery current
- **Compare DC and AC** in 3D, including the inside of an inverter
- **Follow the wiring** from the roof to the plugs, with live volts and amps
- **Work out your load** and get a starting system for it
- **Take away the sun or the grid** and see how long the battery lasts
- **Look inside a solar geyser** and see what the backup element and a geyser blanket do on cloudy days

It is a learning tool, not a design. Have a registered electrician design and certify a real system.

## Run it locally

There is nothing to install or build.

```sh
npm start   # serves http://localhost:8080 (needs Python 3)
npm test    # checks the energy model (needs Node 22 or later)
```

## Where things are

| File | Contents |
| --- | --- |
| `js/data.js` | Product ratings, climate, appliances, assumptions and sources |
| `js/sun.js` | Sun position and light on the roof |
| `js/sim.js` | Strings, design checks, load, geyser and energy flow |
| `js/stage.js` | Shared 3D setup |
| `js/house3d.js`, `js/current3d.js`, `js/geyser3d.js` | The three 3D scenes |
| `js/charts.js` | Time charts |
| `js/app.js` | The page |

To add a product, copy its datasheet values into `js/data.js` and add the datasheet to `SOURCES`.

## Accuracy

Equipment ratings come from the manufacturers' datasheets. Sunshine and temperature are NASA POWER monthly averages. Losses, appliance wattages, heavy-cloud light and hot water use are assumptions, listed in `ASSUME` and on the page. The clouds on an average day are invented, but the daily total matches the monthly average.

Not linked to Sunsynk or Canadian Solar.

## License

[MIT](LICENSE). 3D drawing uses [Three.js](https://threejs.org), included in `vendor/` under its own [MIT licence](vendor/three-LICENSE.txt).
