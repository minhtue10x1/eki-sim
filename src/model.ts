import * as T from 'three'
import { buildCanopy, tokaidoCorridor } from './canopy'
import { buildDeck } from './deck'
import { buildStation } from './station'
import { buildRails } from './rails'
import { buildCity } from './city'
import { yieldPage } from './startup'

export async function buildModel() {
  const raw=new T.Group()
  tokaidoCorridor(raw)
  await yieldPage()
  buildDeck(raw)
  buildCanopy(raw)
  await yieldPage()
  buildRails(raw)
  await yieldPage()
  await buildCity(raw)
  await buildStation(raw)
  return raw
}
