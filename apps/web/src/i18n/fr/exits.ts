/** French: founder exits (Company → Sell, your companies, founder loans, secondaries, valuation). */
export const exits: Record<string, string> = {
  // The release note.
  'Update from your feedback: you can sell your company, run what you buy, get your loan back and cash out some shares. Company → Sell puts your company up for sale: strategic buyers, big groups and private equity bid on its numbers, you can counter or walk away, and the payout card shows what you get after investors’ preferences. Strong companies also get offers out of the blue (a phone alert). A company you acquire now stays yours to run: pick it at the top of Company, or merge it in. Money you put in without shares is now a founder loan: Money → Finance shows what the company owes you and “Repay me”, and a round or a sale repays it too. Secondaries price off your last round with a small, explained discount, and from Series A you can sell up to 30% of your shares a year. Round valuations now weigh growth, your last round and comparable companies, and Money → Raise shows why your valuation is what it is and what would raise it. Refresh to get it; your game is saved.':
    'Mise à jour suite à vos retours : vous pouvez vendre votre entreprise, gérer ce que vous rachetez, récupérer votre prêt et encaisser une partie de vos actions. Entreprise → Vendre met votre entreprise en vente : acheteurs stratégiques, grands groupes et fonds de capital-investissement font une offre selon vos chiffres, vous pouvez faire une contre-offre ou partir, et la carte de répartition montre ce que vous touchez après les préférences des investisseurs. Les entreprises solides reçoivent aussi des offres spontanées (une alerte sur le téléphone). Une entreprise que vous rachetez reste à vous : choisissez-la en haut d’Entreprise, ou fusionnez-la. L’argent apporté sans actions devient un prêt d’associé : Argent → Finances montre ce que l’entreprise vous doit et « Me rembourser », et une levée ou une vente le rembourse aussi. Les cessions secondaires se calculent sur votre dernier tour avec une petite décote expliquée, et dès la série A vous pouvez vendre jusqu’à 30 % de vos actions par an. Les valorisations tiennent désormais compte de la croissance, de votre dernier tour et d’entreprises comparables, et Argent → Lever explique votre valorisation et ce qui la ferait monter. Actualisez pour l’obtenir ; votre partie est sauvegardée.',

  // Company → Sell.
  Sell: 'Vendre',
  Conglomerate: 'Conglomérat',
  'Strategic buyer': 'Acheteur stratégique',
  'Private equity': 'Capital-investissement',
  'Player company': 'Entreprise d’un joueur',
  'Your companies': 'Vos entreprises',
  'Subsidiary of {parent} · {city}': 'Filiale de {parent} · {city}',
  'Parent · {n} owned': 'Maison mère · {n} filiale(s)',
  'Owned by {parent}': 'Détenue par {parent}',
  'A company you acquired': 'Une entreprise que vous avez rachetée',
  'You bought {name}. Run it here like your own company: its team, product, sales and money are in the sections below. When you choose, merge it into {parent}, sell it, or shut it down.':
    'Vous avez racheté {name}. Gérez-la ici comme votre propre entreprise : son équipe, son produit, ses ventes et son argent sont dans les sections ci-dessous. Quand vous le décidez, fusionnez-la avec {parent}, vendez-la ou fermez-la.',
  'Merge into {parent}': 'Fusionner avec {parent}',
  'Merge it in': 'La fusionner',
  'It trades in {city}: it stays a subsidiary there.':
    'Elle opère à {city} : elle y reste une filiale.',
  'Sell it': 'La vendre',
  'Shut it down': 'La fermer',
  'Shut down {name}': 'Fermer {name}',
  'Merging brings its cash, loans, contracts and most customers and staff across (some leave in any merger).':
    'La fusion apporte sa trésorerie, ses prêts, ses contrats et la plupart de ses clients et salariés (certains partent dans toute fusion).',
  '{n}% over fair value': '{n} % au-dessus de la juste valeur',
  '{n}% under fair value': '{n} % sous la juste valeur',
  'You get': 'Vous touchez',
  'After preferences and {tax} tax': 'Après les préférences et {tax} d’impôt',
  'Your founder loan comes back first: {amount}. ':
    'Votre prêt d’associé est remboursé en premier : {amount}. ',
  'Plus a retention package for the founders: {amount} (taxed as income). ':
    'Plus une prime de rétention pour les fondateurs : {amount} (imposée comme un revenu). ',
  'They are in your sector: that is the strategic premium.':
    'Ils sont dans votre secteur : c’est la prime stratégique.',
  'Hide who gets what': 'Masquer qui touche quoi',
  'Accepted.': 'Accepté.',
  'Ended: {why}': 'Terminé : {why}',
  'Expired.': 'Expiré.',
  'Accepted: waiting on the shareholder vote.': 'Accepté : en attente du vote des actionnaires.',
  'This is their best offer: ask for more and they walk.':
    'C’est leur meilleure offre : demandez plus et ils partent.',
  'Accept and sell': 'Accepter et vendre',
  'Sell {name} for {price}': 'Vendre {name} pour {price}',
  'Your counter-offer': 'Votre contre-offre',
  'e.g. {amount}': 'ex. {amount}',
  'Counter-offer sent.': 'Contre-offre envoyée.',
  'You walked away.': 'Vous êtes parti.',
  'Waiting on {buyer}.': 'En attente de {buyer}.',
  'Open until month {n}.': 'Ouverte jusqu’au mois {n}.',
  'Selling your company isn’t available yet.':
    'La vente de votre entreprise n’est pas encore disponible.',
  'Buyers pay for revenue, growth and a strategic fit':
    'Les acheteurs paient le chiffre d’affaires, la croissance et l’intérêt stratégique',
  'Fair value': 'Juste valeur',
  'The valuation model, never below your last round':
    'Le modèle de valorisation, jamais sous votre dernier tour',
  'Post-money': 'Post-money',
  'What buyers see: {n}/100': 'Ce que voient les acheteurs : {n}/100',
  'Growth: {g} a month': 'Croissance : {g} par mois',
  'Net margin: {m}': 'Marge nette : {m}',
  'Customers lost last month: {c}': 'Clients perdus le mois dernier : {c}',
  'Product fit: {f}': 'Adéquation produit : {f}',
  'Your numbers are strong enough that buyers may call without being asked.':
    'Vos chiffres sont assez solides pour que des acheteurs vous appellent d’eux-mêmes.',
  'Buyers call unprompted from {n}/100. Growth, margins and keeping customers count most.':
    'Les acheteurs appellent d’eux-mêmes à partir de {n}/100. La croissance, les marges et la fidélité des clients comptent le plus.',
  'For sale': 'À vendre',
  'Since month {n}. More buyers may bid at month end.':
    'Depuis le mois {n}. D’autres acheteurs peuvent faire une offre en fin de mois.',
  'Ask buyers again': 'Solliciter à nouveau les acheteurs',
  'Take it off the market': 'La retirer de la vente',
  'Stop the sale': 'Arrêter la vente',
  'Put {name} up for sale': 'Mettre {name} en vente',
  Offers: 'Offres',
  'Accept, counter or walk away': 'Accepter, contre-proposer ou partir',
  'No open offers. Buyers may still bid at month end.':
    'Aucune offre ouverte. Des acheteurs peuvent encore se manifester en fin de mois.',
  'No offers yet. Put the company up for sale, or grow: buyers call companies doing well.':
    'Pas encore d’offre. Mettez l’entreprise en vente, ou grandissez : les acheteurs appellent les entreprises qui marchent.',
  'Earlier offers ({n})': 'Offres précédentes ({n})',
  'Who might buy': 'Qui pourrait acheter',
  'Fictional buyers in the game': 'Acheteurs fictifs du jeu',
  'No buyer is big enough or interested yet: buyers want revenue.':
    'Aucun acheteur n’est assez grand ou intéressé pour l’instant : ils veulent du chiffre d’affaires.',
  'Sell only part': 'Vendre seulement une partie',
  'A secondary: some of your own shares, and you keep the company':
    'Une cession secondaire : une partie de vos actions, et vous gardez l’entreprise',
  'Raise a round first: it sets a price for the shares.':
    'Levez d’abord un tour : il fixe un prix pour les actions.',
  'Your exits': 'Vos sorties',
  'Companies sold': 'Entreprises vendues',
  '{name} → {buyer}': '{name} → {buyer}',
  'Sold for {price} in {month}. You got {got} (tax {tax}).':
    'Vendue {price} en {month}. Vous avez touché {got} (impôt {tax}).',

  // Money → Finance: the founder loan.
  'The company owes you': 'L’entreprise vous doit',
  'Founder loan, interest-free': 'Prêt d’associé, sans intérêts',
  Outstanding: 'Restant dû',
  'Can repay now': 'Remboursable maintenant',
  'Keeps a month of costs': 'Garde un mois de dépenses',
  'The company owes you nothing. Money you put in without shares is a founder loan it repays.':
    'L’entreprise ne vous doit rien. L’argent apporté sans actions est un prêt d’associé qu’elle rembourse.',
  'All it can': 'Tout ce qu’elle peut',
  'After this the money lasts about {n} months. Careful: keep enough to pay your people.':
    'Après cela, l’argent dure environ {n} mois. Attention : gardez de quoi payer votre équipe.',
  'After this the money lasts about {n} months.': 'Après cela, l’argent dure environ {n} mois.',
  'Repay me {amount}': 'Me rembourser {amount}',
  'A sale repays your loan before shareholders are paid, and an equity round can repay up to {share} of its money to you.':
    'Une vente rembourse votre prêt avant de payer les actionnaires, et une levée de fonds peut vous rembourser jusqu’à {share} de son montant.',
  'Repays {amount} of your founder loan from the round':
    'Rembourse {amount} de votre prêt d’associé sur le tour',

  // Secondaries and the wealth card.
  'Secondary at {price}/share': 'Secondaire à {price}/action',
  'Secondary: not this month': 'Secondaire : pas ce mois-ci',
  'Offers to buy the whole company are in Company → Sell.':
    'Les offres de rachat de toute l’entreprise sont dans Entreprise → Vendre.',
  'A secondary fund pays {d} under this price (investors on your cap table may pay more). Up to {cap} of your shares a year: about {value} before tax. Sell in Money → Exit or Company → Sell.':
    'Un fonds secondaire paie {d} sous ce prix (les investisseurs de votre table de capitalisation peuvent payer plus). Jusqu’à {cap} de vos actions par an : environ {value} avant impôt. Vendez dans Argent → Sortie ou Entreprise → Vendre.',
  'Buyers pay {price} a share: the last round price {mark} less {d}.':
    'Les acheteurs paient {price} par action : le prix du dernier tour, {mark}, moins {d}.',
  'Your company is growing fast, so buyers ask only a small discount.':
    'Votre entreprise grandit vite : les acheteurs ne demandent qu’une petite décote.',
  'Growth is steady: buyers ask a little more discount than for a fast grower.':
    'La croissance est régulière : les acheteurs demandent un peu plus de décote que pour une entreprise en forte croissance.',
  'Revenue is shrinking: buyers ask a bigger discount and take less.':
    'Le chiffre d’affaires baisse : les acheteurs demandent une décote plus forte et prennent moins.',
  'Alongside your round: buyers are at the table, so the discount is smaller.':
    'En même temps que votre tour : les acheteurs sont à la table, la décote est donc plus faible.',
  'Later stage: deeper demand for your shares.':
    'Stade avancé : la demande pour vos actions est plus forte.',
  '{left} of your shares left to sell in the next 12 months.':
    'Il vous reste {left} de vos actions à vendre sur les 12 prochains mois.',
  'At the last round price': 'Au prix du dernier tour',

  // Money → Raise: the valuation.
  'Grow faster: at 8% a month growth is worth {to}; yours is {now}.':
    'Grandissez plus vite : à 8 % par mois, la croissance vaut {to} ; la vôtre vaut {now}.',
  'Subscription revenue is valued highest: yours counts {now}.':
    'Les revenus par abonnement sont les mieux valorisés : les vôtres comptent {now}.',
  'More stars: {now} now, up to ×1.5 at five stars.':
    'Plus d’étoiles : {now} aujourd’hui, jusqu’à ×1.5 à cinq étoiles.',
  'Better product fit lifts the comparables: {now} now, up to ×1.4.':
    'Une meilleure adéquation produit relève les comparables : {now} aujourd’hui, jusqu’à ×1.4.',
  'Every {step} more monthly revenue adds about {add} to the valuation.':
    'Chaque {step} de revenu mensuel en plus ajoute environ {add} à la valorisation.',
  'Your last round and your growth set the price: investors won’t price a growing company below it.':
    'Votre dernier tour et votre croissance fixent le prix : les investisseurs ne valorisent pas une entreprise qui grandit en dessous.',
  'Your revenue sets the price.': 'Votre chiffre d’affaires fixe le prix.',
  'Comparable companies set the price: revenue is still small for this stage.':
    'Les entreprises comparables fixent le prix : le chiffre d’affaires est encore faible pour ce stade.',
  'A blend of your revenue and comparable companies sets the price.':
    'Un mélange de votre chiffre d’affaires et d’entreprises comparables fixe le prix.',
  'Why your valuation is what it is': 'Pourquoi votre valorisation est ce qu’elle est',
  '{stage}: about {value} pre-money': '{stage} : environ {value} pre-money',
  'Revenue: {arr} a year × {m}': 'Chiffre d’affaires : {arr} par an × {m}',
  'Comparable {stage} companies here, for your fit and stars':
    'Entreprises comparables en {stage} ici, pour votre adéquation et vos étoiles',
  'Investors weigh revenue {r} and comparables {c}':
    'Les investisseurs pondèrent le chiffre d’affaires à {r} et les comparables à {c}',
  'Your last round {post} × {up} for momentum':
    'Votre dernier tour {post} × {up} pour la dynamique',
  'The multiple: sector {s}, city {city}, revenue model {model}, growth {g} ({gp} a month), stars {st}, stage premium {sp}, climate {cl}.':
    'Le multiple : secteur {s}, ville {city}, modèle de revenus {model}, croissance {g} ({gp} par mois), étoiles {st}, prime de stade {sp}, climat {cl}.',
  'What would raise it': 'Ce qui la ferait monter',
  'Investors offer around this, moved by their mood and how your pitch went.':
    'Les investisseurs proposent autour de ce montant, selon leur humeur et votre pitch.',
};

/** The engine's founder-exits texts, as templates tx() matches with names and amounts filled in. */
export const exitsServer: Record<string, string> = {
  '{buyer} wants to buy {company}: an offer to buy for {price}. See it in Company → Sell.':
    '{buyer} veut racheter {company} : une offre de rachat à {price}. Voir dans Entreprise → Vendre.',
  '{buyer} bid {price} for {company}. See the offers in Company → Sell.':
    '{buyer} offre {price} pour {company}. Voir les offres dans Entreprise → Vendre.',
  "You sold {company} to {buyer} for {price}. You get {amount} after preferences and tax; it's in your personal account. {name} is no longer yours.":
    'Vous avez vendu {company} à {buyer} pour {price}. Vous touchez {amount} après les préférences et l’impôt ; c’est sur votre compte personnel. {name} ne vous appartient plus.',
  '{amount} of your founder loan to {company} was repaid from the round.':
    '{amount} de votre prêt d’associé à {company} a été remboursé sur le tour.',
  'The {amount} you put into {company} is now a founder loan: the company owes it to you. Repay it in Money → Finance.':
    'Les {amount} que vous avez apportés à {company} sont désormais un prêt d’associé : l’entreprise vous les doit. Remboursement dans Argent → Finances.',
  'Lent to the company: it owes you this back (a founder loan, no shares).':
    'Prêté à l’entreprise : elle vous le doit (un prêt d’associé, sans actions).',
  'The company can repay you up to {amount} now: it keeps a month’s costs in the bank.':
    'L’entreprise peut vous rembourser jusqu’à {amount} maintenant : elle garde un mois de dépenses en banque.',
  'Pay your staff first: wages are owed.': 'Payez d’abord votre équipe : des salaires sont dus.',
  'Not while the company is in distress.': 'Pas tant que l’entreprise est en difficulté.',
  'Not while the company is hibernating.': 'Pas tant que l’entreprise est en sommeil.',
  '{company} is for sale: {n} buyers bid.':
    '{company} est en vente : {n} acheteurs ont fait une offre.',
  '{company} is for sale: {n} buyer bid.':
    '{company} est en vente : {n} acheteur a fait une offre.',
  '{company} is for sale, but no buyer bid yet: buyers want revenue and growth.':
    '{company} est en vente, mais aucun acheteur n’a encore fait d’offre : ils veulent du chiffre d’affaires et de la croissance.',
  '{company} is off the market.': '{company} est retirée de la vente.',
  '{company} is now part of {parent}.': '{company} fait désormais partie de {parent}.',
  'You sold shares this month: the next sale can be next month.':
    'Vous avez vendu des actions ce mois-ci : la prochaine vente pourra se faire le mois prochain.',
  'Finish setting up the company first.': 'Terminez d’abord la création de l’entreprise.',
  'Only a founder can sell the company.': 'Seul un fondateur peut vendre l’entreprise.',
};
