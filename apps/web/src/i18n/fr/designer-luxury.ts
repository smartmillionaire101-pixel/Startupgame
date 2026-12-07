/**
 * The designer, what you can pay for and the Designer range (engine
 * designer.ts and lifestyle-shop.ts, home/DesignerSheet.tsx, the shop): the
 * budget fitted to your cash, paying in instalments, a bigger home, the tier-4
 * furniture and the luxury finishes.
 */
export const designerLuxury: Record<string, string> = {
  // The designer's sheet.
  'You have {amount}': 'Vous avez {amount}',
  '{name} will fit it to {amount}': '{name} l’adaptera à {amount}',
  'In full: about {amount} a month': 'En entier : environ {amount} par mois',
  'How you pay': 'Mode de paiement',
  'Pay now': 'Payer maintenant',
  'Pay in instalments': 'Payer en plusieurs fois',
  'The plan fits the cash you have, fee included.':
    'Le projet tient dans l’argent que vous avez, honoraires compris.',
  'The whole budget: {pct}% deposit and the fee today, the rest over {n} months.':
    'Tout le budget : {pct} % d’acompte et les honoraires aujourd’hui, le reste sur {n} mois.',
  'Fitted to the {amount} you have.': 'Adapté aux {amount} que vous avez.',
  'Your budget could do more than this home holds: every room is done at its best, with all the decor it has space for. A bigger home would take the rest.':
    'Votre budget pourrait faire plus que ce que ce logement peut accueillir : chaque pièce est faite au mieux, avec toute la décoration qui y tient. Un logement plus grand prendrait le reste.',
  'See bigger homes': 'Voir des logements plus grands',
  'Deposit today ({pct}%)': 'Acompte aujourd’hui ({pct} %)',
  'Designer’s fee, today': 'Honoraires du décorateur, aujourd’hui',
  'Then a month, for {n} months': 'Puis par mois, pendant {n} mois',
  'Total with interest ({rate}% a year)': 'Total avec intérêts ({rate} % par an)',
  'Taken at each month end, like a loan (see it in the Bank app; pay it off early any time). Miss two in a row and it’s a default on your credit record.':
    'Prélevé à chaque fin de mois, comme un prêt (visible dans l’app Banque ; remboursable à tout moment). Deux échéances manquées d’affilée et c’est un défaut sur votre dossier de crédit.',
  'Accept · {amount} today': 'Accepter · {amount} aujourd’hui',
  'The designer’s plan: {amount} today, then {monthly} a month':
    'Le projet du décorateur : {amount} aujourd’hui, puis {monthly} par mois',
  // The Designer range (lifestyle-shop.ts) and the shop's tier name.
  'Deep-buttoned velvet Chesterfield': 'Chesterfield capitonné en velours',
  'Four-poster bed, upholstered headboard': 'Lit à baldaquin, tête de lit capitonnée',
  'Marble dining table, velvet chairs': 'Table en marbre, chaises en velours',
  'Crystal chandelier': 'Lustre en cristal',
  'Gallery wall of framed originals': 'Mur de galerie d’originaux encadrés',
  'Antique silk rug': 'Tapis ancien en soie',
  'Statement palms in stone urns': 'Grands palmiers dans des urnes en pierre',
  'Bespoke dressing room': 'Dressing sur mesure',
  'Home cinema in a lacquered cabinet': 'Home cinéma dans un meuble laqué',
  'Leather-topped partners desk': 'Bureau d’associés plateau cuir',
  'Panelled library with a ladder': 'Bibliothèque lambrissée avec échelle',
  'Hand-built valve hi-fi': 'Hi-fi à lampes faite main',
  // The shop's name for the tier (its own key: "Designer" alone is the decorator).
  'Designer range': 'Gamme Designer',
  // The Designer tier's upholstery (catalog.ts luxeFinish).
  Upholstery: 'Tapisserie',
  'Cognac on light oak': 'Cognac sur chêne clair',
  'Ivory on white lacquer': 'Ivoire sur laque blanche',
  Ebony: 'Ébène',
  'Oxblood on walnut': 'Sang-de-bœuf sur noyer',
  'Emerald velvet': 'Velours émeraude',
  'Ocean blue on carved pale wood': 'Bleu océan sur bois clair sculpté',
  'Kente gold velvet': 'Velours or kente',
  'Sage and ochre on oak': 'Sauge et ocre sur chêne',
  'Russet on black ash': 'Roux sur frêne noir',
  'Charcoal and mustard on steel': 'Anthracite et moutarde sur acier',
  'Turquoise and brass': 'Turquoise et laiton',
  'Navy and oxblood on walnut': 'Marine et sang-de-bœuf sur noyer',
  // The luxury finishes (home-style.ts).
  'Herringbone parquet': 'Parquet en point de Hongrie',
  'Black and gold marble': 'Marbre noir et or',
  'Emerald green': 'Vert émeraude',
  'Oxblood red': 'Rouge sang-de-bœuf',
  'Sapphire blue': 'Bleu saphir',
  'Walnut panelling': 'Lambris de noyer',
  'Marble wainscot': 'Soubassement en marbre',
  'Geometric zellige tiles': 'Zellige géométrique',
  'Lime-washed plaster': 'Enduit à la chaux',
  Ochre: 'Ocre',
  'Imigongo relief': 'Relief imigongo',
  'Board-formed concrete': 'Béton banché',
  // The release note (apps/server/src/release.ts).
  'Update from your feedback. Sell your company from Company → Sell: bids from big groups, strategic buyers and private equity, and strong companies get offers out of the blue. Companies you acquire stay yours to run. Money you put in is now a loan (Money → Finance → “Repay me”). From Series A you can sell up to 30% of your shares a year, and valuations weigh growth and your last round. Every listed company has a bid and an ask. At home, the designer now fits any budget to the cash you have, or does No expense spared in full on instalments: a 20% deposit, the rest monthly (see it in the Bank app, pay off early any time). There is a new Designer range (velvet, marble, chandeliers, gallery walls), herringbone floors, panelling and jewel-tone walls, and more decor at the top budgets. Guests get their own seat. Refresh to get it; your game is saved.':
    'Mise à jour suite à vos retours. Vendez votre entreprise depuis Entreprise → Vendre : offres de grands groupes, d’acquéreurs stratégiques et de fonds de capital-investissement, et les entreprises solides reçoivent des offres spontanées. Les entreprises que vous rachetez restent à vous. L’argent que vous apportez est désormais un prêt (Argent → Finances → « Me rembourser »). Dès la série A, vous pouvez vendre jusqu’à 30 % de vos actions par an, et les valorisations tiennent compte de la croissance et du dernier tour. Chaque société cotée a un prix d’achat et de vente. À la maison, le décorateur adapte désormais tout budget à l’argent que vous avez, ou fait Sans compter en entier en plusieurs fois : 20 % d’acompte, le reste par mois (visible dans l’app Banque, remboursable à tout moment). Nouvelle gamme Designer (velours, marbre, lustres, murs de galerie), parquet en point de Hongrie, lambris et murs aux tons de pierres précieuses, et plus de décoration aux budgets les plus élevés. Les invités ont chacun leur place. Actualisez pour en profiter ; votre partie est sauvegardée.',
};

/** The engine's messages, which tx() matches with names and amounts filled in. */
export const designerLuxuryServer: Record<string, string> = {
  'You have {amount}: not enough for the designer to buy anything at this budget, fee included. Try Essentials, or come back with more.':
    'Vous avez {amount} : pas assez pour que le décorateur achète quoi que ce soit à ce budget, honoraires compris. Essayez L’essentiel, ou revenez avec plus.',
  '{name} has a plan: {amount} now, then {monthly} a month for {n} months.':
    '{name} a un projet : {amount} maintenant, puis {monthly} par mois pendant {n} mois.',
  '{name} has a plan: {amount}, fee included.':
    '{name} a un projet : {amount}, honoraires compris.',
  'The deposit and fee come to {amount}; you don’t have it.':
    'L’acompte et les honoraires font {amount} ; vous ne les avez pas.',
  'The job costs {amount}; you don’t have it.': 'Le projet coûte {amount} ; vous ne les avez pas.',
  '{name} did your home: {amount} today, then {monthly} a month for {n} months.':
    '{name} a décoré votre maison : {amount} aujourd’hui, puis {monthly} par mois pendant {n} mois.',
  '{name} did your home: {amount}, fee included.':
    '{name} a décoré votre maison : {amount}, honoraires compris.',
  '{bank} (designer instalments)': '{bank} (paiement échelonné du décorateur)',
  'Instalment plan: {lender}': 'Paiement échelonné : {lender}',
};
