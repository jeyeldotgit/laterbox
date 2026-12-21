import { colors } from './links'

export const interests = [
  ['Design', 'palette', colors.Pink],
  ['Development', 'code', colors.Lavender],
  ['Articles', 'book', colors.Gold],
  ['Videos', 'play', colors.Tomato],
  ['Recipes', 'food', colors.Lime],
  ['Travel', 'travel', colors.Sky],
  ['Shopping', 'bag', colors.Pink],
  ['Music', 'music', colors.Lavender],
  ['Work', 'work', colors.Gold],
  ['A bit of everything', 'star', colors.Lime],
].map(([name, icon, color]) => ({ name, icon, color }))
