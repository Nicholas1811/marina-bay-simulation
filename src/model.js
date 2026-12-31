// Rough estimates for an illustrative Marina Bay district, not measurements.
// Replace the values here to use sourced figures.
export const ASSUMPTIONS = {
  roadCount: 6,
  maxTrees: 20000,
  treeCo2KgPerYear: 22,
  oxygenPerCo2: 32 / 44,
  treesPerPark: 150,
  vehicleKmPerDay: 150000,
  trafficRemovedByClosure: 0.4,
  petrolCo2KgPerKm: 0.17,
  evKwhPerKm: 0.18,
  gridCo2KgPerKwh: 0.4,
  buildingGwhPerYear: 300,
  fullSolarGwhPerYear: 24,
  pm25Background: 12,
  pm25Traffic: 5,
  evPm25Cut: 0.5,
  treePm25Cut: 0.05,
  streetTempC: 32,
  treeCoolingC: 1.5,
  parkCoolingC: 0.25,
  evCoolingC: 0.2,
};

const A = ASSUMPTIONS;
const KG_PER_TONNE = 1000;
const KWH_PER_GWH = 1e6;

const clamp = (value, max) => (Number.isFinite(value) ? Math.min(Math.max(value, 0), max) : 0);
const countParks = (parks) => parks.filter(Boolean).length;

export function initialState() {
  return { trees: 0, evShare: 0, solarShare: 0, parks: Array(A.roadCount).fill(false) };
}

export function sanitizeState(state) {
  return {
    trees: clamp(state.trees, A.maxTrees),
    evShare: clamp(state.evShare, 1),
    solarShare: clamp(state.solarShare, 1),
    parks: Array.from({ length: A.roadCount }, (_, i) => Boolean(state.parks?.[i])),
  };
}

// Each closure acts on that road's original share, so the order never matters.
function remainingTraffic(parks) {
  return 1 - (A.trafficRemovedByClosure * countParks(parks)) / A.roadCount;
}

// Share of the original district traffic on each road. With every road closed,
// the remaining traffic uses roads outside the scene.
export function roadTraffic(parks) {
  const open = A.roadCount - countParks(parks);
  return parks.map((isPark) => (isPark ? 0 : remainingTraffic(parks) / open));
}

export function computeImpact(rawState) {
  const { trees, evShare, solarShare, parks } = sanitizeState(rawState);
  const parkCount = countParks(parks);
  const traffic = remainingTraffic(parks);
  const kmPerYear = A.vehicleKmPerDay * 365;
  const evCo2KgPerKm = A.evKwhPerKm * A.gridCo2KgPerKwh;
  const treeCo2 = (count) => (count * A.treeCo2KgPerYear) / KG_PER_TONNE;
  const gridCo2 = (gwh) => (gwh * KWH_PER_GWH * A.gridCo2KgPerKwh) / KG_PER_TONNE;
  const petrolCo2 = (kmPerYear * A.petrolCo2KgPerKm) / KG_PER_TONNE;

  const parkTreeCo2 = treeCo2(parkCount * A.treesPerPark);
  const breakdown = {
    trees: treeCo2(trees),
    parks: petrolCo2 * (1 - traffic) + parkTreeCo2,
    ev: (kmPerYear * traffic * evShare * (A.petrolCo2KgPerKm - evCo2KgPerKm)) / KG_PER_TONNE,
    solar: gridCo2(A.fullSolarGwhPerYear) * solarShare,
  };
  const co2Avoided = breakdown.trees + breakdown.parks + breakdown.ev + breakdown.solar;
  const treeShare = trees / A.maxTrees;

  return {
    co2Avoided,
    co2Percent: (co2Avoided / (petrolCo2 + gridCo2(A.buildingGwhPerYear))) * 100,
    breakdown,
    pm25:
      A.pm25Background +
      A.pm25Traffic * traffic * (1 - A.evPm25Cut * evShare) * (1 - A.treePm25Cut * treeShare),
    tempC:
      A.streetTempC - A.treeCoolingC * treeShare - A.parkCoolingC * parkCount - A.evCoolingC * evShare,
    oxygenTonnes: (breakdown.trees + parkTreeCo2) * A.oxygenPerCo2,
  };
}
