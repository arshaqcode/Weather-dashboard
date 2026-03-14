/* ═══════════════════════════════════════════════════
   ETHER v3 — app.js
   Data: Open-Meteo (free, no API key)
   ═══════════════════════════════════════════════════ */

// ── Weather maps ──
const W_ICON = {
  0:'☀️',1:'🌤️',2:'⛅',3:'☁️',45:'🌫️',48:'🌫️',
  51:'🌦️',53:'🌦️',55:'🌧️',61:'🌧️',63:'🌧️',65:'⛈️',
  71:'🌨️',73:'🌨️',75:'❄️',77:'🌨️',80:'🌦️',81:'🌧️',82:'⛈️',
  85:'🌨️',86:'❄️',95:'⛈️',96:'⛈️',99:'⛈️'
};
const W_DESC = {
  0:'Clear Sky',1:'Mainly Clear',2:'Partly Cloudy',3:'Overcast',
  45:'Foggy',48:'Rime Fog',51:'Light Drizzle',53:'Moderate Drizzle',55:'Dense Drizzle',
  61:'Slight Rain',63:'Moderate Rain',65:'Heavy Rain',71:'Slight Snow',73:'Moderate Snow',
  75:'Heavy Snow',77:'Snow Grains',80:'Slight Showers',81:'Moderate Showers',82:'Violent Showers',
  85:'Snow Showers',86:'Heavy Snow Showers',95:'Thunderstorm',96:'Thunderstorm + Hail',99:'Heavy Thunderstorm'
};
const DAYS_S = ['SUN','MON','TUE','WED','THU','FRI','SAT'];

// ── App state ──
let UNIT = 'C';
let rawData = null;
let appState = { lat: 16.5062, lon: 80.6480, city: 'Vijayawada', region: 'Andhra Pradesh', country: 'IN' };

// ── Unit conversion ──
const toC = c => Math.round(c);
const toF = c => Math.round(c * 9/5 + 32);
const cvt = c => UNIT === 'C' ? toC(c) : toF(c);
const uSuffix = () => '°' + UNIT;

window.setUnit = u => {
  UNIT = u;
  document.getElementById('btn-c').classList.toggle('active', u==='C');
  document.getElementById('btn-f').classList.toggle('active', u==='F');
  document.getElementById('h-unit').textContent = u;
  if (rawData) renderAll(rawData);
};

// ── Live clock — runs every second, never stops ──
(function startClock() {
  function tick() {
    const now = new Date();
    const te = document.getElementById('clk-time');
    const de = document.getElementById('clk-date');
    if (te) te.textContent = now.toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit', second:'2-digit', hour12: false });
    if (de) de.textContent = now.toLocaleDateString('en-IN', { weekday:'short', day:'numeric', month:'short', year:'numeric' });
  }
  tick();
  setInterval(tick, 1000);
})();

// ── Helpers ──
function degToCompass(d) {
  return ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round(d/22.5)%16];
}
function beaufort(kmh) {
  if(kmh<1)   return [0,'Calm'];
  if(kmh<6)   return [1,'Light Air'];
  if(kmh<12)  return [2,'Light Breeze'];
  if(kmh<20)  return [3,'Gentle Breeze'];
  if(kmh<29)  return [4,'Moderate Breeze'];
  if(kmh<39)  return [5,'Fresh Breeze'];
  if(kmh<50)  return [6,'Strong Breeze'];
  if(kmh<62)  return [7,'Near Gale'];
  if(kmh<75)  return [8,'Gale'];
  if(kmh<89)  return [9,'Strong Gale'];
  if(kmh<103) return [10,'Storm'];
  if(kmh<118) return [11,'Violent Storm'];
  return [12,'Hurricane Force'];
}
function dewPt(t, rh) {
  const a=17.27, b=237.7, al=(a*t)/(b+t)+Math.log(rh/100);
  return (b*al)/(a-al);
}
function fmtTime(d, tz) {
  return d.toLocaleTimeString('en-IN', { hour:'2-digit', minute:'2-digit', hour12:true, timeZone: tz||undefined });
}
function estimateAQI(vis_m) {
  const vk = vis_m/1000;
  const aqi = Math.round(Math.max(5, Math.min(500, 650/Math.max(vk,0.4)-8)));
  let cat, col, desc, advice;
  if(aqi<=50)  { cat='Good';                      col='#34d399'; desc='Air quality is satisfactory with minimal risk.'; advice='✅ Perfect for all outdoor activities.' }
  else if(aqi<=100){ cat='Moderate';              col='#facc15'; desc='Acceptable quality. Unusually sensitive people may have symptoms.'; advice='⚠️ Sensitive groups: consider limiting prolonged outdoor exertion.' }
  else if(aqi<=150){ cat='Unhealthy for Sensitive'; col='#f97316'; desc='Sensitive groups may experience health effects.'; advice='🚫 Elderly, children, people with heart/lung conditions: reduce outdoor activity.' }
  else if(aqi<=200){ cat='Unhealthy';             col='#ef4444'; desc='Everyone may experience health effects.'; advice='❌ Reduce prolonged/heavy outdoor exertion. Take breaks in clean air.' }
  else if(aqi<=300){ cat='Very Unhealthy';        col='#8b5cf6'; desc='Health alert — significant risk to the entire population.'; advice='⛔ Avoid all outdoor physical activity. Keep windows closed.' }
  else              { cat='Hazardous';            col='#7f1d1d'; desc='Emergency conditions — health warning for everyone.'; advice='🆘 Stay indoors. Air purifiers recommended. Seek medical advice if unwell.' }
  return { aqi, cat, col, desc, advice, pm25: Math.round(aqi*.11+2), pm10: Math.round(aqi*.2+5), oz: Math.round(aqi*.07+18) };
}

// ── Fetch ──
async function fetchWeather(lat, lon) {
  const url = 'https://api.open-meteo.com/v1/forecast?' +
    `latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,` +
    `wind_speed_10m,wind_direction_10m,wind_gusts_10m,surface_pressure,visibility,` +
    `uv_index,cloud_cover,precipitation` +
    `&hourly=temperature_2m,apparent_temperature,weather_code,precipitation_probability,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,` +
    `sunrise,sunset,precipitation_probability_max,wind_speed_10m_max` +
    `&timezone=auto&forecast_days=7`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('Weather API error');
  return r.json();
}
async function geocode(q) {
  const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=en&format=json`);
  const d = await r.json();
  if (!d.results?.length) throw new Error('Not found');
  const x = d.results[0];
  return { lat: x.latitude, lon: x.longitude, city: x.name, region: x.admin1||'', country: x.country_code };
}

// ── RENDER ALL ──
function renderAll(data) {
  const c = data.current;
  const now = new Date();
  const tz  = data.timezone || 'Asia/Kolkata';

  // HERO
  setText('h-city',   appState.city);
  setText('h-cc',     appState.country);
  setText('h-region', appState.region || appState.country);
  setText('h-temp',   cvt(c.temperature_2m));
  setText('h-hi',     cvt(data.daily.temperature_2m_max[0]));
  setText('h-lo',     cvt(data.daily.temperature_2m_min[0]));
  setText('h-cond',   W_DESC[c.weather_code] ?? 'Clear Sky');
  setText('h-feel',   `Feels like ${cvt(c.apparent_temperature)}${uSuffix()} · ${c.relative_humidity_2m}% humidity`);
  setText('h-icon',   W_ICON[c.weather_code] ?? '🌡️');
  setText('hs-wind',  `${Math.round(c.wind_speed_10m)} km/h ${degToCompass(c.wind_direction_10m)}`);
  setText('hs-hum',   c.relative_humidity_2m + '%');
  setText('hs-uv',    (c.uv_index ?? '--') + '');
  setText('hs-pres',  Math.round(c.surface_pressure) + ' hPa');
  setText('hs-vis',   (c.visibility/1000).toFixed(1) + ' km');
  setText('hs-dew',   cvt(dewPt(c.temperature_2m, c.relative_humidity_2m)) + uSuffix());
  setText('hs-cloud', (c.cloud_cover ?? '--') + '%');
  setText('hs-precip',(c.precipitation ?? 0).toFixed(1) + ' mm');
  setText('hf-updated','Updated ' + fmtTime(now, tz));
  setText('hf-local', 'Local ' + fmtTime(new Date(), tz));
  setText('hf-coords', `${Math.abs(appState.lat).toFixed(2)}°${appState.lat>=0?'N':'S'} ${Math.abs(appState.lon).toFixed(2)}°${appState.lon>=0?'E':'W'}`);
  setText('hf-tz', tz.replace('_',' '));

  renderHourly(data.hourly, now);
  renderWeekly(data.daily);
  renderWind(c);
  renderSun(data.daily.sunrise[0], data.daily.sunset[0], tz);
  renderAtmo(c);
  renderPrecip(data.daily);
  renderAQI(c.visibility);
}

function setText(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

// ── HOURLY ──
function renderHourly(hourly, now) {
  const wrap = document.getElementById('hourly-cards');
  wrap.innerHTML = '';
  const hr = now.getHours();
  const rawTemps = [];

  for (let i = hr; i < hr+24 && i < hourly.time.length; i++) {
    const t   = new Date(hourly.time[i]);
    const h   = t.getHours();
    const lbl = (i===hr) ? 'Now' : h===0 ? '12AM' : h<12 ? h+'AM' : h===12 ? '12PM' : (h-12)+'PM';
    const tmp = cvt(hourly.temperature_2m[i]);
    const pop = hourly.precipitation_probability[i] ?? 0;
    const ws  = Math.round(hourly.wind_speed_10m[i]);
    rawTemps.push(hourly.temperature_2m[i]);

    const el = document.createElement('div');
    el.className = 'hc' + (i===hr?' now':'');
    el.innerHTML = `
      <div class="hc-time">${lbl}</div>
      <div class="hc-icon">${W_ICON[hourly.weather_code[i]]??'🌡️'}</div>
      <div class="hc-temp">${tmp}°</div>
      ${pop>0?`<div class="hc-pop">💧${pop}%</div>`:''}
      <div class="hc-wind">💨${ws}</div>
    `;
    wrap.appendChild(el);
  }
  drawSparkline(rawTemps.slice(0,24), hr);
  // Update timestamp
  const upd = document.getElementById('hourly-updated');
  if(upd) upd.textContent = 'Updated '+now.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});
}

function drawSparkline(rawTemps, startHr) {
  const svg = document.getElementById('spark-svg');
  const labelsEl = document.getElementById('spark-labels');
  if (!svg || !rawTemps.length) return;

  const W = 800, H = 60, pL = 6, pR = 6, pT = 8, pB = 8;
  const min = Math.min(...rawTemps)-1, max = Math.max(...rawTemps)+1;
  const range = max-min||1;
  const n = rawTemps.length;

  const pts = rawTemps.map((t,i)=>({
    x: pL + (i/(n-1))*(W-pL-pR),
    y: H-pB - ((t-min)/range)*(H-pT-pB)
  }));

  const linePath = 'M '+pts.map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ');
  const fillPath = `M ${pts[0].x},${H} L ${pts.map(p=>`${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')} L ${pts[pts.length-1].x},${H} Z`;

  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = `
    <defs>
      <linearGradient id="spFill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="rgba(96,165,250,.3)"/>
        <stop offset="100%" stop-color="rgba(96,165,250,0)"/>
      </linearGradient>
      <linearGradient id="spLine" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#38bdf8"/>
        <stop offset="100%" stop-color="#a78bfa"/>
      </linearGradient>
    </defs>
    <path d="${fillPath}" fill="url(#spFill)"/>
    <path d="${linePath}" fill="none" stroke="url(#spLine)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
    ${pts.filter((_,i)=>i%4===0||i===n-1).map(p=>`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="2.5" fill="rgba(96,165,250,.7)"/>`).join('')}
  `;

  // Labels at 6-hour intervals
  if (labelsEl) {
    labelsEl.innerHTML = '';
    for (let i = 0; i < n; i+=6) {
      const h = (startHr+i)%24;
      const lbl = h===0?'12AM':h<12?h+'AM':h===12?'12PM':(h-12)+'PM';
      const sp = document.createElement('span');
      sp.textContent = lbl;
      labelsEl.appendChild(sp);
    }
    // Add one empty span to push last label right
    const sp = document.createElement('span');
    sp.textContent = '';
    labelsEl.appendChild(sp);
  }
}

// ── 7-DAY ──
function renderWeekly(daily) {
  const list = document.getElementById('weekly-rows');
  list.innerHTML = '';
  const maxT = Math.max(...daily.temperature_2m_max);
  const minT = Math.min(...daily.temperature_2m_min);
  const r = maxT-minT||1;

  for (let i=0; i<7; i++) {
    const d   = new Date(daily.time[i]);
    const lbl = i===0?'Today':DAYS_S[d.getDay()];
    const hi  = cvt(daily.temperature_2m_max[i]);
    const lo  = cvt(daily.temperature_2m_min[i]);
    const pop = daily.precipitation_probability_max[i]??0;
    const bw  = ((daily.temperature_2m_max[i]-minT)/r*100).toFixed(1);
    const row = document.createElement('div');
    row.className = 'wrow'+(i===0?' today':'');
    row.innerHTML=`
      <div class="wd${i===0?' t':''}">${lbl}</div>
      <div class="wi">${W_ICON[daily.weather_code[i]]??'🌡️'}</div>
      <div class="wdesc">${W_DESC[daily.weather_code[i]]??''}</div>
      <div class="wbar"><div class="wbar-fill" style="width:${bw}%"></div></div>
      <div class="wtemps"><span class="wlo">${lo}°</span><span class="who">${hi}°</span></div>
      <div class="wpop">${pop>0?'💧'+pop+'%':''}</div>
    `;
    list.appendChild(row);
  }
}

// ── WIND ──
function renderWind(c) {
  const spd  = Math.round(c.wind_speed_10m);
  const gust = Math.round(c.wind_gusts_10m ?? spd);
  const deg  = Math.round(c.wind_direction_10m);
  const [bft, cat] = beaufort(spd);

  setText('w-spd', spd+'');
  setText('w-dir', degToCompass(deg));
  setText('wd-deg', deg+'°');
  setText('wd-gust', gust+' km/h');
  setText('wd-bft', bft+' Bft');
  setText('wd-cat', cat);

  const ng = document.getElementById('wind-needle-g');
  if (ng) ng.setAttribute('transform', `rotate(${deg},80,80)`);
}

// ── SUN ──
function renderSun(riseStr, setStr, tz) {
  const rise = new Date(riseStr);
  const set  = new Date(setStr);
  const now  = new Date();
  const total = set-rise;
  const elapsed = Math.max(0, Math.min(now-rise, total));
  const prog = elapsed/total; // 0–1

  setText('sunrise',    fmtTime(rise, tz));
  setText('sunset',     fmtTime(set, tz));
  const noon = new Date((rise.getTime()+set.getTime())/2);
  setText('solar-noon', fmtTime(noon, tz));

  const dh = Math.floor(total/3600000);
  const dm = Math.floor((total%3600000)/60000);
  setText('daylight', `${dh}h ${dm}m`);

  const gam = new Date(rise.getTime()+60*60000);
  const gpm = new Date(set.getTime()-60*60000);
  const dusk= new Date(set.getTime()+30*60000);
  setText('gold-am', fmtTime(gam, tz));
  setText('gold-pm', fmtTime(gpm, tz));
  setText('civil-dusk', fmtTime(dusk, tz));

  const isDay = now>=rise && now<=set;
  const tag = document.getElementById('sun-tag');
  if (tag) { tag.textContent = isDay?'DAY':'NIGHT'; tag.style.color = isDay?'var(--amber)':'var(--muted)'; }

  // SVG arc: path from (28,138) to (312,138), r=142 → arc length ≈ 445
  const arcEl = document.getElementById('sun-prog');
  const ball  = document.getElementById('sun-ball');
  const glow  = document.getElementById('sun-glow');
  const p     = Math.max(0, Math.min(prog, 1));

  if (arcEl) arcEl.style.strokeDashoffset = 445 - 445*p;

  // Sun ball: arc center x=170, y=138, r=142
  const angle = Math.PI - p*Math.PI; // π→0 as progress 0→1
  const bx = 170 + 142*Math.cos(angle);
  const by = 138 - 142*Math.sin(angle);
  if (ball) { ball.setAttribute('cx', bx.toFixed(2)); ball.setAttribute('cy', by.toFixed(2)); ball.style.opacity = isDay?'1':'0.3'; }
  if (glow) { glow.setAttribute('cx', bx.toFixed(2)); glow.setAttribute('cy', by.toFixed(2)); glow.style.opacity = isDay?'1':'0'; }
}

// ── ATMOSPHERE ──
function renderAtmo(c) {
  const uv   = Math.round(c.uv_index??0);
  const pres = Math.round(c.surface_pressure??1013);
  const vis  = (c.visibility??10000)/1000;
  const hum  = c.relative_humidity_2m;

  // UV
  setText('uv-val', uv+'');
  const uvPct = Math.min(uv/11, 1);
  const thumb = document.getElementById('uv-thumb');
  if (thumb) thumb.style.left = `calc(${(uvPct*100).toFixed(1)}% - 6px)`;
  const uvCats = ['Low 0-2','Moderate 3-5','High 6-7','Very High 8-10','Extreme 11+'];
  const uvIdx = uv<=2?0:uv<=5?1:uv<=7?2:uv<=10?3:4;
  setText('uv-label', uvCats[uvIdx]);
  const uvHints = ['Safe for most people — minimal precaution needed.',
    'Apply SPF 30+ if outdoors for 30+ min.',
    'Reduce time in sun 10AM–4PM. SPF 50+ required.',
    'Take extra precautions. Unprotected skin can burn quickly.',
    'Avoid sun exposure. SPF 50+ and full coverage essential.'];
  setText('uv-hint', uvHints[uvIdx]);

  // Pressure
  setText('pres-val', pres+'');
  const presArc = document.getElementById('pres-arc');
  if (presArc) {
    const pp = Math.max(0, Math.min((pres-940)/120, 1));
    presArc.style.strokeDashoffset = 164 - 164*pp;
  }
  const pStatus = pres<990?'Very Low':pres<1005?'Low':pres<1015?'Normal':pres<1025?'High':'Very High';
  setText('pres-label', pres+' hPa · '+pStatus);
  const pHints = {
    'Very Low':'Strong storm systems possible.',
    'Low':'Cloudy/rainy conditions likely.',
    'Normal':'Typical atmospheric conditions.',
    'High':'Generally clear, stable weather.',
    'Very High':'Excellent visibility, stable air.'
  };
  setText('pres-hint', pHints[pStatus]);

  // Visibility
  setText('vis-val', vis.toFixed(1)+' km');
  const vg = document.getElementById('vis-grid');
  if (vg) {
    vg.innerHTML = '';
    const N = 20;
    const filled = Math.round(Math.min(vis/16,1)*N);
    for (let i=0;i<N;i++) {
      const d = document.createElement('div');
      d.className = 'vdot';
      if (i<filled) {
        const hue = 120+i*4;
        d.style.background = `hsl(${hue},75%,55%)`;
        d.style.boxShadow = `0 0 3px hsl(${hue},75%,55%)`;
      } else {
        d.style.background = 'rgba(255,255,255,.06)';
      }
      vg.appendChild(d);
    }
  }
  const vStatus = vis>=10?'Excellent':vis>=5?'Good':vis>=2?'Moderate':vis>=0.5?'Poor':'Very Poor';
  setText('vis-label', vStatus+' · '+vis.toFixed(1)+' km range');
  const vHints = {
    'Excellent':'Clear sight-lines in all directions.',
    'Good':'Normal outdoor visibility conditions.',
    'Moderate':'Some haze or light fog present.',
    'Poor':'Mist, fog or smoke affecting visibility.',
    'Very Poor':'Dense fog — hazardous driving conditions.'
  };
  setText('vis-hint', vHints[vStatus]);

  // Humidity
  setText('hum-val', hum+'%');
  const hr = document.getElementById('hum-ring');
  if (hr) hr.style.strokeDashoffset = 219.9 - 219.9*(hum/100);
  const ht = document.getElementById('hum-txt');
  if (ht) ht.textContent = hum+'%';
  const hStatus = hum<30?'Very Dry':hum<40?'Dry':hum<60?'Comfortable':hum<75?'Humid':hum<85?'Very Humid':'Oppressive';
  setText('hum-label', hStatus);
  const dewC = Math.round(dewPt(c.temperature_2m, hum));
  setText('hum-hint', `Dew point ${cvt(dewPt(c.temperature_2m, hum))}${uSuffix()} · ${hum<40?'Low humidity — stay hydrated.':hum<60?'Ideal comfort range.':hum<75?'Somewhat muggy outdoors.':'Consider dehumidifier indoors.'}`);
}

// ── PRECIPITATION ──
function renderPrecip(daily) {
  const barsRow = document.getElementById('precip-bars-row');
  const xRow    = document.getElementById('precip-x-row');
  if (!barsRow || !xRow) return;

  barsRow.innerHTML = '';
  xRow.innerHTML = '';

  const MAX_H = 90; // px max bar height

  for (let i=0; i<7; i++) {
    const d   = new Date(daily.time[i]);
    const lbl = i===0?'Now':DAYS_S[d.getDay()];
    const pop = daily.precipitation_probability_max[i]??0;
    const barH = (pop/100)*MAX_H; // proportional px height

    // Bar column
    const col = document.createElement('div');
    col.className = 'pcol';

    const pct = document.createElement('div');
    pct.className = 'pcol-pct';
    pct.textContent = pop+'%';

    const barWrap = document.createElement('div');
    barWrap.className = 'pcol-bar-wrap';
    barWrap.title = `${lbl}: ${pop}% chance of rain`;

    const bar = document.createElement('div');
    bar.className = 'pcol-bar';
    bar.style.height = '0px'; // start at 0 for animation
    bar.dataset.target = barH+'px';

    barWrap.appendChild(bar);
    col.appendChild(pct);
    col.appendChild(barWrap);
    barsRow.appendChild(col);

    // X label
    const xl = document.createElement('span');
    xl.textContent = lbl;
    xRow.appendChild(xl);
  }

  // Animate bars after paint
  requestAnimationFrame(()=>{
    setTimeout(()=>{
      document.querySelectorAll('.pcol-bar').forEach(b=>{
        b.style.height = b.dataset.target;
      });
    }, 120);
  });
}

// ── AQI ──
function renderAQI(vis_m) {
  const {aqi,cat,col,desc,advice,pm25,pm10,oz} = estimateAQI(vis_m);
  setText('aqi-num', aqi+'');
  setText('aqi-status', cat);
  setText('aqi-desc', desc);
  setText('aqi-advice', advice);
  setText('pm25', pm25+' µg');
  setText('pm10', pm10+' µg');
  setText('ozone', oz+' ppb');

  const ring = document.getElementById('aqi-ring');
  if (ring) {
    ring.style.stroke = col;
    ring.style.strokeDashoffset = 289 - 289*Math.min(aqi/300,1);
  }
  const numEl = document.getElementById('aqi-num');
  const statusEl = document.getElementById('aqi-status');
  if (numEl) numEl.style.color = col;
  if (statusEl) statusEl.style.color = col;
}

// ── Search ──
document.getElementById('city-btn').addEventListener('click', doSearch);
document.getElementById('city-input').addEventListener('keydown', e => { if(e.key==='Enter') doSearch(); });

async function doSearch() {
  const q = document.getElementById('city-input').value.trim();
  if (!q) return;
  showLoader(true);
  try {
    const loc = await geocode(q);
    appState = { ...loc };
    rawData = await fetchWeather(loc.lat, loc.lon);
    renderAll(rawData);
    document.getElementById('city-input').value = '';
  } catch(e) {
    // Brief error flash on search
    const input = document.getElementById('city-input');
    input.style.borderColor = 'var(--red)';
    input.placeholder = 'City not found — try again';
    setTimeout(()=>{ input.style.borderColor=''; input.placeholder='Search location…'; }, 2500);
  } finally {
    showLoader(false);
  }
}

// ── Loader ──
function showLoader(show) {
  document.getElementById('loader')?.classList.toggle('gone', !show);
}

// ── Stagger tile animations ──
document.querySelectorAll('.tile').forEach((t,i) => {
  t.style.animationDelay = `${i*0.055}s`;
});

// ── INIT ──
(async()=>{
  try {
    rawData = await fetchWeather(appState.lat, appState.lon);
    renderAll(rawData);
  } catch(e) {
    console.error('Failed to load weather', e);
    document.getElementById('h-cond').textContent = 'Failed to load. Check connection.';
  } finally {
    showLoader(false);
  }
})();