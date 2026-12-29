// Pictures that somebody gives: kept no wider than 1280 (canon/app/service.md, "Over the network").
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { bad, readText, remove, temp } from './util.js'

const MOST = 1280
/** How wide a picture is, from its first bytes, or null. */
export function widthOf(data) {
  if (data.length > 24 && data.readUInt32BE(0) === 0x89504e47) return data.readUInt32BE(16)
  if (data.toString('latin1', 0, 3) === 'GIF') return data.readUInt16LE(6)
  if (data.toString('latin1', 0, 4) === 'RIFF' && data.toString('latin1', 8, 12) === 'WEBP') { const kind = data.toString('latin1', 12, 16); return kind === 'VP8X' ? 1 + data.readUIntLE(24, 3) : kind === 'VP8L' ? 1 + (data.readUInt32LE(21) & 0x3fff) : data.readUInt16LE(26) & 0x3fff }
  if (data[0] === 0xff && data[1] === 0xd8) for (let i = 2; i + 9 < data.length;) { if (data[i] !== 0xff) { i++; continue } const mark = data[i + 1]; if (mark === 0xff || mark === 1 || (mark >= 0xd0 && mark <= 0xd9)) { i += mark === 0xff ? 1 : 2; continue } if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return data.readUInt16BE(i + 7); i += 2 + data.readUInt16BE(i + 2) }
  return null
}
function read(given) {
  const hit = /^data:image\/(png|jpe?g|gif|webp);base64,([\s\S]+)$/i.exec(String(given)); if (!hit) throw bad('This isn\'t a picture that can be kept.', 'Give a PNG, JPEG, GIF or WebP as a `data:` address.')
  const data = Buffer.from(hit[2], 'base64'), width = widthOf(data); if (!width) throw bad('This picture can\'t be read.', 'Save it once more as a PNG or JPEG, and add it again.')
  return { data, width, ext: hit[1].toLowerCase().replace('jpeg', 'jpg') }
}
export const picture = {
  look: given => { read(given) },
  /** The same picture, or a smaller one if it is too wide. */
  small(given) {
    const { data, width, ext } = read(given); if (width <= MOST) return given
    const folder = temp('picture'), from = path.join(folder, `a.${ext}`), to = path.join(folder, 'b.jpg'); fs.writeFileSync(from, data)
    try {
      for (const [program, args] of [['sips', ['--resampleWidth', String(MOST), '-s', 'format', 'jpeg', from, '--out', to]], ['magick', [from, '-resize', `${MOST}x`, to]], ['convert', [from, '-resize', `${MOST}x`, to]], ['ffmpeg', ['-y', '-loglevel', 'error', '-i', from, '-vf', `scale=${MOST}:-2`, '-frames:v', '1', to]]]) { const end = spawnSync(program, args, { stdio: 'ignore', timeout: 30000 }); if (!end.error && end.status === 0 && readText(to) !== null) { const out = fs.readFileSync(to); if ((widthOf(out) ?? Infinity) <= MOST) return `data:image/jpeg;base64,${out.toString('base64')}` } }
      throw bad(`This picture is ${width} wide, and no more than ${MOST} is kept. Nothing on this computer could make it smaller.`, 'Make it smaller yourself, and add it again.')
    } finally { remove(folder) }
  },
  /** One that a checker left. It is made smaller where it lies, and stays as it is if nothing here can do that. */
  shrink(file) {
    try {
      const ext = path.extname(file).slice(1).toLowerCase().replace('jpg', 'jpeg'), data = fs.readFileSync(file), width = widthOf(data); if (!width || width <= MOST) return
      fs.writeFileSync(file, Buffer.from(picture.small(`data:image/${ext};base64,${data.toString('base64')}`).split(',')[1], 'base64'))
    } catch {}
  },
}
