// The bakery's website, drawn from the lines that its description has so far.
// What the lines say comes out as they say. All else is a guess, picked from the lists in GUESSES.
(function () {
  'use strict'

  // The bakery, word for word as in canon/examples/bakery.md. `under` is the line that a line belongs to.
  const LINES = [
    { id: 'first', under: null, text: 'A website for a bakery that only opens when it rains.' },
    { id: 'open', under: 'first', text: 'It says whether the bakery is open.' },
    { id: 'sign', under: 'open', text: 'In the rain, the sign says exactly OPEN. Firm.' },
    { id: 'dog', under: 'sign', text: "The baker's dog reads the sign. It is the only word he knows." },
    { id: 'good', under: 'open', text: 'It treats the rain as good news.' },
    { id: 'oven', under: 'first', text: 'It shows what is in the oven.' },
    { id: 'buns', under: 'oven', text: 'Puddle buns.' },
    { id: 'dip', under: 'buns', text: 'Round, with a dip in the middle for the jam.' },
    { id: 'loaf', under: 'oven', text: 'Thunder loaf.' },
    { id: 'crust', under: 'loaf', text: 'You can hear the crust from the street.' },
    { id: 'cake', under: 'oven', text: 'Drizzle cake, obviously.' },
    { id: 'way', under: 'first', text: 'It tells you how to get there.' },
    { id: 'puddles', under: 'way', text: 'By puddle, never by map.' },
    { id: 'duck', under: 'puddles', text: 'The last puddle is shaped like a duck.' }
  ]

  const GUESSES = {
    name: ['The Wet Loaf', 'Cloud & Crumb', 'Rainy Day Bakery', 'Umbrella Bread', 'The Damp Baker', 'Grey Sky Bakery'],
    street: ['4 Mill Lane', '17 Harbour Street', '2 Church Hill', '31 Station Road', '9 Market Square'],
    tag: ['We only open when it rains.', 'No rain, no bread.', 'Closed whenever the sun is out.', 'Rain falls, and we unlock the door.'],
    state: ['We are open. It is raining.', 'Open now, because it is raining.', 'Yes, the bakery is open today.', 'It is raining, so the door is unlocked.'],
    good: ["Good news: it's raining!", 'Hooray, here comes the rain!', 'Lovely weather today: rain!', 'Wonderful! Rain all day!'],
    reads: ['The baker’s dog is reading the sign. It is the only word he knows.', 'That is the baker’s dog. He knows one word, and it is on the sign.', 'The baker’s dog can read one word. He is reading it now.'],
    ovenTitle: ['In the oven', 'Baking now', 'In the oven today', 'Out of the oven soon'],
    any: [['Rye bread', 'Cheese scones'], ['Cinnamon rolls', 'Seeded bread'], ['Apple turnovers', 'White bread'], ['Oat biscuits', 'Milk bread']],
    prices: [['£1.80', '£4.20', '£3.10'], ['£2.20', '£3.90', '£2.80'], ['£1.50', '£5.00', '£3.60'], ['£2.00', '£4.60', '£2.50']],
    jam: ['raspberry', 'plum', 'blackcurrant', 'apricot'],
    dip: ['Round, with a dip in the middle for the %s jam.', 'Round. The dip in the middle holds %s jam.', 'A round bun, and in its dip is %s jam.'],
    hear: ['You can hear the crust from the street.', 'Listen: that crust can be heard from the street.', 'The crust is so loud that the street can hear it.'],
    cake: ['Obviously.', 'Of course there is drizzle cake.', 'It is raining. What else?'],
    wayTitle: ['How to get here', 'Finding us', 'The way here'],
    way: [
      { art: 'map', text: 'We are in the middle of the map.' },
      { art: 'post', text: 'Ten minutes on foot from the station.' },
      { art: 'bus', text: 'Bus 14 stops outside the door.' }],
    hop: ['Left at the small puddle, across the long one, and stop at the last.', 'Start at the first puddle and follow them until they end.', 'From puddle to puddle. The last one is at our door.'],
    duck: ['The last puddle is shaped like a duck.', 'Look for the puddle shaped like a duck. It is the last one.', 'At the duck-shaped puddle you are there. It is the last.'],
    roof: [0, 1, 2], awning: [0, 1, 2], pane: [0, 1, 2], extra: [0, 1, 2], clouds: [0, 1, 2], coat: [0, 1, 2], bun: [0, 1, 2], loaf: [0, 1, 2], slice: [0, 1, 2], steps: [0, 1, 2], colours: [0, 1, 2, 3], order: [0, 1]
  }

  // Everything that is a guess changes with every new build, so that nobody presses in vain.
  function guess(before) {
    const g = {}
    for (const k in GUESSES) {
      const n = GUESSES[k].length
      const was = before && Number.isInteger(before[k]) ? before[k] : null
      g[k] = was === null ? Math.floor(Math.random() * n) : (was + 1 + Math.floor(Math.random() * (n - 1))) % n
    }
    return g
  }
  const FIRST = Object.fromEntries(Object.keys(GUESSES).map(k => [k, 0]))

  // ---- Drawings. Colours come from the style, as --ink, --paper and so on.
  const svg = (w, h, inner, what) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${what}">${inner}</svg>`
  const drops = (() => { // the same shower for everybody, with a place for each drop
    let s = ''
    for (let i = 0; i < 46; i++) { const x = (i * 83 + 17) % 400, y = 42 + (i * 47) % 122; s += `M${x} ${y}l-4 12` }
    return `<path class="rain" d="${s}"/>`
  })()
  const cloud = (x, y, s) => `<path class="cloud" transform="translate(${x} ${y}) scale(${s})" d="M12 34a12 12 0 0 1 2-24 18 18 0 0 1 34-4 15 15 0 0 1 22 12 9 9 0 0 1-2 16z"/>`
  const CLOUDS = [cloud(20, 4, 1) + cloud(150, 0, .8) + cloud(290, 6, 1.1), cloud(70, 2, 1.2) + cloud(250, 4, .9), cloud(4, 8, .8) + cloud(110, 2, 1) + cloud(220, 8, .7) + cloud(320, 2, 1)]

  function shop(g, lit) {
    const roof = ['<path class="roof" d="M22 74h176l-10-20H32z"/>', '<path class="roof" d="M18 74h184L110 36z"/>', '<path class="roof" d="M24 74h172V62h-46a40 26 0 0 0-80 0H24z"/>'][g.roof]
    let stripes = ''
    for (let i = 0; i < 8; i++) {
      const x = 26 + i * 21, c = i % 2 ? 'aw2' : 'aw1'
      stripes += [`<path class="${c}" d="M${x} 82h21v22h-21z"/>`, `<path class="${c}" d="M${x} 82h21v18a10.5 9 0 0 1-21 0z"/>`, `<path class="${c}" d="M${x} 82h21v14l-10.5 14-10.5-14z"/>`][g.awning]
    }
    const pane = ['<path class="glass" d="M44 120h82v40H44z"/><path class="thin" d="M85 120v40M44 140h82"/>', '<path class="glass" d="M44 160v-24a41 20 0 0 1 82 0v24z"/><path class="thin" d="M85 116v44"/>', '<circle class="glass" cx="62" cy="140" r="19"/><circle class="glass" cx="108" cy="140" r="19"/><path class="thin" d="M62 121v38M108 121v38"/>'][g.pane]
    return `<g class="shop${lit ? ' lit' : ''}">${roof}<path class="wall" d="M30 74h160v108H30z"/>${pane}<path class="door" d="M142 118h34v64h-34z"/><circle class="dot" cx="169" cy="152" r="2.5"/>${stripes}</g>`
  }
  const EXTRAS = [ // what stands in the street until the description puts something there
    '<g class="extra"><path class="line" d="M340 182v-60"/><circle class="leaf" cx="340" cy="100" r="30"/><circle class="leaf" cx="320" cy="116" r="17"/><circle class="leaf" cx="360" cy="116" r="17"/></g>',
    '<g class="extra"><path class="line" d="M345 182V84q0-14-20-14M333 182h24"/><path class="lamp" d="M314 70h22l5 16h-32z"/></g>',
    '<g class="extra"><circle class="line" cx="316" cy="164" r="17"/><circle class="line" cx="364" cy="164" r="17"/><path class="line" d="M316 164l14-28h24l10 28M330 136l12 28 12-28M326 130h10M352 130l10-4M342 164h-26"/></g>']
  const EXTRA2 = '<g class="extra"><path class="line" d="M232 182v-24M286 182v-24M224 158h70M224 146h70M232 158v-22M286 158v-22"/></g>'
  // Firm: the sign is the same in every build.
  const SIGN = '<g data-k="sign"><path class="line" d="M216 182V62h84M232 62v12M288 62v12"/><rect class="board" x="222" y="74" width="80" height="38" rx="3"/><text class="open" x="262" y="102" text-anchor="middle" textLength="64" lengthAdjust="spacingAndGlyphs">OPEN</text></g>'
  const dog = g => `<g data-k="dog" transform="translate(300 104) scale(1.25)" class="dog">
    <path class="tail" d="M52 56q16 2 14-18"/>
    <path class="coat" d="M20 26Q14 44 18 62H54Q62 42 40 28z"/>
    ${['', '<ellipse class="spot" cx="44" cy="46" rx="7" ry="8"/><circle class="spot" cx="30" cy="54" r="4"/>', '<path class="spot" d="M19 40Q30 46 27 62H18Q15 50 19 40z"/>'][g.coat]}
    <path class="thin" d="M28 62V48M40 62q-4-12 6-16"/>
    <g transform="rotate(14 24 18)"><ellipse class="coat" cx="8" cy="19" rx="10" ry="6"/><ellipse class="coat" cx="23" cy="16" rx="13" ry="12"/>
    <circle class="dot" cx="0" cy="16" r="3"/><circle class="dot" cx="18" cy="12" r="2"/>
    ${['<path class="spot" d="M27 6q14 2 10 22-10 2-11-8z"/>', '<path class="spot" d="M22 6l6-14 8 18z"/>', '<path class="spot" d="M24 5q6-12 12-4 6 8-2 14z"/>'][g.coat]}</g>
    <path class="collar" d="M19 31q10 6 22-1"/></g>`

  const BUNS = [ // before anybody said what they look like
    '<rect class="dough" x="14" y="30" width="40" height="34" rx="7"/><rect class="dough" x="64" y="30" width="40" height="34" rx="7"/><path class="thin" d="M24 47h20M74 47h20"/>',
    '<path class="dough" d="M10 62q4-34 26-34t22 34zM62 62q4-34 26-34t22 34z"/><path class="thin" d="M28 40l14 12M80 40l14 12"/>',
    '<rect class="dough" x="8" y="26" width="102" height="16" rx="8"/><rect class="dough" x="8" y="48" width="102" height="16" rx="8"/><path class="thin" d="M28 30l6 8M52 30l6 8M76 30l6 8M28 52l6 8M52 52l6 8M76 52l6 8"/>']
  const round = (x, y) => `<ellipse class="dough" cx="${x}" cy="${y}" rx="26" ry="19"/><ellipse class="dip" cx="${x}" cy="${y - 2}" rx="13" ry="8"/><path class="shine" d="M${x - 7} ${y - 4}q4-4 9-3"/>`
  const LOAVES = ['<path class="dough" d="M12 66q-6-40 26-40h44q32 0 26 40z"/><path class="thin" d="M36 32l8 18M56 30l8 18M76 32l8 18"/>', '<ellipse class="dough" cx="60" cy="48" rx="50" ry="21"/><path class="thin" d="M32 40l10 14M52 36l10 18M72 36l10 16"/>', '<path class="dough" d="M16 66V44a14 14 0 0 1 22-16 20 20 0 0 1 44 0 14 14 0 0 1 22 16v22z"/><path class="thin" d="M38 28v16M82 28v16"/>']
  const CRACK = '<path class="bolt" d="M58 22l-8 18h10l-6 22 20-28H62l8-12z"/><path class="line" d="M6 34q-6 12 0 24M114 34q6 12 0 24M18 18l-6-8M102 18l6-8M60 14V4"/>'
  const CAKES = ['<path class="crumb" d="M14 36h92v32H14z"/><path class="icing" d="M10 26h100v12q-4 14-9 0-6 0-8 0-4 22-10 0h-10q-4 12-9 0h-12q-4 20-10 0h-10q-4 12-9 0h-5q-4 16-8 0z"/>', '<path class="crumb" d="M18 38h84l-6 30H24z"/><path class="icing" d="M12 38q6-18 48-18t48 18q-4 14-9 0H84q-4 20-9 0H58q-5 12-9 0H36q-4 20-9 0z"/>', '<path class="crumb" d="M12 60l84-24v14L12 72z"/><path class="icing" d="M12 60q30-34 84-24z"/><path class="icing" d="M30 54v10q3 6 6 0V52M58 46v12q3 6 6 0V45z"/>']
  const PLAIN = ['<path class="dough" d="M14 64q0-34 46-34t46 34z"/>', '<ellipse class="dough" cx="36" cy="48" rx="24" ry="17"/><ellipse class="dough" cx="86" cy="48" rx="24" ry="17"/>']

  const WAYS = {
    map: '<path class="road" d="M0 30h320M0 72h320M60 0v100M150 0v100M250 0v100M150 72l100-42"/><path class="pin" d="M200 66q-14-18-14-28a14 14 0 0 1 28 0q0 10-14 28z"/><circle class="hole" cx="200" cy="38" r="5"/>',
    post: '<path class="line" d="M160 96V10M136 96h48"/><path class="arrow" d="M160 16h86l14 13-14 13h-86z"/><path class="arrow" d="M160 50H86L72 62l14 12h74z"/>',
    bus: '<path class="line" d="M10 90h300"/><rect class="arrow" x="70" y="18" width="180" height="60" rx="8"/><path class="hole" d="M84 28h34v22H84zM126 28h34v22h-34zM168 28h34v22h-34zM212 28h28v42h-28z"/><circle class="wheel2" cx="108" cy="80" r="11"/><circle class="wheel2" cx="194" cy="80" r="11"/>'
  }
  const DUCK = '<g data-k="duck"><path class="water" d="M222 64q-10-14-4-22 16 10 34 4 8-4 5-13a17 17 0 1 1 33 2l15 5q-3 8-17 7-2 4 2 11 6 26-26 28-34 2-42-22z"/><path class="ripple" d="M238 66q12 12 30 4M274 26h.1"/></g>'
  function puddles(g, duck) {
    const p = [[[36, 66, 26, 11], [106, 34, 34, 12], [176, 70, 22, 9]], [[30, 34, 22, 10], [92, 72, 36, 12], [166, 38, 26, 11]], [[40, 76, 32, 11], [100, 48, 22, 9], [164, 26, 30, 11]]][g.steps]
    const blob = ([x, y, a, b]) => `<ellipse class="water" cx="${x}" cy="${y}" rx="${a}" ry="${b}"/><path class="ripple" d="M${x - a * .5} ${y}q${a * .5} ${b * .7} ${a} 0"/>`
    const last = [262, 58, 40, 17]
    const all = [...p, last]
    let hops = ''
    for (let i = 0; i < 3; i++) { const a = all[i], b = duck && i === 2 ? [226, 50] : all[i + 1], mx = (a[0] + b[0]) / 2, my = Math.min(a[1], b[1]) - 24; hops += `M${a[0] + 8} ${a[1] - 6}Q${mx} ${my} ${b[0] - 14} ${b[1] - 6}` }
    return `${p.map(blob).join('')}${duck ? DUCK : blob(last)}<path class="hops" d="${hops}"/>`
  }

  // ---- The website
  function draw(has, g) {
    const say = k => GUESSES[k][g[k]]
    const rain = `<div class="scene">${svg(400, 190, `${CLOUDS[g.clouds]}${drops}<path class="line" d="M0 182h400"/>${shop(g, has('open'))}${has('sign') ? SIGN : EXTRA2}${has('dog') ? dog(g) : EXTRAS[g.extra]}`,
      'The bakery in the rain' + (has('sign') ? ', with a sign that says OPEN' : '') + (has('dog') ? ' and a dog that looks up at it' : ''))}</div>`
    const item = (k, art, name, price, text) => `<div class="item" data-k="${k}">${svg(120, 76, art, name)}<div><p class="what"><b>${name}</b> <span class="price">${price}</span></p>${text ? `<p class="about">${text}</p>` : ''}</div></div>`
    const prices = say('prices')
    let oven = ''
    if (has('oven')) {
      const list = []
      if (has('buns')) list.push(item('buns', has('dip') ? round(32, 48) + round(88, 48) : BUNS[g.bun], 'Puddle buns', prices[0], has('dip') ? say('dip').replace('%s', say('jam')) : ''))
      if (has('loaf')) list.push(item('loaf', LOAVES[g.loaf] + (has('crust') ? CRACK : ''), 'Thunder loaf', prices[1], has('crust') ? say('hear') : ''))
      if (has('cake')) list.push(item('cake', CAKES[g.slice], 'Drizzle cake', prices[2], say('cake')))
      if (!list.length) say('any').forEach((n, i) => list.push(item('any', PLAIN[i], n, prices[i], '')))
      oven = `<div class="part" data-k="oven"><p class="title">${say('ovenTitle')}</p><div class="oven"><div class="knobs"><i></i><i></i><i></i></div><div class="items n${list.length}">${list.join('')}</div></div></div>`
    }
    let way = ''
    if (has('way')) {
      const w = say('way')
      way = `<div class="part" data-k="way"><p class="title">${say('wayTitle')}</p>` + (has('puddles')
        ? `<div class="path" data-k="puddles">${svg(320, 100, puddles(g, has('duck')), has('duck') ? 'Puddles in a row. The last one is shaped like a duck.' : 'Puddles in a row')}<p>${has('duck') ? say('duck') : say('hop')}</p></div>`
        : `<div class="path">${svg(320, 100, WAYS[w.art], w.text)}<p>${w.text}</p></div>`) + '</div>'
    }
    return `${has('good') ? `<p class="good" data-k="good">${say('good')}</p>` : ''}
      <p class="shopname">${say('name')}</p><p class="tag">${say('tag')}</p>${rain}
      ${has('dog') ? `<p class="reads">${say('reads')}</p>` : ''}
      ${has('open') ? `<p class="state" data-k="open">${say('state')}</p>` : ''}
      ${g.order ? way + oven : oven + way}
      <p class="foot">${say('name')}, ${say('street')}</p>`
  }
  // Where a line shows on the website, if that isn't under its own name.
  const SHOWS = { dip: 'buns', crust: 'loaf' }

  // What the description hasn't mentioned, for the lines that it has.
  function missing(has) {
    return [
      !has('open') && 'whether it is open now',
      has('open') && !has('sign') && 'what the sign says',
      !has('oven') && 'what is in the oven',
      has('oven') && !has('buns') && 'what the baker bakes',
      has('buns') && !has('dip') && 'what the buns look like',
      !has('way') && 'how to get there',
      has('way') && !has('puddles') && 'which way to go',
      'the name of the bakery', 'its address', has('oven') && 'the prices'
    ].filter(Boolean)
  }

  window.Bakery = { LINES, SHOWS, FIRST, guess, draw, missing, colours: GUESSES.colours.length }
})()
