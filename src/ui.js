// The control panel and the readouts. It reports changes and draws state.
import { ASSUMPTIONS as A, computeImpact, initialState } from './model.js';
import { ROAD_NAMES } from './scene/streets.js';

const START = computeImpact(initialState());
const whole = (value) => Math.round(value).toLocaleString('en-SG');
const tonnes = (value) => `${whole(value)} t`;
const percent = (share) => `${Math.round(share * 100)}%`;
const change = (drop, describe) => (drop < 0.05 ? 'No change yet' : describe(drop.toFixed(1)));

export function formatImpact(impact) {
  return {
    co2: tonnes(impact.co2Avoided),
    co2Percent: `${impact.co2Percent.toFixed(1)}%`,
    pm25: `${impact.pm25.toFixed(1)} µg/m³`,
    pm25Change: change(START.pm25 - impact.pm25, (n) => `${n} lower`),
    temp: `${impact.tempC.toFixed(1)} °C`,
    tempChange: change(START.tempC - impact.tempC, (n) => `${n} °C cooler`),
    oxygen: tonnes(impact.oxygenTonnes),
  };
}

const SLIDERS = [
  { key: 'trees', label: 'Extra trees', source: 'trees', max: A.maxTrees, step: 250, show: whole },
  { key: 'evShare', label: 'Electric vehicles', source: 'ev', max: 1, step: 0.01, show: percent },
  { key: 'solarShare', label: 'Rooftop solar', source: 'solar', max: 1, step: 0.01, show: percent },
];

const sliderMarkup = ({ key, label, source, max, step }) => `
  <div class="control">
    <label for="${key}">${label}</label><output for="${key}" data-value="${key}"></output>
    <input type="range" id="${key}" min="0" max="${max}" step="${step}" value="0">
    <p class="effect" data-effect="${source}"></p>
  </div>`;

const panelMarkup = () => `
  <h1>Marina Bay, replanned</h1>
  <p class="intro">Change the district and watch its air, heat and carbon respond.</p>
  ${SLIDERS.map(sliderMarkup).join('')}
  <fieldset class="control">
    <legend>Turn roads into parks</legend>
    <p class="hint">Click a road in the scene, or choose one here.</p>
    <div class="roads">
      ${ROAD_NAMES.map((name, i) => `<button type="button" data-road="${i}" aria-pressed="false">${name}</button>`).join('')}
    </div>
    <p class="effect" data-effect="parks"></p>
  </fieldset>
  <button type="button" class="reset">Reset</button>
  <details>
    <summary>About these numbers</summary>
    <p>These are rough estimates for an illustrative district, not measurements. Buildings produce most of the CO₂ here, so solar and less traffic cut more carbon than trees do. Trees and parks do the most for heat. Haze is exaggerated so you can see air quality change; CO₂ itself is invisible.</p>
    <ul>
      <li>A tree absorbs ${A.treeCo2KgPerYear} kg of CO₂ a year. Each extra tree drawn stands for ten, and each new park adds ${A.treesPerPark} trees.</li>
      <li>Cars drive ${whole(A.vehicleKmPerDay)} km a day in the district. Electric cars are shown in green.</li>
      <li>Closing a road removes ${percent(A.trafficRemovedByClosure)} of its traffic. The rest moves to other roads. If all six close, it leaves by roads outside the scene and still counts.</li>
      <li>A petrol car emits ${A.petrolCo2KgPerKm} kg of CO₂ per km. An electric car uses ${A.evKwhPerKm} kWh, and each kWh from the grid emits ${A.gridCo2KgPerKwh} kg.</li>
      <li>Buildings use ${A.buildingGwhPerYear} GWh a year. Solar on every roof supplies ${A.fullSolarGwhPerYear} GWh.</li>
      <li>Fine particles start at ${START.pm25} µg/m³, of which ${A.pm25Traffic} come from traffic.</li>
    </ul>
  </details>`;

const readout = (key, label, note) => `
  <div class="readout"><dt>${label}</dt><dd><strong data-readout="${key}"></strong><span ${note}></span></dd></div>`;

const readoutsMarkup = () => `
  ${readout('co2', 'CO₂ avoided a year', 'data-note="co2"')}
  ${readout('pm25', 'Fine particles (PM2.5)', 'data-note="pm25"')}
  ${readout('temp', 'Street temperature', 'data-note="temp"')}
  ${readout('oxygen', 'Oxygen added a year', 'data-note="oxygen"')}`;

export function createUI(root, { onChange, onHoverRoad, onReset }) {
  root.innerHTML = `
    <section class="panel" aria-label="Controls">${panelMarkup()}</section>
    <dl class="readouts" aria-label="Results">${readoutsMarkup()}</dl>`;
  const find = (selector) => root.querySelector(selector);
  const roadButtons = [...root.querySelectorAll('[data-road]')];
  let current = initialState();

  for (const { key } of SLIDERS) {
    find(`#${key}`).addEventListener('input', (event) => onChange({ ...current, [key]: Number(event.target.value) }));
  }
  roadButtons.forEach((button, index) => {
    button.addEventListener('click', () =>
      onChange({ ...current, parks: current.parks.map((isPark, i) => (i === index ? !isPark : isPark)) }));
    button.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') onHoverRoad(index);
    });
    // Keyboard focus only: a tap also focuses, and would leave the highlight on.
    button.addEventListener('focus', () => {
      if (button.matches(':focus-visible')) onHoverRoad(index);
    });
    for (const type of ['pointerleave', 'blur']) button.addEventListener(type, () => onHoverRoad(null));
  });
  find('.reset').addEventListener('click', onReset);

  return {
    panel: find('.panel'),
    readouts: find('.readouts'),
    render(state, impact) {
      current = state;
      for (const { key, max, show } of SLIDERS) {
        const input = find(`#${key}`);
        input.value = state[key];
        input.style.setProperty('--fill', percent(state[key] / max));
        find(`[data-value="${key}"]`).textContent = show(state[key]);
      }
      roadButtons.forEach((button, i) => button.setAttribute('aria-pressed', state.parks[i]));
      for (const [source, avoided] of Object.entries(impact.breakdown)) {
        find(`[data-effect="${source}"]`).textContent = `Avoids ${tonnes(avoided)} of CO₂ a year`;
      }
      const text = formatImpact(impact);
      for (const key of ['co2', 'pm25', 'temp', 'oxygen']) find(`[data-readout="${key}"]`).textContent = text[key];
      find('[data-note="co2"]').textContent = `${text.co2Percent} of the district’s total`;
      find('[data-note="pm25"]').textContent = text.pm25Change;
      find('[data-note="temp"]').textContent = text.tempChange;
      find('[data-note="oxygen"]').textContent = impact.oxygenTonnes > 0 ? 'From your new trees' : 'No change yet';
    },
  };
}
