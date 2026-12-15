import { useRef } from 'preact/hooks'
import { Link, useLocation } from 'wouter'
import pools from '../content/pools.json'
import './DirectionsPage.css'
import { Icon } from '../components/Icon.tsx'
import { Modal } from '../components/Modal.tsx'
import { NotFoundPage } from './NotFoundPage.tsx'
import { CLUB_TZ } from '../lib/useSchedule.ts'
import { useBikeshare, type StationStatus } from '../lib/useBikeshare.ts'
import idCardSvg from '../assets/icons/id-card.svg?raw'
import mapPinSvg from '../assets/icons/map-pin.svg?raw'
import arrowUpRightSvg from '../assets/icons/arrow-up-right.svg?raw'
import arrowRightSvg from '../assets/icons/arrow-right.svg?raw'

type Pool = (typeof pools)[number]

const indoor = pools.filter(p => p.type === 'indoor')
const outdoor = pools.filter(p => p.type === 'outdoor')

/** Marks a history entry as opened from the list, so closing can step back to it. */
const FROM_LIST = { fromPoolList: true }

/** Google Maps search for the pool itself — the name finds the right entrance better than the bare address. */
const mapsUrl = (p: Pool) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name}, ${p.address.join(', ')}`)}`

/**
 * Opens Apple's own listing for the pool by its place ID (Share → Copy Link in
 * Apple Maps). Versions of Maps that predate place IDs ignore it and look up the
 * address instead — street and city only, since a middle line (Gallaudet's) is a
 * description it can't geocode.
 */
const appleMapsUrl = (p: Pool) => {
  const address = `${p.address[0]}, ${p.address[p.address.length - 1]}`
  return `https://maps.apple.com/place?place-id=${p.applePlaceId}&address=${encodeURIComponent(address)}&name=${encodeURIComponent(p.name)}`
}

/** Street and city for the card, e.g. "1350 49th St NE, Washington, DC" — the ZIP and any notes wait for the modal. */
const shortAddress = (p: Pool) =>
  `${p.address[0]}, ${p.address[p.address.length - 1].replace(/\s+\d{5}(-\d{4})?$/, '')}`

type Station = Pool['bikeshare']

/** Stations have no Maps listing of their own, so both apps get a pin at the dock's coordinates. */
const stationGoogleUrl = (s: Station) =>
  `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lon}`
const stationAppleUrl = (s: Station) =>
  `https://maps.apple.com/place?coordinate=${s.lat},${s.lon}&name=${encodeURIComponent(s.name)}`

/** Google Maps and Apple Maps buttons for a place. */
function MapLinks({ name, google, apple }: { name: string; google: string; apple: string }) {
  return (
    <div className="pool-maps">
      {[{ app: 'Google Maps', href: google }, { app: 'Apple Maps', href: apple }].map(({ app, href }) => (
        <a key={app} className="pool-map" href={href} target="_blank" rel="noopener noreferrer"
          aria-label={`Open ${name} in ${app} (opens in a new tab)`}>
          <Icon svg={mapPinSvg} />
          {app}
          <Icon svg={arrowUpRightSvg} className="pool-map-out" />
        </a>
      ))}
    </div>
  )
}

const LOCKER_ROOMS = [
  { key: 'mens', label: "Men's" },
  { key: 'womens', label: "Women's" },
  { key: 'family', label: 'Family' },
] as const

function MetroLines({ lines }: { lines: string[] }) {
  return lines.map(line => (
    <span key={line} className={`metro-line metro-${line}`}>
      {line[0].toUpperCase() + line.slice(1)} Line
    </span>
  ))
}

function PoolCard({ pool }: { pool: Pool }) {
  return (
    <article className="pool" id={pool.id}>
      <h3 className="pool-name">
        {/* stretched over the whole card by CSS, so the card is one big target */}
        <Link href={`/directions/${pool.id}`} state={FROM_LIST} className="pool-open" aria-haspopup="dialog">
          {pool.name}
        </Link>
      </h3>
      <p className="pool-street">{shortAddress(pool)}</p>
      <p className="pool-summary">{pool.summary}</p>

      {(('metro' in pool && pool.metro) || ('photoId' in pool && pool.photoId)) && (
        <div className="pool-badges">
          {'metro' in pool && pool.metro && (
            <span className="pool-badge-metro">
              <MetroLines lines={pool.metro.lines} />
              {pool.metro.station}
            </span>
          )}
          {'photoId' in pool && pool.photoId && (
            <span className="pool-tag">
              <Icon svg={idCardSvg} />
              Photo ID
            </span>
          )}
        </div>
      )}

      <span className="pool-more" aria-hidden="true">
        Directions &amp; live bikeshare
        <Icon svg={arrowRightSvg} />
      </span>
    </article>
  )
}

const timeFmt = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: CLUB_TZ })

function BikeCounts({ station }: { station: StationStatus }) {
  const counts = [
    { label: 'Classic bikes', value: station.classic },
    { label: 'E-bikes', value: station.ebikes },
    { label: 'Open docks', value: station.docks },
  ]
  return (
    <>
      <dl className="bike-stats">
        {counts.map(({ label, value }) => (
          <div key={label} className={value ? 'bike-stat' : 'bike-stat empty'}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {(!station.renting || !station.returning) && (
        <p className="bike-warn">
          {!station.renting && !station.returning
            ? 'This station is out of service right now.'
            : !station.renting
              ? 'This station isn’t renting bikes right now.'
              : 'This station isn’t accepting returns right now.'}
        </p>
      )}
      <p className="bike-meta">
        <span className="bike-live" aria-hidden="true" />
        Live · station reported at {timeFmt.format(station.reported)}
      </p>
    </>
  )
}

function Bikeshare({ station }: { station: Station }) {
  const live = useBikeshare(station.stationId)

  return (
    <div className="pool-section">
      <span className="pool-label">Capital Bikeshare</span>
      <p className="bike-station">Nearest station: <strong>{station.name}</strong></p>
      <MapLinks name={`the ${station.name} bikeshare station`} google={stationGoogleUrl(station)} apple={stationAppleUrl(station)} />
      <div aria-busy={live.status === 'loading'}>
        {live.status === 'ok' && <BikeCounts station={live.station} />}
        {live.status === 'loading' && (
          <div className="bike-stats" aria-label="Loading live availability">
            {[0, 1, 2].map(i => <div key={i} className="bike-stat skel" />)}
          </div>
        )}
        {live.status === 'error' && (
          <p className="bike-warn">Live availability isn’t loading right now. Check the Capital Bikeshare app.</p>
        )}
        {live.status === 'missing' && (
          <p className="bike-warn">This station isn’t reporting right now. Check the Capital Bikeshare app.</p>
        )}
      </div>
    </div>
  )
}

function PoolDetails({ pool }: { pool: Pool }) {
  return (
    <>
      <address className="pool-address">
        {pool.address.map(line => <span key={line}>{line}</span>)}
      </address>
      <MapLinks name={pool.name} google={mapsUrl(pool)} apple={appleMapsUrl(pool)} />

      {'photoId' in pool && pool.photoId && (
        <div className="pool-section">
          <span className="pool-tag">
            <Icon svg={idCardSvg} />
            Photo ID required
          </span>
        </div>
      )}

      {pool.directions && (
        <div className="pool-section">
          <span className="pool-label">Getting in &amp; parking</span>
          <p>{pool.directions}</p>
        </div>
      )}

      {pool.lockerRooms && (
        <div className="pool-section">
          <span className="pool-label">Locker rooms</span>
          <ul className="pool-lockers">
            {LOCKER_ROOMS.map(({ key, label }) => {
              const has = pool.lockerRooms[key]
              return (
                <li key={key} className={has ? 'yes' : 'no'}>
                  <span aria-hidden="true">{has ? '✓' : '✕'}</span>
                  {has ? label : `No ${label.toLowerCase()}`}
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {'metro' in pool && pool.metro && (
        <div className="pool-section">
          <span className="pool-label">Metro</span>
          <p className="pool-metro">
            <MetroLines lines={pool.metro.lines} />
            {pool.metro.distance} {pool.metro.station} station
          </p>
        </div>
      )}

      {pool.bikeshare && <Bikeshare station={pool.bikeshare} />}
    </>
  )
}

/**
 * Served at /directions and at /directions/<pool id>. A pool's own URL is the
 * same list with that pool's details open in a modal, so it can be linked and
 * shared, and closing it lands back on the list.
 */
export function DirectionsPage({ params }: { params: { pool?: string } }) {
  const [, navigate] = useLocation()
  const pool = params.pool ? pools.find(p => p.id === params.pool) : undefined

  // The dialog also fires `close` when we shut it because the URL already
  // moved on (Back button), so only navigate if this pool is still showing.
  const showing = useRef(false)
  showing.current = !!pool

  if (params.pool && !pool) return <NotFoundPage />

  function close() {
    if (!showing.current) return
    // Step back if we came from the list, so Back doesn't reopen the modal;
    // otherwise (a shared link) swap the pool's URL for the list's.
    if ((history.state as typeof FROM_LIST | null)?.fromPoolList) history.back()
    else navigate('/directions', { replace: true })
  }

  return (
    <>
      <section className="page-hero">
        <div className="wrap">
          <div className="page-hero-inner">
            <h1>Pool directions</h1>
            <p className="sub">We practice at a variety of pools throughout the year.</p>
          </div>
        </div>
      </section>

      <div className="wrap page-main" style={{ paddingTop: '48px', paddingBottom: '10px' }}>
        <p className="section-body pools-intro">
          Check the <Link href="/schedule">practice calendar</Link> to see which pool we're at each day.
          Pick a pool for directions, parking, locker rooms and live Capital Bikeshare availability.
        </p>

        <section className="meets-section">
          <h2 className="section-title">Indoor pools</h2>
          <div className="pools">
            {indoor.map(p => <PoolCard key={p.id} pool={p} />)}
          </div>
        </section>

        <section className="meets-section">
          <h2 className="section-title">Outdoor pools</h2>
          <div className="pools">
            {outdoor.map(p => <PoolCard key={p.id} pool={p} />)}
          </div>
        </section>

        <p className="reach">
          Directions out of date? Email <a href="mailto:cocaptain@swimdcac.org">cocaptain@swimdcac.org</a>.
        </p>
      </div>

      <Modal
        open={!!pool}
        onClose={close}
        labelledBy="pool-modal-title"
        className="pool-modal"
        head={pool && (
          <>
            <p className="pool-kind">{pool.type === 'indoor' ? 'Indoor pool' : 'Outdoor pool'}</p>
            <h2 className="pool-modal-title" id="pool-modal-title">{pool.name}</h2>
          </>
        )}
      >
        {pool && <PoolDetails pool={pool} />}
      </Modal>
    </>
  )
}
