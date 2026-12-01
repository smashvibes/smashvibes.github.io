/**
 * Events — private and corporate badminton days Smash Vibes has hosted.
 *
 * /events/ lists them, newest first; each one gets a single page at /events/<slug>/ with
 * three photo sections: the team, the fun and games, and the winners.
 *
 * To add an event:
 *   1. npm run event:import -- <slug> "<photo folder>" --name <file-name stem>
 *        --team IMG_1,IMG_2 --winners IMG_3
 *      (writes public/events/<slug>/ and src/data/events/<slug>.json; the photos are
 *      named and sorted into sections there, see scripts/import-event.mjs)
 *   2. import that JSON below and add an entry to `eventCopy`.
 */
import { WHATSAPP_CHAT } from './site';
import sggc2026 from './events/sggc-2026.json';

export interface EventPhoto {
  /** File name without extension, e.g. sggc-corporate-badminton-event-team-01. */
  id: string;
  section: string;
  width: number;
  height: number;
}

interface EventCopy {
  slug: string;
  /** Short name of the company or group, used in alt text and file names. */
  host: string;
  title: string;
  /** ISO date, for sorting and <time>. */
  date: string;
  dateLabel: string;
  venue: string;
  /** One line for the list card, meta description and link previews. Keep under 160. */
  summary: string;
  lede: string;
  photos: EventPhoto[];
  team: { title: string; body: string };
  games: { title: string; body: string };
  winners: { title: string; body: string };
}

const eventCopy: EventCopy[] = [
  {
    slug: 'sggc-2026',
    host: 'SGGC',
    title: 'SGGC Badminton Day',
    date: '2026-11-20',
    dateLabel: '20 November 2026',
    venue: 'SBH VIP Hall @ Sims',
    summary:
      'The SGGC team took over the courts at SBH VIP Hall @ Sims for an afternoon of doubles, friendly rivalry and a giant shuttlecock trophy.',
    lede: 'One afternoon, four courts and a whole office on the same side of the net. SGGC brought colleagues and family down to SBH VIP Hall @ Sims for a day of doubles, laughs and one very large shuttlecock.',
    photos: sggc2026.photos,
    team: {
      title: 'The Team',
      body: 'Colleagues, partners and a few future champions. Everyone who turned up, racket in hand.',
    },
    games: {
      title: 'Fun & Games',
      body: 'Mixed doubles, big smashes, bigger misses and plenty of cheering from the sofa. Tap a photo to see it full size and save it.',
    },
    winners: {
      title: 'The Winners',
      body: 'Bragging rights until next time, and the giant shuttlecock to prove it. Congratulations to the champions of the day.',
    },
  },
];

const inSection = (photos: EventPhoto[], section: string) => photos.filter((p) => p.section === section);

export const events = eventCopy
  .map((e) => {
    const team = inSection(e.photos, 'team');
    return {
      ...e,
      /** Photo on the list card: the first team photo, as og.jpg is. */
      cover: team[0] ?? e.photos[0],
      team: { ...e.team, photos: team },
      games: { ...e.games, photos: inSection(e.photos, 'games') },
      winners: { ...e.winners, photos: inSection(e.photos, 'winners') },
    };
  })
  .sort((a, b) => b.date.localeCompare(a.date));

export type EventEntry = (typeof events)[number];

export const EVENTS_HREF = '/events/';

export const eventsPage = {
  eyebrow: 'Events',
  title: 'Events by Smash Vibes',
  /** 138 characters. Doubles as the meta description. */
  lede: 'Company badminton days, team bonding sessions and private games, hosted by Smash Vibes in Singapore. Here is how the last ones went.',
  viewLabel: 'View event',
};

/** Closing band on both pages: the one thing a visitor from another company wants next. */
export const eventsCta = {
  eyebrow: 'Your team next?',
  title: 'Plan a Badminton Day with Us',
  lede: 'We book the courts, bring the shuttles, run the games and keep score. You bring the team.',
  label: 'Chat with Us',
  href: WHATSAPP_CHAT,
};

/** The event page and its image files share one path: /events/<slug>/. */
export const eventHref = (slug: string) => `${EVENTS_HREF}${slug}/`;
export const eventPhotoSrc = (slug: string, id: string) => `${EVENTS_HREF}${slug}/${id}.jpg`;
export const eventMediumSrc = (slug: string, id: string) => `${EVENTS_HREF}${slug}/${id}-md.webp`;
export const eventThumbSrc = (slug: string, id: string) => `${EVENTS_HREF}${slug}/${id}-thumb.webp`;
export const eventOgImage = (slug: string) => `${EVENTS_HREF}${slug}/og.jpg`;
