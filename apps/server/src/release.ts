/**
 * The note every player gets in their inbox when a release changes how the
 * game plays. Bump `id` for each new note; the engine sends each id once.
 *
 * Logging a note is also a switch (see the engine's releases.ts): this one
 * turns on round 10 (a listed company is worth its listing value moved with
 * its sales since, players' listings below it are repriced, one value on every
 * screen, and takeover bids for listed companies) and, being later, round 9 (a listing keeps its value: the market's fair price fades
 * from the listing value instead of dropping at the first month end, and the
 * insiders' quiet period is the last tenth of a month and says when it ends)
 * and, being later, round 8 (a one-month lock-up after a listing, lock-ups already
 * set cut to a month, and screens that say how long is left) and, being
 * later, designer luxury (the interior designer fits every plan to your
 * cash or draws up the full budget on instalments, a Designer tier of
 * furniture, richer floors and walls, more decor, and a nudge to a bigger
 * home) and, being later, market liquidity (AI market makers and investors quote a bid and
 * an ask around fair value, orders walk the book with the impact shown
 * first, big sales fill in tranches, prices mean-revert to fair value, index
 * money and buybacks support good companies) and, being later, founder exits
 * (selling your company to fictional strategic buyers, conglomerates and
 * private equity, with inbound offers and negotiation; companies you acquire
 * stay subsidiaries you run and can merge; money put in without shares is a
 * founder loan the company repays, from the bank, a round or a sale; fair
 * founder secondaries with a cap by stage; and rebalanced, explained round
 * valuations) and, being later, branches you can run (a branch's own customers, its local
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
import { ROUND10_NOTE } from '@runway/engine';

export const RELEASE_NOTE = {
  id: ROUND10_NOTE,
  text:
    'Update from your feedback. A listed company is now worth its value at listing, moved with ' +
    'its sales since: if your sales have grown, so has its share price, and if they fall, it ' +
    'falls. If your company is already listed and trades below that, it has been repriced. ' +
    'Every screen shows this one value, and conglomerates and other buyers can now bid to take ' +
    'over a listed company: see Company, Sell. Refresh to get it; your game is saved.',
} as const;
