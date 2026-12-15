import { useEffect, useState } from 'preact/hooks'

/**
 * Live dock counts from Capital Bikeshare's public GBFS feed. It needs no key
 * and allows cross-origin requests, so the browser reads it directly.
 *
 * Station names and coordinates are stored with each pool in pools.json, so
 * only the status feed is fetched here. To find a station's id, look it up by
 * name in https://gbfs.lyft.com/gbfs/2.3/dca-cabi/en/station_information.json
 */
const STATUS_URL = 'https://gbfs.lyft.com/gbfs/2.3/dca-cabi/en/station_status.json'

/** GBFS republishes about once a minute, so refetching sooner gets the same file. */
const REFRESH_MS = 60_000

interface GbfsStationStatus {
  station_id: string
  num_bikes_available: number
  num_ebikes_available?: number
  num_docks_available: number
  is_installed: number
  is_renting: number
  is_returning: number
  last_reported: number
}

export interface StationStatus {
  /** Non-electric bikes ready to rent. */
  classic: number
  ebikes: number
  /** Empty docks, for returning a bike. */
  docks: number
  /** False when the station is uninstalled or not renting bikes. */
  renting: boolean
  returning: boolean
  /** When the station last checked in with the system. */
  reported: Date
}

export type BikeshareState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'missing' }
  | { status: 'ok'; station: StationStatus }

// One fetch serves every pool, so switching between pools doesn't re-download
// the whole system's feed.
let cache: { at: number; request: Promise<Map<string, GbfsStationStatus>> } | null = null

function loadStatuses() {
  if (cache && Date.now() - cache.at < REFRESH_MS) return cache.request
  const request = fetch(STATUS_URL)
    .then(r => {
      if (!r.ok) throw new Error(`Bikeshare feed returned ${r.status}`)
      return r.json() as Promise<{ data: { stations: GbfsStationStatus[] } }>
    })
    .then(json => new Map(json.data.stations.map(s => [s.station_id, s])))
  // a failed request shouldn't stick around until the next refresh
  request.catch(() => { if (cache?.request === request) cache = null })
  cache = { at: Date.now(), request }
  return request
}

function toStatus(s: GbfsStationStatus): StationStatus {
  const ebikes = s.num_ebikes_available ?? 0
  return {
    classic: Math.max(0, s.num_bikes_available - ebikes),
    ebikes,
    docks: s.num_docks_available,
    renting: !!s.is_installed && !!s.is_renting,
    returning: !!s.is_installed && !!s.is_returning,
    reported: new Date(s.last_reported * 1000),
  }
}

/** Live status for one station, refreshed every minute while mounted. Pass null to skip. */
export function useBikeshare(stationId: string | null): BikeshareState {
  const [state, setState] = useState<BikeshareState>({ status: 'loading' })

  useEffect(() => {
    if (!stationId) return
    let live = true
    setState({ status: 'loading' })

    const update = () =>
      loadStatuses().then(
        stations => {
          if (!live) return
          const s = stations.get(stationId)
          setState(s ? { status: 'ok', station: toStatus(s) } : { status: 'missing' })
        },
        () => {
          // keep showing the last good numbers if a refresh fails
          if (live) setState(prev => (prev.status === 'ok' ? prev : { status: 'error' }))
        },
      )

    update()
    const timer = setInterval(update, REFRESH_MS)
    return () => { live = false; clearInterval(timer) }
  }, [stationId])

  return state
}
