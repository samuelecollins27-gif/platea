import { useI18n } from '../i18n'
import type { Theater } from '../types'
import type { NowFilm } from '../lib/nowShowing'
import { useOnNow } from '../lib/onNow'
import { usePosition } from '../lib/position'
import { NearButton } from './NearButton'
import { NowFilmButton, NowPlace } from './NowStrip'

interface Props {
  films: NowFilm[]
  theaters: Theater[]
  home: Theater
  onBack: () => void
  onOpen: (title: string) => void
  onOpenTheater: (id: string) => void
}

/** Every film showing now on one page to scroll down: each once, under the nearest cinema that has it. */
export function NowAll({ films, theaters, home, onBack, onOpen, onOpenTheater }: Props) {
  const { t } = useI18n()
  const { from, status } = usePosition()
  const cinemas = useOnNow(films, theaters, home)
  return (
    <div className="stack now-all">
      <button className="back" onClick={onBack}>{t.film.back}</button>
      <div className="now-head">
        <h1>{t.where.now}</h1>
        <NearButton />
      </div>
      <p className="sub small" role="status">{status === 'failed' ? t.where.noPosition : t.where.order(cinemas.reduce((n, c) => n + c.films.length, 0), from ? null : home.name)}</p>
      <div key={`${from?.lat},${from?.lon}`} className="stack fade-in">
        {cinemas.map((c) => (
          <section key={c.theater.id}>
            <NowPlace cinema={c} onOpen={() => onOpenTheater(c.theater.id)} />
            <div className="now-grid">{c.films.map((f) => <NowFilmButton key={f.key} film={f} onOpen={() => onOpen(f.title)} />)}</div>
          </section>
        ))}
      </div>
    </div>
  )
}
