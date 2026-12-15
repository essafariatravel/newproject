# ESSAFARIA VISA OS · Qualification V2

**15 décembre 2026 · Branche de travail isolée · Promotion suspendue.**

ESSAFARIA accompagne les agences de voyages. Le public doit pouvoir juger du service et demander un accès. Une agence prépare sa vente et suit les demandes de ses voyageurs. Le Staff traite les dossiers et le Super Admin pilote les opérations. La V2 prolonge ces parcours dans l’application existante.

## Reprendre le travail

1. Comparer le déploiement attaché au domaine officiel et le parent du candidat. La référence initiale `c9537db` a été suivie de `94d2d9b` pendant les travaux. La seconde inclut le correctif partenaires, intégré avant qualification. Le 15 décembre, les huit fichiers du correctif de consentement `73ceadb` ont été repris dans la V2. La branche par défaut peut diverger.
2. Conserver la branche `codex/essafaria-v2-worldclass` et vérifier sa protection dans `scripts/lib/build-policy.ts`. Le build Preview ordinaire du dépôt peut migrer une base. Ne pas pousser une nouvelle référence avant d’avoir validé sa politique.
3. Pour les essais, utiliser une base PostgreSQL jetable, sans accès aux fichiers ni aux services d’une agence. Les données synthétiques, les journaux bruts et les captures restent en dehors de Git. Vérifier le schéma et la cible indépendamment du nom de branche.
4. Lire les [preuves](QA_EVIDENCE.md) et les [conditions de livraison](RELEASE_CHECKLIST.md) avant de reprendre les sujets ouverts. Distinguer une page compilée, une interaction réellement exercée, une opération persistée et une validation distante.

## Guide de lecture

| Besoin | Document |
| --- | --- |
| Retrouver une brique de la V1, un risque ou un responsable technique | [Architecture et audit par rubrique](ARCHITECTURE_MAP.md) |
| Comprendre les priorités | [Feuille de route](PRODUCT_ROADMAP.md) et [décisions](DECISIONS.md) |
| Reprendre les conventions visuelles et les états d’interaction | [Design System](DESIGN_SYSTEM.md) |
| Voir les changements et les contrôles à poursuivre | [Avancement](PROGRESS.md) |
| Essayer un guide, retrouver un dossier, traiter une demande, réviser un cas | [Site public](PUBLIC.md), [Agence](AGENCY.md), [Opérations](OPERATIONS.md), [Academy](ACADEMY.md) |
| Comparer la V1 à la V2 et vérifier les limites | [Qualification](QA_EVIDENCE.md) et [grille qualité](SCORECARD.md) |

La tarification réglementée par le catalogue, les documents, les comptes, les règles financières, la décision de visa, les autorisations et les migrations ne font l’objet d’aucune évolution métier dans ce lot. Aucune communication réelle n’est nécessaire à sa qualification.
