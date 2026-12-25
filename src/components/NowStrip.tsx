import { useI18n } from '../i18n'
import type { NowFilm } from '../lib/nowShowing'
import { Poster } from './Poster'

/** The films showing now, a row of posters to slide: a tap says where and when. */
export function NowStrip({ films, onOpen }: { films: NowFilm[]; onOpen: (title: string) => void }) {
  const { t } = useI18n()
  return (
    <section className="now-strip" aria-label={t.where.now}>
      <h2 className="label">{t.where.now}</h2>
      <div className="now-films">
        {films.map((f) => (
          <button key={f.key} type="button" className="now-film" onClick={() => onOpen(f.title)}>
            <Poster title={f.title} src={f.poster} />
            <span>{f.title}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
