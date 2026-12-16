/** Market liquidity: the quote, the order book and the fill preview (Liquidity.tsx). */
export const marketLiquidity: Record<string, string> = {
  'Deep market': 'Marché profond',
  'Good liquidity': 'Bonne liquidité',
  'Thin market': 'Marché étroit',
  'Quote and order book': 'Cotation et carnet d’ordres',
  'AI market makers, funds, index buyers and retail traders':
    'Teneurs de marché IA, fonds, acheteurs indiciels et particuliers',
  'Bid (they buy)': 'Achat (ils achètent)',
  'Ask (they sell)': 'Vente (ils vendent)',
  'Bid–ask spread': 'Écart achat–vente',
  'A typical day’s trading': 'Échanges d’une journée type',
  'Traded by players this month': 'Échangé par les joueurs ce mois-ci',
  'What it’s worth on its numbers': 'Sa valeur selon ses chiffres',
  'Buyers: shares': 'Acheteurs : actions',
  'Bid price': 'Prix d’achat',
  'Ask price': 'Prix de vente',
  'Sellers: shares': 'Vendeurs : actions',
  'Up to that many shares in total, at that price or better. Big orders reach further down the book, so the price you get is a little worse; small ones fill at the quote.':
    'Jusqu’à ce nombre d’actions au total, à ce prix ou mieux. Les gros ordres descendent plus loin dans le carnet, donc le prix obtenu est un peu moins bon ; les petits sont exécutés à la cotation.',
  'Market makers are holding {n} days of volume bought from sellers, so they bid a little lower until AI funds take it at the month end.':
    'Les teneurs de marché détiennent {n} jours de volume achetés aux vendeurs : ils achètent un peu moins cher jusqu’à ce que des fonds IA les reprennent en fin de mois.',
  '{name} bought back {amount} of its own shares last month.':
    '{name} a racheté {amount} de ses propres actions le mois dernier.',
  'Shares that sell now': 'Actions vendues maintenant',
  'Shares you get': 'Actions obtenues',
  'Average price': 'Prix moyen',
  '{pct} under the bid': '{pct} sous le prix d’achat',
  '{pct} over the ask': '{pct} au-dessus du prix de vente',
  'at the quote': 'à la cotation',
  'You receive (before tax)': 'Vous recevez (avant impôt)',
  'You pay': 'Vous payez',
  'Price after your order': 'Prix après votre ordre',
  'Fills in {n} tranches, from {first} to {last} a share.':
    'Exécuté en {n} tranches, de {first} à {last} l’action.',
  'Buying {amount} will move the price about {pct}.':
    'Acheter pour {amount} fera bouger le prix d’environ {pct}.',
  'Selling {amount} will move the price about {pct}.':
    'Vendre pour {amount} fera bouger le prix d’environ {pct}.',
  'The market takes {n} shares now without the price falling more than {max}. The other {m} sell in tranches at the next month ends, as buyers come back: a block order you can cancel.':
    'Le marché prend {n} actions maintenant sans que le prix baisse de plus de {max}. Les {m} autres se vendent par tranches aux prochaines fins de mois, quand les acheteurs reviennent : un ordre de bloc que vous pouvez annuler.',
  'Selling {amount} barely moves the price (under 0.1%).':
    'Vendre pour {amount} fait à peine bouger le prix (moins de 0,1 %).',
  'Buying {amount} barely moves the price (under 0.1%).':
    'Acheter pour {amount} fait à peine bouger le prix (moins de 0,1 %).',
  'Sell {name}': 'Vendre {name}',
  'You hold {n} shares': 'Vous détenez {n} actions',
  'Block sale working: {n} shares left to sell at the next month ends.':
    'Vente en bloc en cours : {n} actions restent à vendre aux prochaines fins de mois.',
  'Sold {n} shares at about {price}: {net} to your account after {tax} tax.':
    '{n} actions vendues à environ {price} : {net} sur votre compte après {tax} d’impôt.',
  '{m} more sell at the next month ends.':
    '{m} de plus seront vendues aux prochaines fins de mois.',
  'Sell {n} now, {m} in tranches': 'Vendre {n} maintenant, {m} par tranches',
  'Sell {n} shares at about {price}': 'Vendre {n} actions à environ {price}',
  'Buy {n} shares at about {price}': 'Acheter {n} actions à environ {price}',
  'Bid {bid} · Ask {ask}': 'Achat {bid} · Vente {ask}',
  'Market makers buy at {bid} and sell at {ask}.':
    'Les teneurs de marché achètent à {bid} et vendent à {ask}.',
  'Worth {worth} at today’s price. You get {net}: {moved} less because the price falls as buyers take your shares, and {fee} broker’s fee. Tax comes off after. Selling in smaller parts over a few months gets you closer to the full value.':
    'Vaut {worth} au cours du jour. Vous recevez {net} : {moved} de moins car le cours baisse à mesure que les acheteurs prennent vos actions, et {fee} de frais de courtage. L’impôt est retenu ensuite. Vendre par petites parts sur quelques mois vous rapproche de la pleine valeur.',
};
