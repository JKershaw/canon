// What can be typed: every command with its options, and how a line of arguments is read (canon/app/command.md).

export class Wrong extends Error {
  constructor(code, message, next, more = {}) { super(message); Object.assign(this, { code, next: next ?? null, more }) }
}
/** The command wasn't understood. */
export const misread = (message, command) => Object.assign(new Wrong('bad_input', message, command ? `\`canon ${command} --help\` shows how it is used.` : '`canon help` shows all commands.'), { misread: true, command })

// How many words come after an option. A pair is the least and the most.
const COST = { yes: 0, trust: 0, replace: 0, max: 1, minutes: 1, model: 1, worker: 1, 'no-wait': 0 }
const ALL = { in: 1, branch: 1, first: 1, json: 0, help: 0, version: 0 }
const HOW = { max: '--max DOLLARS', minutes: '--minutes MINUTES', model: '--model NAME', worker: '--worker COMMAND', 'no-wait': '--no-wait' }

/** `needs` is `page` for whatever has to know which page is about the whole, and `text` for what works on a description. */
const one = (group, use, about, more = {}) => ({ group, use, about, max: 0, options: {}, needs: 'text', ...more })
const STANDS = 'Where it stands', WANTS = 'Saying what one wants', MADE = 'Having it made', BUILT = 'What was built', OTHERS = 'Projects, packs and others'
export const COMMANDS = {
  status: one(STANDS, 'status', 'How it stands, and the next step as a command'),
  review: one(STANDS, 'review', 'How it stands, in full, from one snapshot. --page FILE writes it as a page', { options: { page: 1, replace: 0 } }),
  compare: one(STANDS, 'compare [FROM] [TO]', 'Two versions side by side: committed, now, a git revision, stock:NUMBER, or a FILE that `canon review --json` wrote. --page FILE writes it as a page', { max: 2, options: { page: 1, replace: 0 } }),
  pages: one(STANDS, 'pages', 'The tree of all pages, each with how it stands'),
  find: one(STANDS, 'find WORDS', 'The lines that have these words', { min: 1, max: 99 }),
  matters: one(STANDS, 'matters', 'The lines that matter most, why, and how each stands. --add PART LINE "WHY" and --not PART LINE change that, --care little|usual|great says how much care the project needs', { options: { add: [2, 3], not: 2, care: 1, text: 1, owner: 1 } }),
  changes: one(STANDS, 'changes [PART]', 'What has changed in the description. --since DAY goes back to a day, --seen takes the marks away', { max: 1, options: { since: 1, seen: 0 } }),
  stock: one(STANDS, 'stock ["NAME"]', 'What taking stock would say, and with a name keeps it. --list shows the earlier ones, --edit FILE takes the words from a file of the form that --json prints', { max: 1, options: { list: 0, edit: 1 } }),
  notes: one(STANDS, 'notes [PART]', 'What the builder wrote down', { max: 1 }),
  costs: one(STANDS, 'costs [PART]', 'What each piece of work cost, with the sums', { max: 1 }),
  explain: one(STANDS, 'explain', 'Has a worker explain what this is and what has been going on', { work: true }),

  new: one(WANTS, 'new "SENTENCE"', 'Makes a description out of one sentence. --pages takes over the pages that lie loose here', { max: 1, options: { pages: 0 }, needs: null }),
  say: one(WANTS, 'say "TEXT"', 'Takes what you have noticed, in your own words. --picture FILE adds a picture, --later only keeps it, for nothing', { min: 1, max: 1, options: { picture: 1, later: 0 }, work: true }),
  wishes: one(WANTS, 'wishes', 'What was kept for later and what could be better. --drop NUMBER takes one off', { options: { drop: 1 } }),
  take: one(WANTS, 'take [FILE]', 'Takes a pile of tickets and makes one proposal of it: from a file, with - from what is written into it, or from the project\'s own list. --harbour FILE takes it from Harbour', { max: 1, options: { harbour: 1 }, work: true }),
  tickets: one(WANTS, 'tickets', 'What became of each ticket'),
  propose: one(WANTS, 'propose --from BRANCH|FOLDER', 'Makes a proposal from other pages', { options: { from: 1 } }),
  proposed: one(WANTS, 'proposed [NUMBER]', 'What is proposed, what it touches and what it costs. --without LINE takes one out, with --why "…", --add PAGE "LINE" adds one, --same LINE says that it means the same as before, --contradictions has two readers look for them', { max: 1, options: { without: 1, why: 1, add: 2, same: 1, contradictions: 0, text: 1 }, work: true }),
  make: one(WANTS, 'make [NUMBER]', 'Agrees to a proposal and has it made. --back puts back one that was made, --try makes it beside what is in use, and --take or --leave ends that', { max: 1, options: { back: 0, try: 0, take: 0, leave: 0 }, work: true }),
  decide: one(WANTS, 'decide [NUMBER ANSWER]', 'What is yours to decide, or an answer: a letter, later, drop, or your own words. --all shows everything, --old what is settled, --again has the list made once more', { max: 2, options: { all: 0, old: 0, again: 0, owner: 1 }, work: true }),

  round: one(MADE, 'round [PART...]', 'Has it built, tried and mended in one go. --everything builds what needs no building as well, --builders NUMBER has each part made by so many', { max: 999, options: { everything: 0, builders: 1 }, work: true }),
  read: one(MADE, 'read', 'Has somebody only read the pages', { work: true }),
  build: one(MADE, 'build [PART...]', 'Builds these parts, or those that need it. --new makes them anew, --change changes them, --inputs only shows what would go out', { max: 999, options: { new: 0, change: 0, inputs: 0 }, work: true }),
  check: one(MADE, 'check [PART...]', 'Has the lines tried that need it. --matters, --again, --carried or --lines 12,15 choose others, --by lines,wish,missed says who looks, --missed looks for what the last one missed, --inputs only shows what would go out', { max: 999, options: { matters: 0, again: 0, carried: 0, lines: 1, by: 1, missed: 0, inputs: 0, text: 1 }, work: true }),
  verify: one(MADE, 'verify [PART...]', 'Tries the tests from the pages, for nothing. --quick only the quick ones, --faults plants all faults again, --everywhere tries every thing in every place, --only "TEXT" only tests with this text, --lanes NUMBER so many at a time, --list prints them and tries none', { max: 999, options: { quick: 0, faults: 0, everywhere: 0, only: 1, lanes: 1, list: 0 }, work: true }),
  dock: one(MADE, 'dock [PART]', 'Asks both, the software in use and the one made from its description, with the project\'s own command, for nothing. --trust agrees to that command beforehand', { max: 1, options: { trust: 0 } }),
  docked: one(MADE, 'docked [PART]', 'What is known about a part that exists twice: how the two differ, the questions and what the owner answered. --proof has everything that was asked, --history the generations, --answer QUESTION CHOICE keeps an answer of the owner\'s, with --words "…" for their own words', { max: 1, options: { proof: 0, history: 0, answer: [1, 2], words: 1, owner: 1 } }),
  light: one(MADE, 'light [PAGE...]', 'Asks others what they would make of these pages, and shows what is loose. --show only shows what is known', { max: 999, options: { show: 0 }, work: true }),
  again: one(MADE, 'again [NUMBER]', 'Does again only what failed in the last piece of work, or in this one', { max: 1, work: true }),
  wait: one(MADE, 'wait [NUMBER]', 'Waits for the work that is going on, and says how it ended. --minutes MINUTES waits no longer than that', { max: 1, options: { minutes: 1 }, needs: 'page' }),
  stop: one(MADE, 'stop [NUMBER]', 'Stops the work that is going on. --all ends the app for this project as well, --everywhere for every project', { max: 1, options: { all: 0, everywhere: 0 }, needs: null }),
  budget: one(MADE, 'budget [DOLLARS]', 'What may still be spent on this project', { max: 1, options: { yes: 0 }, needs: null }),

  open: one(BUILT, 'open [PART]', 'Starts what was made, and shows its address', { max: 1, options: { trust: 0 } }),
  close: one(BUILT, 'close [PART]', 'Ends it', { max: 1 }),
  use: one(BUILT, 'use PART [NUMBER]', 'Puts an earlier build in its place. --pages puts back its pages as well, --round NUMBER takes all builds of a round, and with --before what was in use before it', { max: 2, options: { pages: 0, round: 1, before: 0, replace: 0 } }),
  back: one(BUILT, 'back PAGE [WHEN]', 'The versions of a page, or puts back the last one of a day, or the one of a day and time', { min: 1, max: 3 }),
  answer: one(BUILT, 'answer PART LINE yes|no|mend ["WHAT WAS SEEN"]', 'Your own answer to a line: it is so, it isn\'t, or it isn\'t and the software is wrong. After a line of the whole with mend come the parts to mend', { min: 3, max: 999, options: { text: 1, owner: 1 } }),
  accept: one(BUILT, 'accept PART LINE "WHY"', 'Accepts a line as it is', { min: 3, max: 3, options: { text: 1, owner: 1 } }),
  same: one(BUILT, 'same PART LINE', 'Says that a changed line means the same as before. --fits says that it says now what the software does already', { min: 2, max: 2, options: { fits: 0, text: 1 } }),
  adopt: one(BUILT, 'adopt [PART...]', 'Says that what is there already was built from the pages as they are now', { max: 999 }),

  projects: one(OTHERS, 'projects', 'The list of projects, and how each stands. --forget NAME takes one off', { options: { forget: 1 }, needs: null }),
  copy: one(OTHERS, 'copy [NAME]', 'Makes your own copy of a project that is only for looking, which --in names', { max: 1, needs: null }),
  pack: one(OTHERS, 'pack [NAME]', 'Shows a pack, or lists all. --keep PART puts it on that part\'s page, --without PART says that it isn\'t wanted, --from ADDRESS gets it from another project, --update takes over what is new', { max: 1, options: { keep: 1, without: 1, from: 1, update: 0 }, needs: 'page' }),
  bring: one(OTHERS, 'bring', 'Gets the newest from git, if nothing here is lost by that', { needs: 'page' }),
  send: one(OTHERS, 'send "WHAT"', 'Sends everything here to a branch of its own in git', { min: 1, max: 1, needs: 'page' }),
  share: one(OTHERS, 'share FOLDER|FILE.html', 'Writes a copy to show. With a file that ends in .html it writes one file with a docked part, which --part names. --compare FROM chooses what its comparison starts from', { min: 1, max: 1, options: { compare: 1, replace: 0, part: 1 } }),
  link: one(OTHERS, 'link [NUMBER]', 'Which Harbour dispatch each job is linked to. --refuse refuses that link', { max: 1, options: { refuse: 0 }, needs: 'page' }),
  relay: one(OTHERS, 'relay', 'The owner\'s relay to Harbour. `canon relay --help` shows its own options', { raw: true, needs: null }),
  order: one(OTHERS, 'order FILE', 'Does a whole order by itself, from the clone to the push, with the work done in Harbour. --answers FILE gives it the answers to what it asked', { min: 1, max: 1, options: { answers: 1 }, needs: null }),
  settings: one(OTHERS, 'settings [NAME VALUE]', 'What you have chosen: the workers, and messages from the computer', { max: 2, needs: null }),
  remove: one(OTHERS, 'remove', 'Takes the app off this computer', { options: { yes: 0 }, needs: null }),
  guide: one(OTHERS, 'guide [PAGE]', 'How to work with Canon, for an AI that has never heard of it, or one page of Canon', { max: 1, needs: null }),
}
for (const command of Object.values(COMMANDS)) if (command.work) command.options = { ...command.options, ...COST }

const arity = how => Array.isArray(how) ? how : [how, how]
const isOption = word => /^--?[a-z]/i.test(word)
/** The name of the command among these words, wherever it stands. */
function nameIn(words) {
  // Before the command only options that mean the same everywhere can stand.
  for (let i = 0; i < words.length; i++) {
    const hit = /^--([a-z-]+)(=)?/.exec(words[i])
    if (!hit) return isOption(words[i]) ? null : i
    if (!hit[2]) i += arity(ALL[hit[1]] ?? COST[hit[1]] ?? { owner: 1, text: 1, page: 1, part: 1, words: 1 }[hit[1]] ?? 0)[0]
  }
  return null
}

/** Reads what was typed: { command, args, options }. */
export function read(argv) {
  const at = nameIn(argv), name = at === null ? null : argv[at]
  if (name === 'relay') return { command: 'relay', args: argv.filter((_, i) => i !== at), options: { json: argv.includes('--json') } }
  if (name === 'help') { const rest = argv.filter((word, i) => i !== at && !isOption(word)); return { command: 'help', args: rest, options: { json: argv.includes('--json') } } }
  if (name !== null && !Object.hasOwn(COMMANDS, name)) throw misread(`There is no command \`${name}\`.`)
  const known = { ...ALL, ...(name ? COMMANDS[name].options : {}) }, args = [], options = {}
  let only = false
  for (let i = 0; i < argv.length; i++) {
    const word = argv[i]
    if (i === at) continue
    if (only || !isOption(word)) { args.push(word); continue }
    if (word === '--') { only = true; continue }
    const hit = /^--([a-z-]+)(?:=(.*))?$/s.exec(word), key = word === '-h' ? 'help' : word === '-v' ? 'version' : hit?.[1]
    if (!key || !Object.hasOwn(known, key)) throw misread(`\`canon${name ? ` ${name}` : ''}\` has no option ${word.split('=')[0]}.`, name)
    const [least, most] = arity(known[key])
    if (!most) { if (hit?.[2] !== undefined) throw misread(`--${key} takes nothing after it.`, name); options[key] = true; continue }
    const got = hit?.[2] !== undefined ? [hit[2]] : []
    while (got.length < most && i + 1 < argv.length && i + 1 !== at && !isOption(argv[i + 1])) got.push(argv[++i])
    if (got.length < least || got.some(one => !one.trim())) throw misread(`--${key} needs ${least === 1 ? 'something' : `${least} things`} after it.`, name)
    if (Object.hasOwn(options, key)) throw misread(`--${key} stands there twice.`, name)
    options[key] = most === 1 ? got[0] : got
  }
  if (name && !options.help) {
    const { min = 0, max } = COMMANDS[name]
    if (args.length < min) throw misread(`Something is missing after \`canon ${name}\`.`, name)
    if (args.length > max) throw misread(`That is more than \`canon ${name}\` takes: ${args.slice(max).map(one => `"${one}"`).join(' ')}. Words that belong together go into quotes.`, name)
    if (args.some(one => !one.trim())) throw misread('One of the words is empty.', name)
  }
  if (name === 'docked' && !options.help) {
    if (options.words !== undefined && options.answer === undefined) throw misread('--words belongs to --answer, which keeps the answer.', name)
    if (options.answer !== undefined && (options.proof || options.history)) throw misread('--answer keeps an answer and shows nothing else.', name)
    if (options.answer !== undefined && options.answer.length < 2 && options.words === undefined) throw misread('--answer needs the question and the choice, or the question and --words "…".', name)
  }
  if (name === 'share' && !options.help) {
    const file = /\.html$/i.test(args[0] ?? '')
    if (options.part !== undefined && !file) throw misread('--part names the docked part for a file that ends in .html. A folder holds the whole project.', name)
    if (file && options.compare !== undefined) throw misread('--compare is for a folder. A file holds one docked part, and no comparison.', name)
  }
  if (!name && args.length) throw misread(`There is no command \`${args[0]}\`.`)
  for (const key of ['max', 'minutes']) if (options[key] !== undefined) options[key] = amount(options[key], `--${key}`, name, { none: name === 'wait' })
  if (options.lanes !== undefined && !/^0*[1-9]\d*$/.test(options.lanes)) throw misread(`--lanes needs a whole number above nothing, and not "${options.lanes}".`, name)
  for (const key of ['builders', 'drop', 'round', 'lanes']) if (options[key] !== undefined) options[key] = whole(options[key], `--${key}`, name)
  return { command: name, args, options }
}
export function amount(text, what, command, { none = false } = {}) {
  const value = /^\$?\d+(\.\d+)?$|^\$?\.\d+$/.test(String(text).trim()) ? Number(String(text).trim().replace('$', '')) : NaN
  if (!Number.isFinite(value) || (!none && value <= 0)) throw misread(`${what} needs a number${none ? '' : ' above nothing'}, such as 5 or 0.5, and not "${text}".`, command)
  return value
}
export function whole(text, what, command) {
  if (!/^\d+$/.test(String(text).trim())) throw misread(`${what} needs a number, and not "${text}".`, command)
  return Number(text)
}

/** What `canon help` prints. For one command, what it takes stands below that, where it is seen first in a terminal. */
export const help = (name, wrap) => name ? `${all(wrap)}\n\n${only(name, wrap)}` : all(wrap)
function only(name, wrap) {
  const it = COMMANDS[name]; if (!it) throw misread(`There is no command \`${name}\`.`)
  const rows = [`canon ${it.use}`, '', `${it.about}.`]
  if (it.work) rows.push('', 'It says beforehand what it will do and what that can cost, and asks.', wrap('  --yes', 'agrees to the cost'), wrap('  --trust', 'agrees to running a command that came with this folder'), wrap('  --replace', 'agrees to replacing files that the app didn\'t put there'), ...['max', 'minutes', 'model', 'worker', 'no-wait'].map(key => wrap(`  ${HOW[key]}`, { max: 'is the most that everything together may cost', minutes: 'is the longest that a part may take', model: 'chooses the model', worker: 'has another worker do it', 'no-wait': 'starts the work and doesn\'t wait for it' }[key])))
  if ('text' in it.options) rows.push('', wrap('  --text "WORDS"', 'makes sure that the line has these words'))
  if ('owner' in it.options) rows.push(wrap('  --owner "WORDS"', 'what the owner said, for an AI that passes it on'))
  return rows.join('\n')
}
function all(wrap) {
  const rows = ['canon opens the app for this folder in a browser. Everything else works in the terminal:']
  let group = null
  for (const [, it] of Object.entries(COMMANDS)) { if (it.group !== group) { group = it.group; rows.push('', group, '') } rows.push(wrap(`  canon ${it.use}`, it.about)) }
  rows.push('', 'For every command', '', wrap('  --in FOLDER', 'works on another folder, or looks at the address of a repository, with --branch NAME for another branch'), wrap('  --first PAGE', 'says which page is about the whole'), wrap('  --json', 'prints one JSON value and nothing else'), wrap('  --help', 'shows this, and what one command takes'), wrap('  canon --version', 'the number of this version, and how to get the newest one'))
  rows.push('', 'What has work done says beforehand what it can cost, and asks. --yes, --trust and --replace agree beforehand, --max DOLLARS and --minutes MINUTES set limits.')
  return rows.join('\n')
}
