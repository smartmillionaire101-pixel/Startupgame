/**
 * The note every player gets in their inbox when a release changes how the
 * game plays. Bump `id` for each new note; the engine sends each id once.
 *
 * Logging a note is also a switch (see the engine's releases.ts): this one
 * turns on founder exits (selling your company to fictional strategic
 * buyers, conglomerates and private equity, with inbound offers and
 * negotiation; companies you acquire stay subsidiaries you run and can merge;
 * money put in without shares is a founder loan the company repays, from the
 * bank, a round or a sale; fair founder secondaries with a cap by stage; and
 * rebalanced, explained round valuations) and, being later, branches you can run (a branch's own customers, its local
 * marketing budget and staff, leads from its city in Sales, pitching its
 * businesses in person, and "Sell in a second city" counting customers
 * there) and, being later, what customers need the product to do (a lead
 * who buys on fit names one or two roadmap features, discovery shows which
 * you have, a deal lost on fit names what is missing, and shipping it wins
 * the deal back) and, being later, customers you can see (signed customers pay every month end and
 * count in that month's revenue, one customer count everywhere, the
 * Customers view, waking a hibernating company) and, being later, round
 * 7's gameplay (leads that fit the industry, lost deals with their real reason, one customer count, hires that do their job, investor pitch meetings, resting at home, one van per
 * order and quiz tables across the city) and, being
 * later, the game-feedback round (a 30-day banking licence review, a
 * bigger quiz bank, tasks at work, named hotels, outfits by role and the Suit
 * Shop, errands in every building, events by role, the banker's reputation,
 * the stock market's analysis and the founder and investor guides) and,
 * being later, shopping online and the catalogue (a Shop app on the phone,
 * every shop's things with pictures, options and prices, delivery with a fee
 * and a wait) and walls and dividers for your home, the banker
 * update (negotiating with shareholders, the licence process at the Central
 * Bank, the banker's first session and journey), more games (a bowling
 * alley, a skydive centre and a heliport in every city), realistic first
 * funds (a suggested Fund I size, first-time-manager LPs, the anchor effect
 * and rolling closes), city places (named buildings, members' doors and
 * government appointments), investor deal flow (founders pitch investors at
 * events, investors talk strategy, LPs judge a fund's strategy), the
 * investor career, the jobs rework, Phase 3 life bars and Phase 5 life
 * events, Founder Journey 5 (exits) and 4a (decision events and visible
 * rivals) for new worlds.
 */
import { FOUNDER_EXITS_NOTE } from '@runway/engine';

export const RELEASE_NOTE = {
  id: FOUNDER_EXITS_NOTE,
  text:
    'Update from your feedback: you can sell your company, run what you buy, get your loan back ' +
    'and cash out some shares. Company → Sell puts your company up for sale: strategic buyers, ' +
    'big groups and private equity bid on its numbers, you can counter or walk away, and the ' +
    'payout card shows what you get after investors’ preferences. Strong companies also get ' +
    'offers out of the blue (a phone alert). A company you acquire now stays yours to run: pick ' +
    'it at the top of Company, or merge it in. Money you put in without shares is now a founder ' +
    'loan: Money → Finance shows what the company owes you and “Repay me”, and a round or a sale ' +
    'repays it too. Secondaries price off your last round with a small, explained discount, and ' +
    'from Series A you can sell up to 30% of your shares a year. Round valuations now weigh ' +
    'growth, your last round and comparable companies, and Money → Raise shows why your ' +
    'valuation is what it is and what would raise it. Refresh to get it; your game is saved.',
} as const;
