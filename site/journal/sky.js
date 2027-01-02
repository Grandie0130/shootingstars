// Tonight's sky, computed in the browser with astronomy-engine. No API, no key.
(function () {
  const T = (zh, en, ja, ko) => ({ zh, en, ja, ko });
  const PLANETS = {
    Mercury: T('水星', 'Mercury', '水星', '수성'), Venus: T('金星', 'Venus', '金星', '금성'), Mars: T('火星', 'Mars', '火星', '화성'),
    Jupiter: T('木星', 'Jupiter', '木星', '목성'), Saturn: T('土星', 'Saturn', '土星', '토성'),
  };
  const GLYPH = { Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃', Saturn: '♄', Moon: '☽' };
  const DIRS = {
    zh: ['北', '東北', '東', '東南', '南', '西南', '西', '西北'], en: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
    ja: ['北', '北東', '東', '南東', '南', '南西', '西', '北西'], ko: ['북', '북동', '동', '남동', '남', '남서', '서', '북서'],
  };
  const PHASES = [
    T('新月', 'New moon', '新月', '삭'), T('眉月', 'Waxing crescent', '三日月', '초승달'), T('上弦月', 'First quarter', '上弦の月', '상현달'), T('盈凸月', 'Waxing gibbous', '十三夜月', '차오르는 달'),
    T('滿月', 'Full moon', '満月', '보름달'), T('虧凸月', 'Waning gibbous', '寝待月', '기우는 달'), T('下弦月', 'Last quarter', '下弦の月', '하현달'), T('殘月', 'Waning crescent', '有明月', '그믐달'),
  ];
  const SHOWERS = [
    [1, 3, 110, T('象限儀座流星雨', 'Quadrantids', 'しぶんぎ座流星群', '사분의자리 유성우')],
    [4, 22, 18, T('天琴座流星雨', 'Lyrids', 'こと座流星群', '거문고자리 유성우')],
    [5, 6, 50, T('寶瓶座η流星雨', 'Eta Aquariids', 'みずがめ座η流星群', '물병자리 에타 유성우')],
    [7, 30, 25, T('寶瓶座δ南流星雨', 'Southern Delta Aquariids', 'みずがめ座δ南流星群', '남쪽 물병자리 델타 유성우')],
    [8, 12, 100, T('英仙座流星雨', 'Perseids', 'ペルセウス座流星群', '페르세우스자리 유성우')],
    [10, 8, 10, T('天龍座流星雨', 'Draconids', 'りゅう座流星群', '용자리 유성우')],
    [10, 21, 20, T('獵戶座流星雨', 'Orionids', 'オリオン座流星群', '오리온자리 유성우')],
    [11, 17, 15, T('獅子座流星雨', 'Leonids', 'しし座流星群', '사자자리 유성우')],
    [12, 14, 150, T('雙子座流星雨', 'Geminids', 'ふたご座流星群', '쌍둥이자리 유성우')],
    [12, 22, 10, T('小熊座流星雨', 'Ursids', 'こぐま座流星群', '작은곰자리 유성우')],
  ];
  // Bright stars, J2000: name, RA (h), Dec (deg), magnitude
  const STARS = [
    ['Sirius', 6.752, -16.716, -1.46], ['Canopus', 6.399, -52.696, -0.74], ['Arcturus', 14.261, 19.182, -0.05], ['Vega', 18.616, 38.784, 0.03],
    ['Capella', 5.278, 45.998, 0.08], ['Rigel', 5.242, -8.202, 0.13], ['Procyon', 7.655, 5.225, 0.34], ['Betelgeuse', 5.919, 7.407, 0.5],
    ['Achernar', 1.629, -57.237, 0.46], ['Altair', 19.846, 8.868, 0.77], ['Aldebaran', 4.599, 16.509, 0.85], ['Antares', 16.490, -26.432, 1.0],
    ['Spica', 13.420, -11.161, 0.97], ['Pollux', 7.755, 28.026, 1.14], ['Fomalhaut', 22.961, -29.622, 1.16], ['Deneb', 20.690, 45.280, 1.25],
    ['Regulus', 10.140, 11.967, 1.35], ['Castor', 7.577, 31.888, 1.58], ['Bellatrix', 5.419, 6.350, 1.64], ['Alnilam', 5.604, -1.202, 1.69],
    ['Alnitak', 5.679, -1.943, 1.74], ['Mintaka', 5.533, -0.299, 2.23], ['Saiph', 5.796, -9.670, 2.09], ['Polaris', 2.530, 89.264, 1.98],
    ['Alcyone', 3.791, 24.105, 2.87], ['Dubhe', 11.062, 61.751, 1.79], ['Alkaid', 13.792, 49.313, 1.86], ['Mizar', 13.399, 54.925, 2.23],
    ['Alioth', 12.900, 55.960, 1.77], ['Megrez', 12.257, 57.033, 3.3], ['Phecda', 11.897, 53.695, 2.41], ['Merak', 11.031, 56.382, 2.37],
  ];
  const LINES = [['Betelgeuse', 'Bellatrix'], ['Bellatrix', 'Mintaka'], ['Mintaka', 'Alnilam'], ['Alnilam', 'Alnitak'], ['Alnitak', 'Betelgeuse'], ['Alnitak', 'Saiph'], ['Mintaka', 'Rigel'],
    ['Dubhe', 'Merak'], ['Merak', 'Phecda'], ['Phecda', 'Megrez'], ['Megrez', 'Dubhe'], ['Megrez', 'Alioth'], ['Alioth', 'Mizar'], ['Mizar', 'Alkaid'],
    ['Castor', 'Pollux'], ['Procyon', 'Sirius'], ['Sirius', 'Betelgeuse'], ['Betelgeuse', 'Procyon']];

  const fmt = (d) => (d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false }) : '—');
  const dir = (az, lang) => DIRS[lang][Math.round(((az % 360) + 360) % 360 / 45) % 8];

  function compute(lat, lon, now = new Date()) {
    const A = window.Astronomy;
    const obs = new A.Observer(lat, lon, 0);
    // Chart time: now if it is already evening/night, otherwise 21:00 today.
    const h = now.getHours();
    const at = h >= 18 || h < 4 ? new Date(now) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 21, 0, 0);
    const noon = new Date(at.getFullYear(), at.getMonth(), at.getDate() - (at.getHours() < 4 ? 1 : 0), 12, 0, 0);
    const horiz = (body) => { const eq = A.Equator(body, at, obs, true, true); return A.Horizon(at, obs, eq.ra, eq.dec, 'normal'); };
    const rs = (body, d) => { const r = A.SearchRiseSet(body, obs, d, noon, 1.2); return r ? r.date : null; };

    const sunset = rs('Sun', -1);
    const sunrise = rs('Sun', +1);
    const dark = A.SearchAltitude('Sun', obs, -1, noon, 1.2, -18);
    const phaseAngle = A.MoonPhase(at);
    const illum = A.Illumination('Moon', at).phase_fraction;
    const moonH = horiz('Moon');
    const moon = { angle: phaseAngle, phase: Math.round(phaseAngle / 45) % 8, lit: Math.round(illum * 100), alt: moonH.altitude, az: moonH.azimuth, rise: rs('Moon', +1), set: rs('Moon', -1) };

    const planets = Object.keys(PLANETS).map((name) => {
      const hz = horiz(name);
      const rise = rs(name, +1), set = rs(name, -1);
      const mag = A.Illumination(name, at).mag;
      // Visible tonight if up at chart time, or rising between sunset and sunrise high enough to see.
      const upNow = hz.altitude > 5;
      const risesInNight = rise && sunset && sunrise && rise > sunset && rise < sunrise;
      return { name, alt: hz.altitude, az: hz.azimuth, rise, set, mag, visible: upNow || (risesInNight && rise < new Date(sunrise.getTime() - 3600e3)), upNow };
    });

    const stars = STARS.map(([name, ra, dec, mag]) => { const hz = A.Horizon(at, obs, ra, dec, 'normal'); return { name, alt: hz.altitude, az: hz.azimuth, mag }; });

    // Meteor showers: the one at peak (±2 days) or the next one.
    const y = at.getFullYear();
    const cands = [];
    for (const yy of [y, y + 1]) for (const [m, d, zhr, nm] of SHOWERS) cands.push({ date: new Date(yy, m - 1, d), zhr, name: nm });
    const day0 = new Date(at.getFullYear(), at.getMonth(), at.getDate());
    const shower = cands.map((s) => ({ ...s, days: Math.round((s.date - day0) / 864e5) })).filter((s) => s.days >= -2).sort((a, b) => a.days - b.days)[0];

    return { at, sunset, sunrise, dark: dark ? dark.date : null, moon, planets, stars, shower };
  }

  function chartSvg(s) {
    const R = 186, C = 200;
    const pos = (alt, az) => { const r = R * (90 - alt) / 90; const a = az * Math.PI / 180; return [C - r * Math.sin(a), C - r * Math.cos(a)]; };
    const starMap = Object.fromEntries(s.stars.map((st) => [st.name, st]));
    let out = `<svg viewBox="0 0 400 400" role="img" aria-label="Sky chart"><g fill="none" stroke="currentColor">
      <circle cx="200" cy="200" r="196" stroke-width="1.2" stroke-dasharray="1 5"/><circle cx="200" cy="200" r="${R}" stroke-width=".8"/>
      <circle cx="200" cy="200" r="${R * 2 / 3}" stroke-width=".4" stroke-dasharray="2 4"/><circle cx="200" cy="200" r="${R / 3}" stroke-width=".4" stroke-dasharray="2 4"/>
      <path d="M200 14V386M14 200H386" stroke-width=".3"/></g>
      <g font-family="Bodoni Moda, serif" font-size="18" fill="currentColor" text-anchor="middle"><text x="200" y="16">N</text><text x="10" y="206">E</text><text x="200" y="400">S</text><text x="390" y="206">W</text></g>`;
    out += '<g stroke="currentColor" stroke-width=".6" opacity=".7">';
    for (const [a, b] of LINES) {
      const p = starMap[a], q = starMap[b];
      if (p && q && p.alt > 0 && q.alt > 0) { const [x1, y1] = pos(p.alt, p.az), [x2, y2] = pos(q.alt, q.az); out += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`; }
    }
    out += '</g><g fill="currentColor">';
    for (const st of s.stars) if (st.alt > 0) { const [x, y] = pos(st.alt, st.az); out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${Math.max(0.8, 3.2 - st.mag * 0.8).toFixed(1)}"/>`; }
    out += '</g>';
    const boxes = [];   // labels already placed, so names never sit on top of each other
    const place = (x, y, w, tries) => { for (const ty of tries) { const b = [x - w / 2, ty - 15, x + w / 2, ty + 3]; if (!boxes.some(o => b[0] < o[2] && o[0] < b[2] && b[1] < o[3] && o[1] < b[3])) { boxes.push(b); return ty; } } const ty = tries[0] + 20 * boxes.length; boxes.push([x - w / 2, ty - 15, x + w / 2, ty + 3]); return ty; };
    for (const p of s.planets) if (p.alt > 0) {
      const [x, y] = pos(p.alt, p.az);
      const ly = place(x, y, p.name.length * 13, [y - 10, y + 24, y - 30, y + 44]);
      out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5" fill="var(--accent)"/><text x="${x.toFixed(1)}" y="${ly.toFixed(1)}" font-size="18" fill="currentColor" text-anchor="${x < 70 ? 'start' : x > 330 ? 'end' : 'middle'}" font-family="Bodoni Moda, serif" letter-spacing="1">${p.name.toUpperCase()}</text>`;
    }
    if (s.moon.alt > 0) { const [x, y] = pos(s.moon.alt, s.moon.az); const ly = place(x, y, 56, [y + 24, y - 16, y + 44, y - 36]); out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="9" fill="currentColor" opacity=".9"/><text x="${x.toFixed(1)}" y="${ly.toFixed(1)}" font-size="18" fill="currentColor" text-anchor="${x < 40 ? 'start' : x > 360 ? 'end' : 'middle'}" font-family="Bodoni Moda, serif" letter-spacing="1">MOON</text>`; }
    return out + '</svg>';
  }

  function rows(s, lang, ui) {
    const list = [];
    const m = s.moon;
    const moonWhen = m.alt > 0 ? ui('up', lang) + ' · ' + dir(m.az, lang) : `${ui('rises', lang)} ${fmt(m.rise)} · ${ui('sets', lang)} ${fmt(m.set)}`;
    list.push({ g: '☽', t: `${PHASES[m.phase][lang]} · ${ui('lit', lang)} ${m.lit}%`, d: moonWhen });
    for (const p of s.planets.filter((p) => p.visible).sort((a, b) => a.mag - b.mag)) {
      const d = p.upNow ? `${dir(p.az, lang)} · ${Math.round(p.alt)}°` : `${ui('rises', lang)} ${fmt(p.rise)} · ${dir(90, lang)}`;
      list.push({ g: GLYPH[p.name], t: `${PLANETS[p.name][lang]} · ${p.mag.toFixed(1)} mag`, d, hi: p.mag < -1 });
    }
    if (s.shower) {
      const sh = s.shower;
      const when = Math.abs(sh.days) <= 2 ? ui('peakNow', lang) : ui('daysTo', lang, { n: sh.days });
      list.push({ g: '✦', t: `${sh.name[lang]} · ${when}`, d: ui('perHour', lang, { n: sh.zhr }), hi: Math.abs(sh.days) <= 2 });
    }
    list.push({ g: '◐', t: `${ui('sunset', lang)} ${fmt(s.sunset)} · ${ui('darkFrom', lang)} ${fmt(s.dark)}`, d: `${ui('sunrise', lang)} ${fmt(s.sunrise)}` });
    return list;
  }

  window.Sky = { compute, chartSvg, rows, fmt, PHASES };
})();
