# Pages horaires de priere par ville : spec et vagues (plan de vente 13/12, point 9)

## But
Capter la recherche « horaires de priere <ville> » / « prayer times <city> » / « مواقيت الصلاة <مدينة> » et la convertir
en installation d Issra (liens Play `referrer=utm_source=issra-web-horaires`, App Store `ct=issra-web-horaires`).

## Contrat d une page ville (deja servi, W1b #5)
- URL : `/issra/<fr|en|ar>/<horaires-priere|prayer-times|mawaqit-al-salat>/<pays>/<ville>/`, hreflang FR/EN/AR croises.
- Contenu : horaires du jour et du mois (Fajr, lever, Dhuhr, Asr, Maghrib, Isha), methode, qibla en degres, calcul local
  (moteur identique a l app, oracle `tests/horaires-app-20villes.json`), hors ligne, 0 cookie, 0 hote tiers.
- SEO : `<title>` « Horaires de priere <Ville>, <Pays> | ISSRA », meta description, JSON-LD, sitemap, canonique.
- Page arabe seulement si GeoNames donne le nom arabe (aucun titre en lettres latines).

## Vagues (quota Firebase Spark : <= 10 000 pages par palier, D20261129071825635)
| Vague | Pays | Pages (formule du test) | Etat |
|---|---|---|---|
| 1 | MA FR BE SA EG DZ TN TR ID PK | ~7 200 | en production (Bruxelles, Paris, Lyon servies 200, lu le 13/12) |
| 2 | vague 1 + GB AE QA KW | < 10 000 (test `palier 2`) | prete : `ISSRA_PALIER=2 npm run build` a la publication |
| 3 | DE NL CH CA ... | > 10 000 avec la vague 1 | apres changement de plan ou decoupage par population (decision a ouvrir) |

## Publication de la vague 2
1. Air relit le transfert servi du mois (console Firebase, Utilisation) : marge >= 30 % sur 10 Go/mois.
2. Etiquette `vX.Y.Z` construite avec `ISSRA_PALIER=2`, integree par build.py du site IHY.
3. Relire en production : `/issra/fr/horaires-priere/royaume-uni/londres/` et `/issra/en/prayer-times/united-kingdom/london/` en 200.
