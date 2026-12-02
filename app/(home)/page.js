"use client"

import { useEffect, useState, useMemo, useRef } from 'react'
import styles from '../page.module.css'

import Map from '@/components/map/map'
import HousesMenu from '@/components/housesMenu/HousesMenu'
import { MapContext } from '../context/MapContext'
import { useCurrency } from '../context/CurrencyContext'
import { useFilter } from '../context/FilterContext'
import { buildAmenityParams, matchesAmenities } from '@/components/amenityFilter/amenityTags'


export default function Home() {

  function updateMarks() {
    // Prevent "Cannot read properties of undefined (reading 'forEach')" error
    if (!Array.isArray(asset)) {
      console.warn('asset is not an array, skipping updateMarks');
      return;
    }
    
    const coords = {
      positions: [],
      currentPoint: ''
    }
    asset.forEach((el) => {
      // Parse coordinates - handles both user-friendly string "lat, lng" AND GeoJSON array [lng, lat] formats
      let coordArr;

      if (typeof el.coordinates === 'string') {
        // User-friendly format from adminEdit.js: "lat, lng"
        coordArr = el.coordinates.split(',').map(x => +x);
      } else if (Array.isArray(el.coordinates)) {
        // GeoJSON array format [lng, lat] - just use as-is for nav positions
        coordArr = el.coordinates;
      } else {
        console.error('Invalid coordinates format:', el._id, typeof el.coordinates, el.coordinates);
        return;
      }

      coords.positions.push(coordArr);
    })
    setNav(coords)
  }
  // Hovering a card only sets a transient highlight — it must never clear the
  // sticky selection made by clicking a marker.
  function handleCardLeave() {
    setHoverId('')
  }

  function handleCardOver(property_id) {
    setHoverId(property_id)
  }

  // Marker click: make the selection sticky AND scroll the house list to it.
  function handleMarkerSelect(property_id) {
    setSelectedId(property_id)
    setHoverId('')
    requestListScroll(property_id)
  }

  // Ask HousesMenu to scroll to `property_id`. The nonce re-triggers the scroll
  // even when the target id is unchanged (plain state would be a no-op), which
  // is what lets the list be pulled back to the selected card after a manual
  // scroll.
  function requestListScroll(property_id) {
    setScrollTo(property_id)
    setScrollNonce((n) => n + 1)
  }

  // Pointer moved from the cards onto the map: drop the transient card hover and
  // bring the list back to the marker-clicked card, even if the user scrolled
  // the list away manually.
  function handleMapEnter() {
    setHoverId('')
    if (selectedId) requestListScroll(selectedId)
  }

  const [asset, setAsset] = useState([])
  const [viewportBounds, setViewportBounds] = useState(null)
  const [nav, setNav] = useState({
    positions: [],
    currentPoint: ''
  })
  // Sticky selection: set by clicking a marker, survives card hover.
  const [selectedId, setSelectedId] = useState('')
  // Transient highlight: set while the pointer is over a house card.
  const [hoverId, setHoverId] = useState('')
  const [popup, setPopup] = useState('')

  const [changePoints, setchangePoints] = useState('')

  const [scrollTo, setScrollTo] = useState('')
  // Increments on every scroll request, so HousesMenu can re-scroll to an
  // already-selected card.
  const [scrollNonce, setScrollNonce] = useState(0)

  const { currency, formatPrice } = useCurrency()
  const { maxPrice, selectedAmenities } = useFilter()

  // Ref to track all loaded property IDs globally — prevents duplicate fetches across viewport changes.
  // Kept as a secondary dedup layer within-batch.
  const loadedIdsRef = useRef(new Set())
  
  // Region-level cache: tracks which bounding box areas have been fetched from DB.
  // Each entry is { west, south, east, north } (in degrees).
  // Before querying the API, we check if any cached region fully contains the requested viewport + padding.
  const cachedRegionsRef = useRef([])

  // Debounce timer for viewport changes — avoids spamming API during rapid panning/zooming
  const viewportTimerRef = useRef(null)
  // AbortController for cancelling in-flight viewport requests
  const currentFetchAbortRef = useRef(null)

  // Mirror of the active filters for fetch functions defined before the
  // effects that use them (avoids stale closures without re-creating fns).
  const maxPriceRef = useRef(maxPrice)
  const selectedAmenitiesRef = useRef(selectedAmenities)

  /**
   * Check if a given bounding box is fully covered by any cached region.
   */
  function isRegionCached(west, south, east, north) {
    for (const region of cachedRegionsRef.current) {
      if (region.west <= west && 
          region.south <= south && 
          region.east >= east && 
          region.north >= north) {
        return true;
      }
    }
    return false;
  }

  /**
   * Add a new cached region, merging it with overlapping regions to keep the array compact.
   * Also removes regions that are fully contained within larger ones.
   */
  function cacheRegion(west, south, east, north) {
    const newRegions = [...cachedRegionsRef.current];

    // Try to merge with an existing overlapping region
    let merged = false;
    for (let i = 0; i < newRegions.length; i++) {
      const r = newRegions[i];
      if (!(r.east < west || r.west > east || r.north < south || r.south > north)) {
        // Overlaps — expand to cover both
        newRegions[i] = {
          west: Math.min(r.west, west),
          south: Math.min(r.south, south),
          east: Math.max(r.east, east),
          north: Math.max(r.north, north)
        };
        merged = true;
        break;
      }
    }

    if (!merged) {
      newRegions.push({ west, south, east, north });
    }

    // Clean up: remove regions fully contained within others to keep array small
    const cleaned = [];
    for (let i = 0; i < newRegions.length; i++) {
      let dominated = false;
      for (let j = 0; j < newRegions.length; j++) {
        if (i !== j) {
          const other = newRegions[j];
          if (other.west <= newRegions[i].west && 
              other.south <= newRegions[i].south && 
              other.east >= newRegions[i].east && 
              other.north >= newRegions[i].north) {
            dominated = true;
            break;
          }
        }
      }
      if (!dominated) cleaned.push(newRegions[i]);
    }

    // Cap at most recent N regions to prevent unbounded growth
    if (cleaned.length > 100) {
      cachedRegionsRef.current = cleaned.slice(-100);
    } else {
      cachedRegionsRef.current = cleaned;
    }
  }

  // Memoized value context
  const contextValue = useMemo(() => ({
    scrollTo,
    scrollNonce,
    setScrollTo,
    viewportBounds
  }), [scrollTo, scrollNonce, viewportBounds]);



  const scrollToElement = (id) => {
    requestListScroll(id);
  };

  function handleViewportReady(bounds) {
    setViewportBounds({
      west: bounds.getWest(),
      east: bounds.getEast(),
      south: bounds.getSouth(),
      north: bounds.getNorth()
    });

    // Only fetch if this viewport area hasn't been cached yet.
    // Dynamic padding scales with viewport size — prevents markers from appearing/disappearing at edges.
    // At zoom 3 (whole country) padding is large; at zoom 16 it's tiny but sufficient.
    const latRange = bounds.getNorth() - bounds.getSouth();
    const lngRange = bounds.getEast() - bounds.getWest();
    const PADDING_LAT = latRange * 0.1;
    const PADDING_LNG = lngRange * 0.1;
    const paddedWest = bounds.getWest() - PADDING_LNG;
    const paddedSouth = bounds.getSouth() - PADDING_LAT;
    const paddedEast = bounds.getEast() + PADDING_LNG;
    const paddedNorth = bounds.getNorth() + PADDING_LAT;

    if (!isRegionCached(paddedWest, paddedSouth, paddedEast, paddedNorth)) {
      debouncedViewportFetch({ west: bounds.getWest(), east: bounds.getEast(), south: bounds.getSouth(), north: bounds.getNorth() }, false);
    }
  }

  /**
   * Fetch markers within a bounding box, paginating through all pages.
   * Deduplicates against loadedIdsRef and caches the region so future queries
   * that overlap don't re-fetch from DB.
   */
  async function fetchWithinBounds(bounds, abortSignal) {
    let page = 1;
    const limit = 50;
    const allNewItems = [];

    // Active filters at the moment of the fetch (refs avoid stale closures).
    const amenityParams = buildAmenityParams(selectedAmenitiesRef.current);
    const amenityQuery = Object.entries(amenityParams)
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');

    while (true) {
      if (abortSignal?.aborted) break;

      const url = `/api?page=${page}&limit=${limit}` +
        `&minLng=${bounds.west}` +
        `&maxLng=${bounds.east}` +
        `&minLat=${bounds.south}` +
        `&maxLat=${bounds.north}` +
        `&maxPrice=${maxPriceRef.current}` +
        (amenityQuery ? `&${amenityQuery}` : '');

      try {
        const response = await fetch(url, { signal: abortSignal });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        const json = await response.json();
        const items = Array.isArray(json) ? json : (Array.isArray(json?.data) ? json.data : []);

        let pageNewItems = [];
        for (const item of items) {
          if (!loadedIdsRef.current.has(item._id)) {
            loadedIdsRef.current.add(item._id);
            pageNewItems.push(item);
          }
        }
        allNewItems.push(...pageNewItems);

        // Termination: API returns fewer items than requested (or zero)
        if (items.length === 0 || items.length < limit) break;
        page++;
      } catch (error) {
        if (error.name === 'AbortError') return;
        console.error('Bounding-box fetch error:', error);
        break;
      }
    }

    // Cache this region so future overlapping queries skip the DB
    cacheRegion(bounds.west, bounds.south, bounds.east, bounds.north);

    // ONE setAsset call after the loop.
    // Dedupe against existing asset by _id: filter changes clear loadedIdsRef
    // (force=true), so a re-fetch of the same viewport would otherwise
    // re-append a full copy of already-loaded properties and duplicate
    // markers on the map.
    if (allNewItems.length > 0) {
      console.log(`[BBQ] Loaded ${allNewItems.length} new items for viewport (${bounds.west.toFixed(2)},${bounds.south.toFixed(2)})-(${bounds.east.toFixed(2)},${bounds.north.toFixed(2)}), total cached:`, loadedIdsRef.current.size);
      setAsset(prev => {
        const have = new Set(prev.map(p => p._id));
        const fresh = allNewItems.filter(i => !have.has(i._id));
        return fresh.length ? prev.concat(fresh) : prev;
      });
    }
  }

  /**
   * Debounced viewport-change handler.
   * Waits for the user to stop panning/zooming before triggering API fetches.
   * `force` = true: a filter changed, so drop loaded IDs + region caches first —
   * otherwise the cache check would skip re-fetching with the new params.
   */
  function debouncedViewportFetch(bounds, force = false) {
    // Cancel any in-flight request from a previous viewport state
    if (currentFetchAbortRef.current) {
      currentFetchAbortRef.current.abort();
    }
    const abortController = new AbortController();
    currentFetchAbortRef.current = abortController;

    if (force) {
      loadedIdsRef.current.clear();
      cachedRegionsRef.current = [];
    }

    if (viewportTimerRef.current) clearTimeout(viewportTimerRef.current);
    viewportTimerRef.current = setTimeout(() => {
      fetchWithinBounds(bounds, abortController.signal).catch((err) => {
        if (!abortSignalIsAborted(err)) console.error('Viewport fetch error:', err);
      });
    }, 500);

    function abortSignalIsAborted(error) {
      return error && error.name === 'AbortError';
    }

    return () => {
      clearTimeout(viewportTimerRef.current);
      abortController.abort();
    };
  }

  useEffect(() => {
    updateMarks()
  }, [asset]);

  // When a filter widens (max price raised or amenities removed), the previous
  // fetch was narrower — re-fetch the current viewport so newly-eligible
  // properties load. Narrowing needs no fetch: the client-side gates on `marks`
  // handle it instantly. On ANY change we also clear loadedIdsRef +
  // cachedRegionsRef (via force=true), otherwise the region cache would make
  // the re-fetch a no-op.
  useEffect(() => {
    const prevPrice = maxPriceRef.current
    const prevAmenities = selectedAmenitiesRef.current
    maxPriceRef.current = maxPrice
    selectedAmenitiesRef.current = selectedAmenities

    const priceWidened = maxPrice > prevPrice
    // Refetch when ANY previously-selected amenity was removed — the previous
    // server fetch was narrower than the current one, so newly-eligible
    // properties must be fetched. Pure additions need no fetch: the client-side
    // gates hide non-matching markers instantly, and everything matching a
    // stricter filter was already fetched under the looser one.
    // (Length comparison alone misses whole-list swaps from the detailed
    // filter modal's Apply, e.g. [ac] -> [parking].)
    const amenitiesRemoved = prevAmenities.some((id) => !selectedAmenities.includes(id))
    if (prevPrice === maxPrice && !priceWidened && !amenitiesRemoved) {
      // First run (or no change) — nothing to do.
      return
    }
    const bounds = viewportBounds
      ? viewportBounds
      : { west: 80.0, east: 81.0, south: 5.8, north: 6.1 } // fallback: Weligama area (initial view)
    debouncedViewportFetch(bounds, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [maxPrice, selectedAmenities]);

  // Memoize coordinate parsing so the prop reference stays stable when asset hasn't changed.
  // The price + amenities gates live here (client-side) so toggling filters works
  // instantly on already-loaded markers, and it also trims the GeoJSON sent to the
  // map. Widening a filter re-fetches (see the refetch effect above), so the map
  // and sidebar always stay in sync.
  const marks = useMemo(() => {
    return Array.isArray(asset) 
      ? asset
        .filter((prop) => Number(prop.price) <= maxPrice && matchesAmenities(prop, selectedAmenities))
        .map((prop, index) => {
          // Parse coordinates - handles both user-friendly string "lat, lng" AND GeoJSON array [lng, lat] formats
          let geoCoord;
          if (typeof prop.coordinates === 'string') {
            // DB stores "lat, lng", convert to [lng, lat] for MapTiler
            const parts = prop.coordinates.split(',').map(x => +x);
            // Reverse: [lat, lng] -> [lng, lat]
            geoCoord = [parts[1], parts[0]];
          } else if (Array.isArray(prop.coordinates)) {
            // Already a GeoJSON array [lng, lat] or need to reverse [lat, lng]
            // Check if it looks like [lat, lng] by checking magnitude: Weligama lat ~6-10, lng ~80-81
            if (Math.abs(prop.coordinates[0]) < 20) {
              // Likely [lat, lng], reverse to [lng, lat]
              geoCoord = [prop.coordinates[1], prop.coordinates[0]];
            } else {
              // Already in correct order
              geoCoord = [...prop.coordinates];
            }
          }

          return {
            "type": "Feature",
            "properties": {
              "@id": prop._id,
              "home_id": prop._id,
              "price": prop.price ?? 0,
              "display_price": formatPrice(prop.price ?? 0)
            },
            "id": prop._id,
            "geometry": {
              "type": "Point",
              "coordinates": geoCoord || [80.430288, 5.971817] // default Weligama if parse fails
            }
          }
        })
      : []
  }, [asset, currency, formatPrice, maxPrice, selectedAmenities]);

  const hverrStyle = {
    color: 'blue',
    backgroundColor: 'lightgray',
  };


  return (
    <main className={styles.main}>

      <MapContext.Provider value={contextValue}>

        <div className={styles.left_block}>
          {/* {card ? card : NULL} */}
          {changePoints && typeof changePoints === 'object' ? (
            <HousesMenu 
              cards={changePoints} 
              activeId={hoverId || selectedId}
              handleOver={handleCardOver} 
              handleLeave={handleCardLeave}
            />
          ) : <div className={styles.loader} />}
        </div>
        <div className={styles.right_block}>
          <div className={styles.map_place}>
            <div className={styles.block} onMouseEnter={handleMapEnter}>
              <Map onMarkerSelect={handleMarkerSelect} setchangePoints={setchangePoints} centerZoom={nav.currentPoint} coords={marks} pointId={hoverId || selectedId} scroll_to={scrollToElement} html_popup={popup} onViewportReady={handleViewportReady} />
            </div>

          </div>
        </div>

      </MapContext.Provider>
    </main>
  )
}
