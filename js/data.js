// Product values are copied from the manufacturers' datasheets listed in SOURCES.
// Anything typical or assumed lives in ASSUME, so it is easy to find and change.

export const PANELS = [
  { id: 'cs6r410', name: 'HiKu6 410 W', model: 'CS6R-410MS-HL', w: 410, vmp: 31.2, imp: 13.15, voc: 37.2, isc: 14.01, tP: -0.0034, tV: -0.0026, nmot: 41, h: 1.722, b: 1.134, kg: 22.4 },
  { id: 'cs7l600', name: 'HiKu7 600 W', model: 'CS7L-600MS', w: 600, vmp: 34.9, imp: 17.20, voc: 41.3, isc: 18.47, tP: -0.0034, tV: -0.0026, nmot: 41, h: 2.172, b: 1.303, kg: 31 },
  { id: 'cs61620', name: 'TOPHiKu6 620 W', model: 'CS6.1-72TD-620', w: 620, vmp: 44.8, imp: 13.84, voc: 52.6, isc: 14.78, tP: -0.0029, tV: -0.0025, nmot: 41, h: 2.382, b: 1.134, kg: 33.6 },
];

const mppt = { vmax: 500, vlo: 150, vhi: 425 };
export const INVERTERS = [
  { id: 's36', name: 'Sunsynk 3.6 kW', model: 'SUNSYNK-3.6K-SG01LP1', ac: 3600, dc: 4680, batA: 90, trackers: 2, per: 1, imax: 13, iscMax: 17, ...mppt },
  { id: 's5', name: 'Sunsynk 5 kW', model: 'SUNSYNK-5K-SG01LP1', ac: 5000, dc: 6500, batA: 120, trackers: 2, per: 1, imax: 13, iscMax: 17, ...mppt },
  { id: 's8', name: 'Sunsynk 8 kW', model: 'SUNSYNK-8K-SG01LP1', ac: 8000, dc: 10400, batA: 190, trackers: 2, per: 2, imax: 26, iscMax: 44, ...mppt },
  { id: 's12', name: 'Sunsynk 12 kW', model: 'SUNSYNK-12K-SG01LP1', ac: 12000, dc: 15600, batA: 220, trackers: 3, per: 2, imax: 26, iscMax: 44, ...mppt },
  { id: 's16', name: 'Sunsynk 16 kW', model: 'SUNSYNK-16K-SG01LP1', ac: 16000, dc: 20800, batA: 290, trackers: 3, per: 2, imax: 26, iscMax: 44, ...mppt },
];

// rec: recommended current, max: highest continuous discharge current, per battery.
export const BATTERIES = [
  { id: 'l51', name: 'Sunsynk L5.1', model: 'SUNSYNK-L5.1', kwh: 5.12, usable: 4.61, rec: 50, max: 100, chg: 100, size: [0.44, 0.62, 0.135] },
  { id: 'w53', name: 'Sunsynk W5.3', model: 'SUNSYNK-W5.3', kwh: 5.32, usable: 4.79, rec: 50, max: 100, chg: 100, size: [0.44, 0.62, 0.135] },
  { id: 'w106', name: 'Sunsynk W10.6', model: 'SUNSYNK-W10.6', kwh: 10.64, usable: 9.58, rec: 104, max: 240, chg: 200, size: [0.61, 0.76, 0.2] },
];
export const VBAT = 51.2;

// NASA POWER monthly climatology. ghi/clear/dif in kWh/m²/day, temp in °C, January first.
// cold is the lowest temperature on record in the dataset, used for the string voltage check.
export const CITIES = [
  { id: 'jhb', name: 'Johannesburg', lat: -26.2, lon: 28.05, cold: -4.8,
    ghi: [6.67, 6.29, 5.58, 4.73, 4.34, 3.95, 4.29, 5.04, 6.03, 6.47, 6.83, 6.80], clear: [8.67, 8.03, 7.01, 5.78, 4.77, 4.25, 4.52, 5.38, 6.59, 7.74, 8.62, 8.89], dif: [2.65, 2.54, 2.08, 1.60, 0.98, 0.77, 0.77, 1.00, 1.33, 1.92, 2.37, 2.77], temp: [21.6, 21.4, 19.9, 16.7, 13.3, 10.0, 9.9, 13.1, 17.3, 19.9, 20.7, 21.5] },
  { id: 'cpt', name: 'Cape Town', lat: -33.93, lon: 18.42, cold: 9.2,
    ghi: [8.40, 7.54, 6.12, 4.48, 3.11, 2.63, 2.92, 3.68, 5.04, 6.60, 7.86, 8.46], clear: [9.01, 8.09, 6.68, 5.09, 3.80, 3.23, 3.50, 4.54, 6.01, 7.56, 8.76, 9.24], dif: [1.66, 1.43, 1.33, 1.10, 1.00, 0.83, 0.87, 1.17, 1.52, 1.70, 1.86, 1.81], temp: [20.0, 20.3, 19.3, 17.7, 16.5, 15.1, 14.4, 14.3, 15.0, 16.2, 17.4, 19.1] },
  { id: 'dbn', name: 'Durban', lat: -29.86, lon: 31.02, cold: 12.6,
    ghi: [6.15, 5.95, 5.16, 4.11, 3.52, 3.09, 3.29, 3.81, 4.45, 5.00, 5.51, 5.97], clear: [8.44, 7.73, 6.56, 5.21, 4.06, 3.55, 3.77, 4.58, 5.81, 7.16, 8.17, 8.59], dif: [2.35, 2.14, 1.82, 1.46, 1.11, 0.94, 0.99, 1.31, 1.68, 2.03, 2.29, 2.41], temp: [24.5, 25.0, 24.7, 23.4, 22.3, 20.8, 20.0, 20.0, 20.4, 21.0, 21.9, 23.3] },
  { id: 'blm', name: 'Bloemfontein', lat: -29.12, lon: 26.22, cold: -5.5,
    ghi: [7.55, 6.76, 5.95, 4.74, 4.00, 3.56, 3.92, 4.76, 5.94, 6.95, 7.71, 7.91], clear: [9.02, 8.20, 7.01, 5.61, 4.46, 3.91, 4.19, 5.16, 6.53, 7.89, 8.94, 9.30], dif: [2.17, 2.09, 1.76, 1.36, 0.96, 0.77, 0.75, 0.97, 1.30, 1.76, 2.04, 2.21], temp: [24.4, 23.4, 21.2, 16.7, 12.8, 8.8, 8.5, 11.3, 16.1, 19.7, 21.6, 23.7] },
  { id: 'gqb', name: 'Gqeberha', lat: -33.96, lon: 25.6, cold: 8.3,
    ghi: [6.91, 6.23, 5.31, 4.05, 3.15, 2.78, 3.01, 3.79, 4.93, 5.83, 6.75, 7.17], clear: [8.81, 7.90, 6.55, 5.03, 3.78, 3.24, 3.50, 4.50, 5.94, 7.44, 8.61, 9.07], dif: [2.23, 2.01, 1.62, 1.36, 1.09, 0.88, 0.91, 1.14, 1.58, 1.97, 2.28, 2.28], temp: [21.9, 22.2, 21.3, 19.6, 18.1, 16.3, 15.8, 16.0, 16.9, 18.1, 19.1, 20.7] },
  { id: 'plk', name: 'Polokwane', lat: -23.9, lon: 29.45, cold: -1.9,
    ghi: [6.59, 6.25, 5.65, 4.81, 4.54, 4.06, 4.31, 5.03, 5.83, 6.26, 6.44, 6.43], clear: [8.55, 8.04, 7.13, 5.97, 5.01, 4.49, 4.73, 5.50, 6.50, 7.54, 8.38, 8.65], dif: [2.67, 2.58, 2.15, 1.68, 1.09, 0.98, 1.01, 1.17, 1.46, 1.91, 2.41, 2.65], temp: [22.4, 22.3, 20.9, 18.4, 15.5, 12.5, 12.1, 15.2, 18.7, 20.9, 21.8, 22.5] },
];
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WEATHER = [
  { id: 'clear', name: 'Clear sky' },
  { id: 'average', name: 'Average day' },
  { id: 'overcast', name: 'Heavy cloud' },
];

// Typical appliances. runs = [start hour, hours]; surge = start-up power ÷ running power;
// essential = usually wired to the backed-up side of the inverter.
export const APPLIANCES = [
  { id: 'fridge', name: 'Fridge-freezer', w: 150, qty: 1, surge: 3, essential: true, runs: Array.from({ length: 16 }, (_, i) => [i * 1.5, 0.5]) },
  { id: 'wifi', name: 'Wi-Fi router', w: 12, qty: 1, surge: 1, essential: true, runs: [[0, 24]] },
  { id: 'alarm', name: 'Alarm and gate', w: 30, qty: 1, surge: 1, essential: true, runs: [[0, 24]] },
  { id: 'lights', name: 'LED lights', w: 8, qty: 12, surge: 1, essential: true, runs: [[5, 1.5], [18, 4.5]] },
  { id: 'tv', name: 'TV and decoder', w: 120, qty: 1, surge: 1, essential: true, runs: [[17, 5]] },
  { id: 'laptop', name: 'Laptop', w: 65, qty: 2, surge: 1, essential: true, runs: [[8, 8]] },
  { id: 'micro', name: 'Microwave', w: 1200, qty: 1, surge: 1.3, essential: true, runs: [[7, 1 / 12], [18.5, 1 / 6]] },
  { id: 'kettle', name: 'Kettle', w: 2000, qty: 1, surge: 1, essential: true, runs: [[6, 1 / 12], [10, 1 / 12], [16, 1 / 12]] },
  { id: 'hob', name: 'Hob plate', w: 1500, qty: 1, surge: 1, essential: false, runs: [[17.75, 1]] },
  { id: 'oven', name: 'Oven', w: 2400, qty: 1, surge: 1, essential: false, runs: [[17.5, 0.5]] },
  { id: 'wash', name: 'Washing machine', w: 700, qty: 1, surge: 2, essential: false, runs: [[10, 1]] },
  { id: 'pool', name: 'Pool pump', w: 750, qty: 1, surge: 3, essential: false, runs: [[9, 6]] },
  { id: 'aircon', name: 'Air conditioner', w: 1200, qty: 0, surge: 1.5, essential: false, runs: [[13, 5]] },
  { id: 'heater', name: 'Bar heater', w: 1500, qty: 0, surge: 1, essential: false, runs: [[18, 3]] },
  { id: 'dryer', name: 'Tumble dryer', w: 2500, qty: 0, surge: 1.5, essential: false, runs: [[11, 1]] },
  { id: 'borehole', name: 'Borehole pump', w: 1100, qty: 0, surge: 3, essential: false, runs: [[8, 1.5]] },
];

export const COLLECTORS = {
  flat: { name: 'Flat plate', eta0: 0.75, a1: 4.0, a2: 0.015 },
  tubes: { name: 'Evacuated tubes', eta0: 0.65, a1: 1.5, a2: 0.008 },
};

export const ASSUME = {
  pvLoss: 0.10,        // dust, wiring and panel mismatch
  toAC: 0.965,         // DC to AC, the datasheet's Euro efficiency
  battery: 0.96,       // each way, in and out of the battery
  idleBase: 30, idleShare: 0.006, // inverter's own use: 30 W + 0.6 % of its rating
  overcast: 0.18,      // heavy cloud lets through this share of clear-sky light
  hotCell: 70,         // °C, for the lowest string voltage
  dayNight: 6,         // °C above and below the monthly mean
  geyserUA: 1.3,       // W/K for a 150-litre tank, about 1.4 kWh a day
  blanket: 0.20,       // share of the tank's heat loss that a geyser blanket stops
  waterIn: 17,         // °C cold supply
  showerPerPerson: 45, // litres a day at 40 °C
  elementW: 3000,
};

export const SOURCES = [
  ['Sunsynk 3.6 kW and 5 kW datasheet', 'https://cdn.shopify.com/s/files/1/0521/6006/9799/files/sunsynk_5kw_datasheet.pdf'],
  ['Sunsynk 8 kW datasheet', 'https://cdn.shopify.com/s/files/1/0247/0664/6106/files/Sunsynk_Hybrid_Inverter_8kW_Datasheet_v22_English.pdf'],
  ['Sunsynk 12, 14 and 16 kW datasheet', 'https://cdn.yesss.co.uk/documents/2031991_03_SUNSYNK16KSG01LP1_Datasheet_2b27b75ecd4e1ec2ad70fa4678195af4.pdf'],
  ['Sunsynk L5.1 battery datasheet', 'https://portal.segen.co.uk/reseller/docs/Sunsynk_L5.1_Datasheet_v5_English.pdf'],
  ['Sunsynk W5.3 battery datasheet', 'https://solarproof.com.au/datasheets/battery_datasheet_Sunsynk_W5.3_Datasheet_v2_English.pdf'],
  ['Sunsynk W10.6 battery datasheet', 'https://solarproof.com.au/datasheets/battery_datasheet_Sunsynk_W10.6_Datasheet_v2_English.pdf'],
  ['Canadian Solar HiKu6 datasheet', 'https://www.vicoexport.com/wp-content/uploads/2024/04/CS-Datasheet-HiKu6_CS6R-MS-HL_v1.3_F23_EN_395-420W_Vico_Export_Solar_Energy.pdf'],
  ['Canadian Solar HiKu7 datasheet', 'https://cdn.shopify.com/s/files/1/0265/3788/5730/files/CS-Datasheet-HiKu7_CS7L-MS_v2.4_EN_1.pdf'],
  ['Canadian Solar TOPHiKu6 datasheet', 'https://cdn.shopify.com/s/files/1/0809/2316/5014/files/Datasheet-TOPHiKu6_CS6.1-72TD-595W-600W-605W-610W-615W-620W.pdf'],
  ['NASA POWER climate averages', 'https://power.larc.nasa.gov/'],
  ['City of Cape Town rules for home generation (SSEG)', 'https://resource.capetown.gov.za/documentcentre/Documents/Procedures,%20guidelines%20and%20regulations/Requirements%20for%20Small-Scale%20Embedded%20Generation.pdf'],
  ['Eskom hot water factsheet', 'https://www.eskom.co.za/eas/wp-content/uploads/2023/08/Hot-Water-management-Factsheet-FINAL.pdf'],
  ['Study of geyser blankets and standing losses', 'https://www.emerald.com/insight/content/doi/10.1108/JEDT-06-2017-0055/full/html'],
  ['CPUT research on insulating geysers', 'https://digitalknowledge.cput.ac.za/handle/11189/3457'],
  ['Stellenbosch University on Legionella in geysers', 'https://scholar.sun.ac.za/handle/10019.1/105286'],
];
