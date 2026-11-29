"use client"

import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'

// Image galleries (Swiper/lightbox based) stay exactly as they are —
// the hero and every room keep the project's existing Gallery component.
import Gallery from '@/components/gallery/Gallery'
// The persistent interactive map of the property.
import Map_info from '@/components/map_info/map'
import { AMENITY_CATEGORIES } from '@/components/shared/roomAmenityCatalog'
import { formatAddress } from '@/components/shared/addressDisplay'
import styles from './list.module.css'

// Icon geometry copied from the reference design
// /home/kali/Downloads/Weligama_info_page/index.html.
const Icon_bed = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8" />
        <path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" />
        <path d="M12 4v6" />
        <path d="M2 18h20" />
    </svg>
)

const Icon_bath = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 12h18v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z" />
        <path d="M5 12V7a2 2 0 0 1 2-2h2" />
    </svg>
)

const Icon_view = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z" />
        <circle cx="12" cy="12" r="3" />
    </svg>
)

const Icon_floors = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="3" width="16" height="18" rx="1" />
        <path d="M4 9h16" />
        <path d="M4 15h16" />
    </svg>
)

const Icon_heart = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7z" />
    </svg>
)

const Icon_whatsapp = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7.9 20A9 9 0 1 0 4 16.1L2 22z" />
    </svg>
)

const Icon_phone = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
)

const Icon_mail = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m2 7 10 6 10-6" />
    </svg>
)

const Icon_amenity = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="m8 12.5 2.5 2.5L16 9.5" />
    </svg>
)

export default function List() {
    const id_property = useSearchParams() //get params from previous page
    const [asset, setAsset] = useState({})
    const [saved, setSaved] = useState(false)

    useEffect(() => {
        fetch('/api/get_one', {
            method: "POST",
            body: JSON.stringify(id_property.get('id')) // extract id from params
        })
            .then((response) => response.json())
            .then((json) => {
                setAsset(json || {})
            })
    }, []);

    const data = asset || {}

    // Browser tab title — same pattern as the reference design's <title>.
    useEffect(() => {
        document.title = data.name ? `${data.name} | Ceylon Rooms` : 'Ceylon Rooms'
    }, [data.name])

    // Rooms that are not marked as occupied are the ones shown on the page.
    const freeRooms = useMemo(() => {
        const occupied = Array.isArray(data.occupied_rooms) ? data.occupied_rooms : []
        return (Array.isArray(data.rooms) ? data.rooms : [])
            .map((_, index) => index)
            .filter((index) => !occupied.includes(index.toString()))
    }, [data])

    // "What this place offers": every amenity selected on any of the
    // property's rooms, deduplicated and ordered by the shared catalog.
    const amenities = useMemo(() => {
        const ids = new Set()
        freeRooms.forEach((index) => {
            const roomAmenities = data.rooms_info && data.rooms_info[index]
                ? data.rooms_info[index].amenities
                : null
            if (Array.isArray(roomAmenities)) roomAmenities.forEach((id) => ids.add(id))
        })
        return AMENITY_CATEGORIES
            .flatMap((category) => category.items)
            .filter((item) => ids.has(item.id))
            // Same label can exist in two categories (hair dryer: appliances +
            // bathroom) — on the public page it is one amenity, not two.
            .filter((item, index, list) => list.findIndex((other) => other.label === item.label) === index)
    }, [data, freeRooms])

    const address = data.address ? formatAddress(data.address) : ''
    const locationLine = address && address !== 'Address' ? address : ''
    const coords = Array.isArray(data.coordinates) && data.coordinates.length === 2 ? data.coordinates : null

    const whatsappHref = data.phone
        ? `https://api.whatsapp.com/send?phone=${data.phone}&text=${encodeURIComponent(`Hello! I would like to see the ${data.name || 'property'}.`)}`
        : ''
    const osmHref = coords
        ? `https://www.openstreetmap.org/?mlat=${coords[1]}&mlon=${coords[0]}#map=15/${coords[1]}/${coords[0]}`
        : ''

    return (
        <main id="main" className={styles.container}>

            {/* Hero — the existing image gallery (slider) inside the design's frame */}
            <section className={styles.hero} aria-label={`Photos of ${data.name || 'the property'}`}>
                <div className={styles.slider_area}>
                    {data.images
                        ? <Gallery photos={data.images} />
                        : <p className={styles.hero_placeholder}>LOADING...</p>}
                </div>
            </section>

            <div className={styles.title_row}>
                <div>
                    <h1>{data.name}</h1>
                    {locationLine ? <p className={styles.location_line}>{locationLine}</p> : null}
                </div>
                <button
                    className={styles.save_btn}
                    type="button"
                    aria-pressed={saved}
                    onClick={() => setSaved((value) => !value)}
                >
                    <Icon_heart />
                    Save
                </button>
            </div>

            <ul className={styles.facts} aria-label="Key facts">
                {data.bedroom ? (
                    <li><Icon_bed />{data.bedroom} bedroom{data.bedroom === 1 ? '' : 's'}</li>
                ) : null}
                {data.bath ? (
                    <li><Icon_bath />{data.bath} bath</li>
                ) : null}
                {data.view ? (
                    <li><Icon_view />{data.view} view</li>
                ) : null}
                {data.floor ? (
                    <li><Icon_floors />{data.floor} floor{data.floor === 1 ? '' : 's'}</li>
                ) : null}
            </ul>

            <div className={styles.content_grid}>
                <div className={styles.content_col}>

                    <section aria-labelledby="about-title">
                        <h2 className={styles.section_title} id="about-title">About this place</h2>
                        <div className={styles.desc}>
                            <p>{data.description}</p>
                        </div>
                    </section>

                    <section aria-labelledby="amenities-title">
                        <h2 className={styles.section_title} id="amenities-title">What this place offers</h2>
                        {amenities.length > 0 ? (
                            <ul className={styles.amenities_grid}>
                                {amenities.map((item) => (
                                    <li key={item.id}><Icon_amenity />{item.label}</li>
                                ))}
                            </ul>
                        ) : (
                            <p className={styles.muted}>No room amenities have been added for this property yet.</p>
                        )}
                    </section>

                    <section aria-labelledby="sleep-title">
                        <h2 className={styles.section_title} id="sleep-title">Where you sleep</h2>
                        {freeRooms.length > 0 ? freeRooms.map((index) => {
                            const info = data.rooms_info ? data.rooms_info[index] : undefined
                            const beds = info && Array.isArray(info.beds) ? info.beds : []
                            return (
                                <article key={index} className={styles.room_card}>
                                    <h3>Room {index + 1}</h3>
                                    <p className={styles.room_description}>
                                        {info && info.info ? info.info : 'No additional information'}
                                    </p>
                                    {data.rooms[index] ? (
                                        <div className={styles.room_gallery}>
                                            <Gallery photos={data.rooms[index]} />
                                        </div>
                                    ) : null}
                                    {beds.length > 0 ? (
                                        <p className={styles.beds_line}><Icon_bed />{beds.join(', ')}</p>
                                    ) : null}
                                </article>
                            )
                        }) : (
                            <p className={styles.muted}>No rooms are available for this property right now.</p>
                        )}
                    </section>

                    <section aria-labelledby="location-title">
                        <h2 className={styles.section_title} id="location-title">Where you&apos;ll be</h2>
                        {locationLine ? (
                            <div className={styles.desc}>
                                <p>{locationLine}</p>
                            </div>
                        ) : null}
                        <div className={styles.map_card}>
                            <div className={styles.map_frame}>
                                {coords
                                    ? <Map_info coords={coords} />
                                    : <p className={styles.muted}>Location is not available.</p>}
                            </div>
                            {osmHref ? (
                                <a className={styles.map_link} href={osmHref} target="_blank" rel="noopener">
                                    Open in OpenStreetMap
                                </a>
                            ) : null}
                        </div>
                    </section>

                </div>

                <aside className={styles.contact_col} aria-label="Contact the host">
                    <div className={styles.contact_card}>
                        <h2>Contact the host</h2>
                        <p className={styles.card_note}>Check availability and rates directly with the owner.</p>
                        <div className={styles.contact_actions}>
                            {whatsappHref ? (
                                <a className={`${styles.btn} ${styles.btn_primary}`} href={whatsappHref} target="_blank" rel="noopener">
                                    <Icon_whatsapp />
                                    Message on WhatsApp
                                </a>
                            ) : null}
                            {data.phone ? (
                                <a className={`${styles.btn} ${styles.btn_outline}`} href={`tel:${data.phone}`}>
                                    <Icon_phone />
                                    {data.phone}
                                </a>
                            ) : null}
                            {data.mail ? (
                                <a className={`${styles.btn} ${styles.btn_outline}`} href={`mailto:${data.mail}`}>
                                    <Icon_mail />
                                    {data.mail}
                                </a>
                            ) : null}
                        </div>
                    </div>
                </aside>
            </div>

        </main>
    )
}