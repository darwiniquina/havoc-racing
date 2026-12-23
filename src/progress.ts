import type { Race } from './race'
import type { Save, Cup } from './save'
import { points } from './data'

export function newCup(s: Save): Cup {
  const { car, color, weapons, difficulty, reverse, catchup } = s.setup
  return { round: 0, points: Array(8).fill(0), car, color, weapons, difficulty, reverse, catchup }
}
export function recordKey(track: number, reverse: boolean, stunts: boolean) {
  return [track, +reverse, stunts ? 'score' : 'lap'].join('-')
}
export function settle(r: Race, s: Save) {
  const { mode, track, reverse } = r.setup
  const timed = mode === 'Stunt Challenge'
  const key = recordKey(track, reverse, timed)
  const value = timed ? r.player.score : r.best
  const record =
    isFinite(value) &&
    value > 0 &&
    (s.best[key] === undefined || (timed ? value > s.best[key] : value < s.best[key]))
  if (record) s.best[key] = value
  const position = r.rank
  const won = r.racers.length > 1 && position === 1
  if (won) s.wins++
  let reward =
    r.racers.length > 1 ? Math.round(180 + points[position - 1] * 35) : mode === 'Free Ride' ? 0 : 250
  reward += Math.min(200, Math.floor(r.player.score / 150))
  r.tokens.forEach((token, i) => {
    if (token.cool > 0 && !s.badges.includes(track + '-' + i)) {
      s.badges.push(track + '-' + i)
      reward += 125
    }
  })
  let standings: { id: number; total: number }[] = []
  let cupWon = false
  if (mode === 'Championship' && s.cup) {
    const cup = s.cup
    r.order.forEach((c, i) => (cup.points[c.id] += points[i]))
    standings = cup.points
      .map((total, id) => ({ id, total }))
      .sort((a, b) => b.total - a.total || r.order.indexOf(r.racers[a.id]) - r.order.indexOf(r.racers[b.id]))
    cup.round++
    if (cup.round === 6) {
      cupWon = standings[0].id === 0
      reward += cupWon ? 1400 : 500
      s.cup = null
    }
  }
  s.credits += reward
  return { record, value, reward, standings, cupWon, won }
}
