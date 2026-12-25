import { useI18n } from '../i18n'
import type { NearFilm } from '../lib/nowShowing'
import { usePosition } from '../lib/position'
import { NearButton } from './NearButton'
import { Poster } from './Poster'

/** The films showing now, a row of posters to slide: a tap says where and when. Under each, the nearest cinema. */
export function NowStrip({ films, onOpen }: { films: NearFilm[]; onOpen: (title: string) => void }) {
  const { t } = useI18n()
  const { from, status } = usePosition()
  return (
    <section className="now-strip" aria-label={t.where.now}>
      <div className="now-head">
        <h2 className="label">{t.where.now}</h2>
        <NearButton />
      </div>
      {status === 'failed' && <p className="sub small" role="status">{t.where.noPosition}</p>}
      {/* a new order starts from its first film: otherwise the row stays on the poster it was showing */}
      <div className="now-films" key={from ? `${from.lat},${from.lon}` : ''}>
        {films.map(({ film: f, nearest }) => (
          <button key={f.key} type="button" className="now-film" onClick={() => onOpen(f.title)}>
            <Poster title={f.title} src={f.poster} />
            <span className="now-title">{f.title}</span>
            {nearest && <span className="now-where">{nearest.theater.name}{from && `, ${t.where.km(nearest.far)}`}</span>}
          </button>
        ))}
      </div>
    </section>
  )
}
