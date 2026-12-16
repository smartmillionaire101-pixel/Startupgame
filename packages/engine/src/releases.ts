/**
 * Release notes that switch game behaviour on (docs/adr/0001: replay safety).
 *
 * A switch is the logged `system.announce` of its note, never the clock: a
 * command log replays every command before the note exactly as it first ran,
 * and every command after it with the new behaviour.
 *
 * A brand-new world logs only the newest note, so each switch is also on
 * when any later note is in the log (RELEASES is in release order).
 */
import type { World } from './types.js';

/**
 * Founder Journey 4a: decision events and visible rivals. Worlds that never
 * logged this note (every world before this release, and engine test worlds
 * that don't announce it) settle exactly as before.
 */
export const JOURNEY_EVENTS_NOTE = 'release-2026-10-15-journey-events';

/**
 * Founder Journey 5: exits and the capital allocator. New commands only
 * change worlds they're issued in; this note switches on what changes
 * existing play: an exit (sold company) is counted as realised wealth.
 */
export const EXITS_NOTE = 'release-2026-10-16-exits';

/**
 * Phase 3: life bars (lifebars.ts). Health and stress join energy, and
 * happiness is read from fun and social. Walking costs hours and energy
 * (`city.walk`), rides cost a little time, everyday acts move the bars, the
 * bars settle each month, and how you feel nudges sales and pitch odds.
 * Phase 5 life events ship under the same note (lifeevents.ts): choice cards
 * for every player, drawn at settlement and answered with `event.choose`.
 * Worlds without this note play exactly as before (`city.walk` is unknown).
 */
export const LIFE_BARS_NOTE = 'release-2026-10-17-life-bars';

/**
 * The jobs rework (work.ts): professional employers in every city (a bank, an
 * investment firm, a tech company, an engineering firm, a consultancy, a law
 * firm and a hospital), each with a career ladder you apply for, are
 * interviewed for in person and are hired or turned down with a reason.
 * Experience per field, promotion and payroll pay. Worlds without this note
 * play exactly as before (the employers never open; `job.apply` is refused;
 * part-time jobs pay as they always did).
 */
export const JOBS_NOTE = 'release-2026-10-19-jobs';

/**
 * The investor career (investor blueprint): the career ladder and its
 * invitations, the angel ceiling (a cheque cap and a lead for Series A and
 * later), the investor first session, monthly marks, and the settlement work
 * of syndicates, LP funds, the exchange and firms. New commands only change
 * worlds they're issued in; this note switches on what changes existing play.
 * The bigger mall ships with it too (data/mall.ts: ten more shops and their
 * things, sold by `mall.buy` only once this note is logged) and shopping
 * with a friend (malltrips.ts).
 */
export const INVESTOR_NOTE = 'release-2026-10-20-investor-career';

/**
 * Investor deal flow (dealflow.ts, lpreview.ts): founders pitch investors at
 * tech events, hosted events and hangouts (each pitch joins the pipeline),
 * AI investors talk strategy and refer deals (lessons learned, skill and LP
 * credibility), and LP pitches are judged on the fund's strategy (size,
 * cheque, companies, reserves, ownership, terms) and its track record, with
 * questions, reasons and commitment sizes. Worlds without this note play
 * exactly as before.
 */
export const DEALFLOW_NOTE = 'release-2026-10-23-investor-dealflow';

/**
 * City places (places.ts, data/places.ts): each city's prominent buildings
 * as named places with a purpose. Government offices see residents by
 * appointment (`place.book`, then go in at the booked time), members' places
 * open by player type, and inside each one there is something to do
 * (`place.use`). Worlds without this note play exactly as before (both
 * commands are unknown and the views list no places).
 */
export const PLACES_NOTE = 'release-2026-10-23-city-places';

/**
 * More games (games.ts, bowling.ts): a bowling alley, a skydive centre and a
 * heliport open in every city; ten-pin bowling in a play room (solo, against
 * AI or other players, the engine rolling every ball), and skydives and
 * helicopter tours to book. Worlds without this note play exactly as before
 * (the venues never open; bowling rooms and `games.*` are refused).
 */
export const MORE_GAMES_NOTE = 'release-2026-10-23-more-games';

/**
 * Bankers (banks.ts, bankers.ts): negotiating with shareholders, the licence
 * process (fit-and-proper interview, business plan, key hires, systems and a
 * branch), advisory work, conversations at banks and institutions, and the
 * banker tutorial and journey. Worlds without this note play exactly as before.
 */
export const BANKERS_NOTE = 'release-2026-10-24-bankers';

/**
 * Shopping online and the catalogue (catalog.ts, data/catalog.ts): every
 * shop's things in one catalogue with pictures, options (a finish, a fabric,
 * a warranty, a brand, a paint …) each priced in the engine's data, and a
 * Shop app that orders them online for delivery to your home (a delivery
 * fee and a wait; in person stays instant and free, and trying clothes on
 * or shopping with a friend stays an in-person thing). Walls and dividers
 * to split your home into rooms (`home.wall.*`), and room names
 * (`home.room.label`). Worlds without this note play exactly as before
 * (options, delivery and the wall commands are refused).
 */
export const SHOP_NOTE = 'release-2026-10-25-online-shop';

/**
 * The game-feedback round (fix-game-feedback): changes to existing play from
 * the players' feedback. A banking licence review takes 30 days and one month
 * end instead of 60 days and two. Worlds without this note play exactly as
 * before.
 */
export const FEEDBACK_NOTE = 'release-2026-10-25-game-feedback';

/**
 * Round 7 gameplay (sales and the team): leads are the kinds of business an
 * industry really sells to, a lost deal names the one real reason (luck only
 * when it was luck), budget and timing losses come back on a date, every
 * customer counts the same everywhere, and hires do their job (a salesperson
 * brings leads from their sector, runs discovery and lifts the chance; a
 * technical co-founder lifts demos; a business co-founder brings warmer leads,
 * a better pitch and introductions to investors who fit your round, who then
 * meet you more readily and start warmer; everyone gets better with the
 * months). Worlds without
 * this note play exactly as before.
 */
export const GAMEPLAY_NOTE = 'release-2026-10-28-gameplay';

/**
 * Customers you can see (round 3 player feedback: "six paying customers but
 * their monies are not counted, and I can't see how to track my customers").
 * A customer signed in the Sales pipeline pays its agreed monthly price at
 * every month end, straight into the company account, and counts in that
 * month's revenue (before: invoiced on 30–90 day terms with a bad-debt cut,
 * so a new customer's money showed up in revenue months later, if at all).
 * A first payment taken up front covers its month (no second bill), a signed
 * customer pays at least once before they can leave, and every count of
 * customers (an investor's pass reason, the month's story, customers kept)
 * is the one total the Customers view shows. Worlds without this note play
 * exactly as before.
 */
export const CUSTOMERS_NOTE = 'release-2026-11-21-customers';

/**
 * What a customer needs your product to do (round 4 player feedback: "Needs:
 * a product that fits how they work" is too vague; "it will be good to know
 * what they need my product to do"). A new lead who buys on fit wants one or
 * two named roadmap features (seeded per lead), discovery tells you which,
 * and the deal's product fit counts how many of them you have shipped: build
 * the missing one and a new demo or "Try again" stands a real chance. Worlds
 * without this note play exactly as before.
 */
export const DEAL_NEEDS_NOTE = 'release-2026-11-21-deal-needs';

/**
 * Branches you can run (round 4 player feedback, a London founder at Series
 * A: "I just opened my second branch but can't see anything on how to get
 * customers there or manage it in any way"). A branch has its own customers
 * (walk-ins, its local marketing budget, its staff), set and paid through the
 * ledger every month; branch staff (a local sales rep, a manager) are hired
 * and let go; Sales works leads from a branch's city (tagged with the city)
 * and a founder in that city pitches its businesses in person. Branch
 * customers count in the one customer total, and "Sell in a second city"
 * needs customers there, not only an open door. Worlds without this note
 * play exactly as before (the new commands are unknown and branches trade
 * on their old takings).
 */
export const BRANCHES_NOTE = 'release-2026-11-22-branches';

/**
 * Founder exits (round 7 player feedback from a London founder at Series A:
 * "I want to sell my business, there's no way to do so", "when I acquire a
 * company I don't see it", "the company owes me money that I loaned it",
 * "I was hoping I could sell some secondaries … and valuation sucks").
 * Round valuations blend revenue multiples with the stage's comparables and
 * hold up against the last round when the company is growing; a founder can
 * put the company up for sale and take bids from fictional strategic buyers,
 * conglomerates and private equity (inbound offers too), negotiate and close;
 * a company you acquire stays a subsidiary you run (merge it in when you
 * choose); money put into the company without shares is a founder loan the
 * company repays (from the bank, a round or an exit); founder secondaries
 * price off the last round at an explained momentum discount with a cap by
 * stage. Worlds without this note play exactly as before.
 */
export const FOUNDER_EXITS_NOTE = 'release-2026-12-03-founder-exits';

/**
 * Market liquidity (player feedback: "the stock market must have liquidity.
 * AI people should be able to buy shares to avoid companies losing money").
 * AI market makers and investors quote a bid and an ask around a fair value
 * from fundamentals, with depth by company size; orders walk the book with
 * explained price impact, big sales fill in tranches (the rest at month
 * ends), prices mean-revert toward fair value, index money and buybacks
 * support good companies (liquidity.ts). Worlds without this note trade as
 * before.
 */
export const LIQUIDITY_NOTE = 'release-2026-12-03-market-liquidity';

/**
 * Designer luxury (player feedback on the interior designer's "No expense
 * spared": "so a founder can never afford it? ... That isn't good enough",
 * "this does not look luxurious enough"). The designer fits every plan to
 * the cash you have (fee included), or draws up the full budget on
 * instalments (a deposit now, the rest monthly as store credit through the
 * personal-loan book); the catalogue gains a fourth furniture tier
 * (Designer: velvet, marble, brass, chandeliers) with its own finishes;
 * richer floors and walls (herringbone, veined marble, wood panelling, jewel
 * paints); more decor at the top budgets; and a nudge to a bigger home when
 * the budget outgrows yours. Worlds without this note play exactly as before
 * (the designer plans to its old caps, tier 4 and the new finishes aren't
 * sold).
 */
export const DESIGNER_LUXURY_NOTE = 'release-2026-12-07-designer-luxury';

/**
 * Feedback round 8 (player voice note: "it's saying that shares of the
 * company will not start trading till 442 months ... One or two months, I
 * understand"). After a listing, founders and players are locked up for one
 * month instead of six (lock-ups already set are cut to a month after the
 * listing), and every screen says how long is left rather than a month number.
 */
export const ROUND8_NOTE = 'release-2026-12-09-feedback-round8';

/**
 * Feedback round 9 (a player: "company valuation is £109m but in the market
 * it's showing £50m ... the mathematics did not carry over to the market",
 * and "it says I should sell in the market tab but it doesn't allow").
 * A listed company's fair price starts from its listing value, which fades
 * as its own sales and profit take over, instead of dropping to them at the
 * first month end. Insiders' quiet period is the last tenth of a month
 * instead of the last quarter, and says when trading opens again.
 */
export const ROUND9_NOTE = 'release-2026-12-15-feedback-round9';

/**
 * Feedback round 10 (the same player, after round 9: "it is meant to be that
 * I have raised and been valued privately at £109m, then obviously at public
 * I should be valued higher, unless my sales reduce"). A player's listed
 * company is worth its listing value scaled by its sales since the listing,
 * with no fade; companies already listed are repriced when the note lands,
 * and every screen shows that one value.
 */
export const ROUND10_NOTE = 'release-2026-12-16-feedback-round10';

/** Every behaviour-switching note, oldest first. */
export const RELEASES = [
  JOURNEY_EVENTS_NOTE,
  EXITS_NOTE,
  LIFE_BARS_NOTE,
  JOBS_NOTE,
  INVESTOR_NOTE,
  DEALFLOW_NOTE,
  PLACES_NOTE,
  MORE_GAMES_NOTE,
  BANKERS_NOTE,
  SHOP_NOTE,
  FEEDBACK_NOTE,
  GAMEPLAY_NOTE,
  CUSTOMERS_NOTE,
  DEAL_NEEDS_NOTE,
  BRANCHES_NOTE,
  FOUNDER_EXITS_NOTE,
  LIQUIDITY_NOTE,
  DESIGNER_LUXURY_NOTE,
  ROUND8_NOTE,
  ROUND9_NOTE,
  ROUND10_NOTE,
] as const;

/** Is `note` (or any later release note) in this world's log? */
function releaseOn(w: World, note: (typeof RELEASES)[number]): boolean {
  const notes = w.announcements ?? [];
  return RELEASES.slice(RELEASES.indexOf(note)).some((n) => notes.includes(n));
}

export const journeyEventsOn = (w: World): boolean => releaseOn(w, JOURNEY_EVENTS_NOTE);
export const exitsOn = (w: World): boolean => releaseOn(w, EXITS_NOTE);
export const lifeBarsOn = (w: World): boolean => releaseOn(w, LIFE_BARS_NOTE);
export const jobsOn = (w: World): boolean => releaseOn(w, JOBS_NOTE);
export const investorOn = (w: World): boolean => releaseOn(w, INVESTOR_NOTE);
export const dealflowOn = (w: World): boolean => releaseOn(w, DEALFLOW_NOTE);
export const placesOn = (w: World): boolean => releaseOn(w, PLACES_NOTE);
export const moreGamesOn = (w: World): boolean => releaseOn(w, MORE_GAMES_NOTE);
export const bankersOn = (w: World): boolean => releaseOn(w, BANKERS_NOTE);
export const shopOn = (w: World): boolean => releaseOn(w, SHOP_NOTE);
export const feedbackOn = (w: World): boolean => releaseOn(w, FEEDBACK_NOTE);
export const gameplayOn = (w: World): boolean => releaseOn(w, GAMEPLAY_NOTE);
export const customersOn = (w: World): boolean => releaseOn(w, CUSTOMERS_NOTE);
export const dealNeedsOn = (w: World): boolean => releaseOn(w, DEAL_NEEDS_NOTE);
export const branchesOn = (w: World): boolean => releaseOn(w, BRANCHES_NOTE);
export const founderExitsOn = (w: World): boolean => releaseOn(w, FOUNDER_EXITS_NOTE);
export const liquidityOn = (w: World): boolean => releaseOn(w, LIQUIDITY_NOTE);
export const designerLuxuryOn = (w: World): boolean => releaseOn(w, DESIGNER_LUXURY_NOTE);
export const round8On = (w: World): boolean => releaseOn(w, ROUND8_NOTE);
export const round9On = (w: World): boolean => releaseOn(w, ROUND9_NOTE);
export const round10On = (w: World): boolean => releaseOn(w, ROUND10_NOTE);
