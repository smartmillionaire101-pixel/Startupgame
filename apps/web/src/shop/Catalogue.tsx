/**
 * The catalogue (player feedback: "a catalogue so I can actually see the
 * items to make a decision: different options and pricing on each item"):
 * the Shop app's online store and every shop's "Browse the catalogue".
 *
 * A grid of pictures with prices, filtered by category and sorted by price;
 * tap one for its page: a bigger picture, its variants (a quality tier, a
 * size, a length) and options (a finish, a fabric, a warranty, a paint …),
 * each with its own price, worked out by the engine's own sum. In a shop you
 * buy it there and then (free, at once); online you go on to the checkout:
 * standard or express delivery, its fee and wait, and the total.
 */
import { useMemo, useState } from 'react';
import {
  GENDER_PARTS,
  TOP_COLOURS,
  WALLS,
  type CatalogCategory,
  type ChosenOptions,
  type DeliverySpeed,
} from '@runway/engine';
import { money, moneyExact } from '../format';
import { t, tx } from '../i18n';
import { useView } from '../store';
import { avatarLook, drawnGender } from '../city/art';
import { genderOf, looseCmd } from '../city/life';
import { slotLabel } from '../city/Showroom';
import { colourName } from '../city/mall/shops';
import { pocketOf } from '../city/pocket';
import {
  browse,
  buyCommand,
  categoriesOf,
  deliveryQuote,
  finishSwatch,
  fitChosen,
  groupsOf,
  priced,
  wallLengthLabel,
  type CatEntry,
  type CatVariant,
  type SortBy,
} from './catalog';
import { Thumb } from './Thumb';
import './shop.css';

/** An entry's name, translated (furniture by its slot). */
export const entryName = (e: CatEntry) => (e.slot ? slotLabel(e.slot) : tx(e.label));

/** A variant's name, translated. */
const variantName = (e: CatEntry, v: CatVariant) =>
  e.source === 'wall' ? t('{n} m', { n: v.ref }) : tx(v.label);

const tierName = (n: number) =>
  [t('Basic'), t('Good'), t('Luxury'), t('Designer range')][n - 1] ?? '';

export interface CatalogueProps {
  /** Online: delivered home for a fee; store: bought here, free and at once. */
  mode: 'online' | 'store';
  entries: CatEntry[];
  /** The money prices are in. */
  currency: string;
  /** In a showroom: its id (its till takes the money). */
  businessId?: string;
  /** In the mall (furniture goes through the mall's own till). */
  inMall?: boolean;
  category?: CatalogCategory | null;
  /** After a purchase or an order. */
  onBought?: (e: CatEntry, r: Record<string, unknown>) => void;
  /** Online: where your orders are (the Shop app's Orders). */
  onOrders?: () => void;
  /** Round 7: the category picked (a docked sheet's title follows it). */
  onCategory?: (c: CatalogCategory | null) => void;
}

/** Whether a look may wear it (no dress or gele for a man), as the mall does. */
function fitsMe(gender: 'female' | 'male', e: CatEntry) {
  const x = e.mall;
  if (!x) return true;
  const parts = GENDER_PARTS[gender];
  return (
    (!x.topStyle || (parts.topStyle as readonly string[]).includes(x.topStyle)) &&
    (!x.headwear || (parts.headwear as readonly string[]).includes(x.headwear)) &&
    (x.worn?.slot !== 'shoes' || (parts.shoes as readonly string[]).includes(x.worn.style))
  );
}

export function Catalogue(p: CatalogueProps) {
  const { view } = useView();
  const gender = drawnGender(view.me.background?.id, view.me.id, genderOf(view.me));
  const look = avatarLook(view.me.background?.id, view.me.id, gender);
  const all = useMemo(() => p.entries.filter((e) => fitsMe(gender, e)), [p.entries, gender]);
  const [category, setCategoryState] = useState<CatalogCategory | null>(p.category ?? null);
  const setCategory = (c: CatalogCategory | null) => {
    setCategoryState(c);
    p.onCategory?.(c);
  };
  const [sort, setSort] = useState<SortBy>('featured');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const cats = categoriesOf(all);
  const shown = browse(all, { category, sort, query, label: entryName });
  const entry = open ? all.find((e) => e.id === open) : undefined;

  if (entry)
    return (
      <ItemPage key={entry.id} {...p} entry={entry} look={look} onBack={() => setOpen(null)} />
    );

  return (
    <div className="cat" data-catalogue={p.mode}>
      <div className="cat-tools">
        <input
          className="phone-search cat-search"
          type="search"
          aria-label={t('Search the catalogue')}
          placeholder={t('Search the catalogue')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          className="cat-sort"
          aria-label={t('Sort')}
          value={sort}
          onChange={(e) => setSort(e.target.value as SortBy)}
        >
          <option value="featured">{t('Featured')}</option>
          <option value="price-up">{t('Price: low to high')}</option>
          <option value="price-down">{t('Price: high to low')}</option>
        </select>
      </div>
      <div className="cat-chips" role="tablist" aria-label={t('Categories')}>
        <button
          type="button"
          role="tab"
          aria-selected={category === null}
          className={`cat-chip${category === null ? ' is-on' : ''}`}
          onClick={() => setCategory(null)}
        >
          {t('All')}
        </button>
        {cats.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={category === c.id}
            data-category={c.id}
            className={`cat-chip${category === c.id ? ' is-on' : ''}`}
            onClick={() => setCategory(c.id)}
          >
            {tx(c.label)}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="small muted cat-empty">{t('Nothing matches.')}</p>
      ) : (
        <ul className="cat-grid" aria-label={t('Catalogue')}>
          {shown.map((e) => {
            const cheapest = e.variants.reduce((a, b) => (b.price < a.price ? b : a));
            const choices = e.variants.length * e.groups.reduce((n, g) => n * g.options.length, 1);
            return (
              <li key={e.id}>
                <button
                  type="button"
                  className="cat-card"
                  data-cat-entry={e.id}
                  data-price={cheapest.price}
                  onClick={() => setOpen(e.id)}
                >
                  <Thumb entry={e} variant={cheapest} look={look} colour={TOP_COLOURS[6]} />
                  <span className="cat-card-name">{entryName(e)}</span>
                  <span className="cat-card-price">
                    {e.variants.length > 1 ||
                    e.groups.some((g) => g.options.some((o) => o.permille !== 1000))
                      ? t('from {price}', { price: money(cheapest.price, p.currency) })
                      : money(cheapest.price, p.currency)}
                  </span>
                  <span className="cat-card-opts">{t('{n} options', { n: choices })}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ItemPage(
  p: CatalogueProps & { entry: CatEntry; look: ReturnType<typeof avatarLook>; onBack: () => void },
) {
  const { view, send, busy, toast } = useView();
  const e = p.entry;
  const shop = view.me.shop;
  // Abroad, your money at this city's prices (as paying here converts it).
  const purse = pocketOf(view, p.currency);
  const [ref, setRef] = useState((e.variants.find((v) => !v.owned) ?? e.variants[0]!).ref);
  const [chosen, setChosen] = useState<ChosenOptions>(() =>
    Object.fromEntries(e.groups.map((g) => [g.id, g.options[0]!.id])),
  );
  const [colour, setColour] = useState<string>(TOP_COLOURS[6]);
  const [step, setStep] = useState<'item' | 'checkout' | 'placed'>('item');
  const [speed, setSpeed] = useState<DeliverySpeed>('standard');
  const [placed, setPlaced] = useState<{ seconds: number; message: string } | null>(null);
  const v = e.variants.find((x) => x.ref === ref) ?? e.variants[0]!;
  const price = priced(e, v, chosen);
  const swatch = finishSwatch(e, chosen, v);
  // (The Designer tier comes in its own upholstery.)
  const groups = groupsOf(e, v);
  const wearsColour = !!e.mall?.topStyle;
  const online = p.mode === 'online';
  const quote = online && shop ? deliveryQuote(shop, e, price, speed) : null;
  // One furniture delivery per slot at a time; a phone or car you have.
  const coming = view.living.deliveries.some(
    (d) =>
      d.owner === view.me.id &&
      !d.complete &&
      ((e.slot && d.item?.slot === e.slot) ||
        (d.order?.car && d.order.car.modelId === v.ref) ||
        (d.order?.mall && d.order.mall.item === v.ref && e.id === 'mall:phone')),
  );
  // Round 7: how many (− 1 +), "+ Another" of a thing you have (data/home-style EXTRA_SLOTS).
  const basketOn = !!shop?.basket;
  const style = view.me.homeStyle;
  const extraKind = e.source === 'furniture' && !!e.slot && !!style?.extraSlots.includes(e.slot);
  const comingMore = view.living.deliveries.filter(
    (d) =>
      d.owner === view.me.id &&
      !d.complete &&
      (d.order as { extra?: { slot: string } } | undefined)?.extra?.slot === e.slot,
  ).length;
  const room = extraKind
    ? Math.max(
        0,
        (style?.extrasPerSlot ?? 0) -
          (style?.extras ?? []).filter((x) => x.slot === e.slot).length -
          comingMore,
      )
    : 0;
  // More of it after the first: online in one van (round 7); in a shop, bought there.
  const moreOk = online ? basketOn : !!p.inMall || basketOn || !!v.owned;
  const maxQty =
    e.source === 'wall' && (basketOn || !online)
      ? 6
      : v.owned
        ? moreOk
          ? room
          : 0
        : 1 + (moreOk && !coming ? room : 0);
  const another = !!v.owned && maxQty > 0;
  const [qty, setQty] = useState(1);
  const n = Math.max(1, Math.min(qty, Math.max(1, maxQty)));
  const lineTotal = price * n;
  const ownedNote = v.owned && !another ? t('Yours ✓') : coming ? t('On its way') : null;
  const total = lineTotal + (quote?.fee ?? 0);
  const short = !purse.canPay(total);

  /** Round 7: this item as a line of an order (one van for all of it). */
  const line = () =>
    e.source === 'wall'
      ? { kind: 'wall', wall: e.wall, length: Number(v.ref), qty: n, options: chosen }
      : e.source === 'furniture'
        ? { kind: 'furniture', itemId: v.ref, qty: n, options: chosen }
        : {
            kind: 'mall',
            itemId: v.ref,
            options: chosen,
            ...(wearsColour ? { colour } : {}),
          };

  const buyMany = async () => {
    const label = entryName(e);
    let ok = false;
    if (online || (basketOn && !p.inMall && e.source === 'furniture' && !v.owned)) {
      // One order: online in one van, or the showroom's van home.
      const r = await send<Record<string, unknown>>(
        looseCmd({
          type: 'shop.order',
          lines: [line()],
          ...(online ? { delivery: speed } : {}),
          ...(p.businessId ? { businessId: p.businessId } : {}),
        }),
        () => (online ? null : t('{n} × {item}: on their way to your home.', { n, item: label })),
      );
      if (!r) return;
      p.onBought?.(e, r);
      ok = true;
    } else {
      // In a shop: the first here (unless it's yours), then more of it, each at once.
      let left = n;
      if (e.source === 'wall' || !v.owned) {
        const reps = e.source === 'wall' ? n : 1;
        for (let k = 0; k < reps; k++) {
          const r = await send<Record<string, unknown>>(looseCmd(storeCmd()));
          if (!r) return;
          p.onBought?.(e, r);
          left--;
        }
      }
      for (; left > 0; left--) {
        const r = await send(looseCmd({ type: 'home.extra.buy', itemId: v.ref }));
        if (!r) return;
      }
      ok = true;
      toast(t('{n} × {item}: yours.', { n, item: label }), 'ok');
    }
    if (!ok) return;
    if (online) {
      setPlaced({ seconds: quote?.seconds ?? 0, message: '' });
      setStep('placed');
    } else p.onBack();
  };
  const storeCmd = () =>
    buyCommand(e, v, chosen, {
      ...(p.businessId ? { businessId: p.businessId } : {}),
      ...(wearsColour ? { colour } : {}),
      ...(p.inMall ? { inMall: true } : {}),
    });

  const buy = async () => {
    if (n > 1 || another) return buyMany();
    const cmd = buyCommand(e, v, chosen, {
      ...(online ? { delivery: speed } : {}),
      ...(p.businessId ? { businessId: p.businessId } : {}),
      ...(wearsColour ? { colour } : {}),
      ...(p.inMall ? { inMall: true } : {}),
    });
    const r = await send<Record<string, unknown>>(looseCmd(cmd), (x) =>
      online ? null : typeof x?.message === 'string' ? tx(x.message) : null,
    );
    if (!r) return;
    p.onBought?.(e, r);
    if (online) {
      setPlaced({
        seconds: quote?.seconds ?? 0,
        message: typeof r.message === 'string' ? r.message : '',
      });
      setStep('placed');
    } else p.onBack();
  };

  const picture = (
    <Thumb entry={e} variant={v} swatch={swatch} colour={colour} look={p.look} size="big" />
  );

  if (step === 'placed' && placed)
    return (
      <div className="cat cat-placed" data-order-placed={e.id} role="status">
        {picture}
        <h3>{t('Order placed')}</h3>
        <p>
          {t(
            '{item} is on its way to your home. It arrives in about {n} seconds: unpack it at home.',
            {
              item: entryName(e),
              n: placed.seconds,
            },
          )}
        </p>
        <div className="cat-actions">
          {p.onOrders && (
            <button
              type="button"
              className="btn btn-primary"
              data-action="track-order"
              onClick={p.onOrders}
            >
              {t('Track your order')}
            </button>
          )}
          <button type="button" className="btn btn-subtle" onClick={p.onBack}>
            {t('Keep shopping')}
          </button>
        </div>
      </div>
    );

  if (step === 'checkout' && shop && quote)
    return (
      <div className="cat cat-checkout" data-checkout={e.id}>
        <button type="button" className="btn btn-subtle cat-back" onClick={() => setStep('item')}>
          {t('← Back')}
        </button>
        <h3>{t('Checkout')}</h3>
        <div className="cat-line">
          <Thumb entry={e} variant={v} swatch={swatch} colour={colour} look={p.look} />
          <div className="cat-line-text">
            <b>{entryName(e)}</b>
            <span className="small muted">
              {[
                e.variants.length > 1 ? variantName(e, v) : null,
                ...groups.map((g) =>
                  tx(g.options.find((o) => o.id === fitChosen(groups, chosen)[g.id])?.label ?? ''),
                ),
                wearsColour ? colourName(colour) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          <b className="cat-line-price" data-qty={n}>
            {n > 1 ? `${n} × ` : ''}
            {moneyExact(price, p.currency)}
          </b>
        </div>
        <fieldset className="cat-group" data-group="delivery">
          <legend>{t('Delivery')}</legend>
          {(['standard', 'express'] as const).map((s) => {
            const q = deliveryQuote(shop, e, price, s);
            return (
              <label key={s} className={`cat-opt${speed === s ? ' is-on' : ''}`} data-speed={s}>
                <input
                  type="radio"
                  name="speed"
                  checked={speed === s}
                  onChange={() => setSpeed(s)}
                />
                <span className="cat-opt-name">
                  {s === 'standard' ? t('Standard delivery') : t('Express delivery')}
                  <small>{t('Arrives in about {n} seconds', { n: q.seconds })}</small>
                </span>
                <b>{moneyExact(q.fee, p.currency)}</b>
              </label>
            );
          })}
        </fieldset>
        <p className="small muted">
          {t('Delivered to your home in {city}. Unpack it there when it arrives.', {
            city: view.market.name,
          })}
        </p>
        <dl className="cat-sum">
          <dt>{n > 1 ? t('{n} items', { n }) : t('Item')}</dt>
          <dd>{moneyExact(lineTotal, p.currency)}</dd>
          <dt>{t('Delivery')}</dt>
          <dd data-fee={quote.fee}>{moneyExact(quote.fee, p.currency)}</dd>
          <dt className="cat-total">{t('Total')}</dt>
          <dd className="cat-total" data-total={total}>
            {moneyExact(total, p.currency)}
          </dd>
        </dl>
        {short && <p className="small cat-short">{t('You don’t have enough in your pocket.')}</p>}
        <button
          type="button"
          className="btn btn-primary cat-go"
          data-action="place-order"
          disabled={busy || short}
          onClick={() => void buy()}
        >
          {t('Place order · {total}', { total: moneyExact(total, p.currency) })}
        </button>
      </div>
    );

  return (
    <div className="cat cat-item" data-cat-item={e.id} data-variant={v.ref}>
      <button type="button" className="btn btn-subtle cat-back" onClick={p.onBack}>
        {t('← Catalogue')}
      </button>
      {picture}
      <div className="cat-head">
        <h3>{entryName(e)}</h3>
        <b className="cat-price" data-price={price}>
          {moneyExact(price, p.currency)}
        </b>
      </div>
      {e.wall && <p className="small muted">{tx(wallBlurb(e))}</p>}
      {e.monthlyCost !== undefined && (
        <p className="small muted">
          {t('{cost}/mo to run', { cost: moneyExact(e.monthlyCost, p.currency) })}
        </p>
      )}
      {e.variants.length > 1 && (
        <fieldset className="cat-group" data-group="variant">
          <legend>
            {e.source === 'wall'
              ? t('Length')
              : e.variants.every((x) => x.tier)
                ? t('Quality')
                : t('Size')}
          </legend>
          {e.variants.map((x) => (
            <label
              key={x.ref}
              className={`cat-opt${x.ref === v.ref ? ' is-on' : ''}`}
              data-option={x.ref}
              data-price={priced(e, x, chosen)}
            >
              <input
                type="radio"
                name="variant"
                checked={x.ref === v.ref}
                onChange={() => setRef(x.ref)}
              />
              <span className="cat-opt-name">
                {e.source === 'furniture' && x.tier ? (
                  <>
                    {tierName(x.tier)} <span aria-hidden="true">{'★'.repeat(x.tier)}</span>
                    <small>{variantName(e, x)}</small>
                  </>
                ) : (
                  variantName(e, x)
                )}
                {x.owned && <small>{t('Yours ✓')}</small>}
              </span>
              <b>{moneyExact(priced(e, x, chosen), p.currency)}</b>
            </label>
          ))}
        </fieldset>
      )}
      {groups.map((g) => (
        <fieldset key={g.id} className="cat-group" data-group={g.id}>
          <legend>{tx(g.label)}</legend>
          {g.options.map((o) => {
            const on = fitChosen(groups, chosen)[g.id] === o.id;
            return (
              <label
                key={o.id}
                className={`cat-opt${on ? ' is-on' : ''}`}
                data-option={o.id}
                data-price={priced(e, v, { ...chosen, [g.id]: o.id })}
              >
                <input
                  type="radio"
                  name={g.id}
                  checked={on}
                  onChange={() => setChosen({ ...chosen, [g.id]: o.id })}
                />
                {o.swatch && <i className="cat-swatch" style={{ background: o.swatch }} />}
                <span className="cat-opt-name">{tx(o.label)}</span>
                <b>{moneyExact(priced(e, v, { ...chosen, [g.id]: o.id }), p.currency)}</b>
              </label>
            );
          })}
        </fieldset>
      ))}
      {wearsColour && (
        <fieldset className="cat-group" data-group="colour">
          <legend>
            {t('Colour')} · {colourName(colour)}
          </legend>
          <div className="cat-colours" role="radiogroup" aria-label={t('Colour')}>
            {TOP_COLOURS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={c === colour}
                aria-label={colourName(c)}
                data-colour={c}
                className={`cat-colour${c === colour ? ' is-on' : ''}`}
                style={{ background: c }}
                onClick={() => setColour(c)}
              />
            ))}
          </div>
        </fieldset>
      )}
      {online ? (
        <p className="small muted">
          {e.mall && (e.mall.topStyle || e.mall.worn)
            ? t(
                'Online it’s delivered to your wardrobe: try it on in the shop instead, free and at once.',
              )
            : t('Delivered to your home for a fee. In the shop it’s free and at once.')}
        </p>
      ) : (
        <p className="small muted">{t('Bought here: free and at once.')}</p>
      )}
      {maxQty > 1 && !ownedNote && (
        <div className="cat-qty" data-cat-qty={n}>
          <span>{another ? t('How many more') : t('How many')}</span>
          <span className="buy-qty" role="group" aria-label={t('How many')}>
            <button
              type="button"
              aria-label={t('One fewer')}
              data-action="qty-down"
              disabled={n <= 1}
              onClick={() => setQty(n - 1)}
            >
              −
            </button>
            <b>{n}</b>
            <button
              type="button"
              aria-label={t('One more')}
              data-action="qty-up"
              disabled={n >= maxQty}
              onClick={() => setQty(n + 1)}
            >
              +
            </button>
          </span>
        </div>
      )}
      <div className="cat-actions">
        {ownedNote ? (
          <span className="cat-owned">{ownedNote}</span>
        ) : online ? (
          <button
            type="button"
            className="btn btn-primary cat-go"
            data-action="checkout"
            disabled={!shop}
            onClick={() => setStep('checkout')}
          >
            {another
              ? t('+ Another · {price}', { price: moneyExact(lineTotal, p.currency) })
              : t('Checkout · {price}', { price: moneyExact(lineTotal, p.currency) })}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary cat-go"
            data-action={another ? 'buy-another' : 'buy-here'}
            disabled={busy || !purse.canPay(lineTotal)}
            onClick={() => void buy()}
          >
            {another
              ? t('+ Another · {price}', { price: moneyExact(lineTotal, p.currency) })
              : t('Buy · {price}', { price: moneyExact(lineTotal, p.currency) })}
          </button>
        )}
      </div>
    </div>
  );
}

const wallBlurb = (e: CatEntry) => (e.wall ? WALLS[e.wall].blurb : '');

export { wallLengthLabel };
