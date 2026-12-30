// ============================================================
// Data model: Person / Union / Filiation / Media / Annotation
// Compatible with the current Galaxy frontend.
// ============================================================

import { t } from '../i18n/index.js'
import { buildMediaUrl } from '../utils/mediaToken.js'
import { normalizeSex } from '../utils/kinship/facts.js'

// Démo : noms et lieux restent français, les textes descriptifs sont traduits.
// Personne au centre à l’ouverture de la démo : Robert, au milieu des générations, avec ses deux mariages
export const DEMO_HOME_ID = 3

export let persons = [
  { id: 1, firstName: 'Jean', sex: 'male', lastName: 'Dupont', birthYear: 1890, deathYear: 1965, isAlive: false, photo: '/demo/jean.webp', frameType: 'polaroid', birthPlace: 'Limoges', region: 'Haute-Vienne', profession: t('Menuisier'), nationality: t('Française'), note: t('Patriarche de la famille') },
  { id: 2, firstName: 'Marie', sex: 'female', lastName: 'Martin', nickname: 'Mamie Mimi', birthYear: 1895, deathYear: 1970, isAlive: false, photo: '/demo/marie.webp', frameType: 'round', birthPlace: 'Brive-la-Gaillarde', region: 'Corrèze', profession: t('Couturière'), note: t('Atelier de couture rue du Commerce') },
  { id: 3, firstName: 'Robert', sex: 'male', lastName: 'Dupont', nickname: 'Loulou', birthYear: 1920, deathYear: 1995, isAlive: false, photo: '/demo/robert.webp', frameType: 'rect', birthPlace: 'Limoges', region: 'Haute-Vienne', profession: t('Instituteur'), note: t("A enseigné 35 ans à l'école communale") },
  { id: 4, firstName: 'André', sex: 'male', lastName: 'Dupont', birthYear: 1923, deathYear: 2000, isAlive: false, photo: '/demo/andre.webp', frameType: 'polaroid', birthPlace: 'Limoges', region: 'Haute-Vienne', profession: t('Charpentier') },
  { id: 5, firstName: 'Simone', sex: 'female', lastName: 'Petit', birthYear: 1925, deathYear: 2010, isAlive: false, photo: '/demo/simone.webp', frameType: 'round', birthPlace: 'Guéret', region: 'Creuse', profession: t('Infirmière') },
  { id: 9, firstName: 'Isabelle', sex: 'female', lastName: 'Bernard', birthYear: 1928, isAlive: true, photo: '/demo/isabelle.webp', frameType: 'rect', birthPlace: 'Fort-de-France', region: 'Martinique', profession: t('Sage-femme'), note: t('Doyenne de la famille, vit à Brive') },
  { id: 6, firstName: 'Jacques', sex: 'male', lastName: 'Dupont', birthYear: 1945, deathYear: 2015, isAlive: false, photo: '/demo/jacques.webp', frameType: 'polaroid', birthPlace: 'Limoges', region: 'Haute-Vienne', profession: t('Journaliste'), note: t('Reporter au Populaire du Centre') },
  { id: 7, firstName: 'Philippe', sex: 'male', lastName: 'Dupont', birthYear: 1948, isAlive: true, photo: '/demo/philippe-70.webp', frameType: 'round', birthPlace: 'Limoges', region: 'Haute-Vienne', profession: t('Pharmacien') },
  { id: 8, firstName: 'Sophie', sex: 'female', lastName: 'Dupont', birthYear: 1960, isAlive: true, photo: '/demo/sophie.webp', frameType: 'rect', birthPlace: 'Brive-la-Gaillarde', region: 'Corrèze', profession: t('Architecte'), note: t('Cabinet d’architecture à Bordeaux') },
  { id: 10, firstName: 'Thomas', sex: 'male', lastName: 'Dupont', birthYear: 1962, isAlive: true, photo: '/demo/thomas.webp', frameType: 'polaroid', birthPlace: 'Brive-la-Gaillarde', region: 'Corrèze', profession: t('Vétérinaire') },
  { id: 11, firstName: 'Claire', sex: 'female', lastName: 'Dupont', birthYear: 1955, isAlive: true, photo: '/demo/claire-70.webp', birthPlace: 'Paris', region: 'Ile-de-France', profession: t('Enseignante') },
  { id: 12, firstName: 'Auguste', sex: 'male', lastName: 'Dupont', birthYear: 1862, deathYear: 1931, isAlive: false, photo: '/demo/auguste.webp', frameType: 'polaroid', note: t('Sabotier, père de Jean') },
  { id: 13, firstName: 'Léonie', sex: 'female', lastName: 'Faure', birthYear: 1867, deathYear: 1944, isAlive: false, photo: '/demo/leonie.webp', frameType: 'round', note: t('Mère de Jean') },
  { id: 14, firstName: 'Émile', sex: 'male', lastName: 'Martin', birthYear: 1868, deathYear: 1940, isAlive: false, photo: '/demo/emile.webp', frameType: 'rect', note: t('Cheminot à Brive, père de Marie') },
  { id: 15, firstName: 'Jeanne', sex: 'female', lastName: 'Roche', birthYear: 1872, deathYear: 1951, isAlive: false, photo: '/demo/jeanne.webp', frameType: 'polaroid', note: t('Mère de Marie') },
  { id: 16, firstName: 'Germaine', sex: 'female', lastName: 'Dupont', birthYear: 1894, deathYear: 1978, isAlive: false, photo: '/demo/germaine.webp', frameType: 'round', note: t('Sœur de Jean, porcelainière') },
  { id: 17, firstName: 'Henri', sex: 'male', lastName: 'Lacoste', birthYear: 1891, deathYear: 1962, isAlive: false, photo: '/demo/henri.webp', frameType: 'rect', note: t('Mari de Germaine') },
  { id: 18, firstName: 'Lucien', sex: 'male', lastName: 'Martin', birthYear: 1897, deathYear: 1917, isAlive: false, photo: null, frameType: 'polaroid', note: t('Frère de Marie, mort à la guerre à 20 ans') },
  { id: 19, firstName: 'Gustave', sex: 'male', lastName: 'Bernard', birthYear: 1899, deathYear: 1968, isAlive: false, photo: '/demo/gustave.webp', frameType: 'round', note: t('Pêcheur en Martinique, père d’Isabelle') },
  { id: 20, firstName: 'Eugénie', sex: 'female', lastName: 'Marcelin', birthYear: 1903, deathYear: 1989, isAlive: false, photo: '/demo/eugenie.webp', frameType: 'rect', note: t('Mère d’Isabelle') },
  { id: 21, firstName: 'Paulette', sex: 'female', lastName: 'Lacoste', birthYear: 1922, deathYear: 2008, isAlive: false, photo: '/demo/paulette.webp', frameType: 'polaroid', note: t('Fille de Germaine') },
  { id: 22, firstName: 'Marcel', sex: 'male', lastName: 'Vidal', birthYear: 1919, deathYear: 1990, isAlive: false, photo: '/demo/marcel.webp', frameType: 'round', note: t('Mari de Paulette') },
  { id: 23, firstName: 'Raymond', sex: 'male', lastName: 'Bernard', birthYear: 1931, deathYear: 2012, isAlive: false, photo: '/demo/raymond.webp', frameType: 'rect', note: t('Frère d’Isabelle, resté à Fort-de-France') },
  { id: 25, firstName: 'Pierre', sex: 'male', lastName: 'Lefèvre', birthYear: 1930, deathYear: 2004, isAlive: false, photo: '/demo/pierre.webp', frameType: 'round', note: t('Père de Marc') },
  { id: 26, firstName: 'Denise', sex: 'female', lastName: 'Caron', birthYear: 1933, deathYear: 2019, isAlive: false, photo: '/demo/denise.webp', frameType: 'rect', note: t('Mère de Marc') },
  { id: 27, firstName: 'Marc', sex: 'male', lastName: 'Lefèvre', birthYear: 1958, isAlive: true, photo: '/demo/marc-70.webp', frameType: 'polaroid', note: t('Mari de Sophie, professeur de musique') },
  { id: 28, firstName: 'Brigitte', sex: 'female', lastName: 'Lefèvre', birthYear: 1962, isAlive: true, photo: '/demo/brigitte-70.webp', frameType: 'round', note: t('Sœur de Marc') },
  { id: 29, firstName: 'Monique', sex: 'female', lastName: 'Leroy', birthYear: 1947, isAlive: true, photo: '/demo/monique-70.webp', frameType: 'rect', note: t('Femme de Jacques') },
  { id: 30, firstName: 'Catherine', sex: 'female', lastName: 'Roux', birthYear: 1950, isAlive: true, photo: '/demo/catherine.webp', frameType: 'polaroid', note: t('Femme de Philippe') },
  { id: 31, firstName: 'Hélène', sex: 'female', lastName: 'Morel', birthYear: 1964, isAlive: true, photo: '/demo/helene-70.webp', frameType: 'round', note: t('Femme de Thomas') },
  { id: 32, firstName: 'Bruno', sex: 'male', lastName: 'Fontaine', birthYear: 1953, isAlive: true, photo: '/demo/bruno-70.webp', frameType: 'rect', note: t('Mari de Claire') },
  { id: 33, firstName: 'Alain', sex: 'male', lastName: 'Vidal', birthYear: 1949, isAlive: true, photo: '/demo/alain-70.webp', frameType: 'polaroid', note: t('Fils de Paulette') },
  { id: 34, firstName: 'Nicole', sex: 'female', lastName: 'Blanc', birthYear: 1951, isAlive: true, photo: '/demo/nicole-70.webp', frameType: 'round', note: t('Femme d’Alain') },
  { id: 37, firstName: 'Camille', sex: 'female', lastName: 'Lefèvre', birthYear: 1988, isAlive: true, photo: '/demo/camille.webp', frameType: 'round', note: t('Fille de Sophie, infirmière') },
  { id: 38, firstName: 'Antoine', sex: 'male', lastName: 'Garcia', birthYear: 1986, isAlive: true, photo: '/demo/antoine-peche.webp', frameType: 'rect', note: t('Compagnon de Camille') },
  { id: 39, firstName: 'Hugo', sex: 'male', lastName: 'Lefèvre', birthYear: 1991, isAlive: true, photo: '/demo/hugo.webp', frameType: 'polaroid', note: t('Fils de Sophie, cuisinier') },
  { id: 40, firstName: 'Manon', sex: 'female', lastName: 'Girard', birthYear: 1993, isAlive: true, photo: '/demo/manon.webp', frameType: 'round', note: t('Compagne d’Hugo') },
  { id: 41, firstName: 'Élodie', sex: 'female', lastName: 'Dupont', birthYear: 1992, isAlive: true, photo: '/demo/elodie.webp', frameType: 'rect', note: t('Fille de Thomas') },
  { id: 42, firstName: 'Nicolas', sex: 'male', lastName: 'Dupont', birthYear: 1995, isAlive: true, photo: '/demo/nicolas.webp', frameType: 'polaroid', note: t('Fils de Thomas') },
  { id: 43, firstName: 'Nathalie', sex: 'female', lastName: 'Dupont', birthYear: 1972, isAlive: true, photo: null, frameType: 'round', note: t('Fille de Jacques') },
  { id: 44, firstName: 'Karim', sex: 'male', lastName: 'Haddad', birthYear: 1970, isAlive: true, photo: '/demo/karim.webp', frameType: 'rect', note: t('Mari de Nathalie') },
  { id: 45, firstName: 'Laurent', sex: 'male', lastName: 'Dupont', birthYear: 1975, isAlive: true, photo: '/demo/laurent-photo.webp', frameType: 'polaroid', note: t('Fils de Jacques') },
  { id: 46, firstName: 'Olivier', sex: 'male', lastName: 'Dupont', birthYear: 1978, isAlive: true, photo: '/demo/olivier-peche.webp', frameType: 'round', note: t('Fils de Philippe') },
  { id: 47, firstName: 'Julien', sex: 'male', lastName: 'Fontaine', birthYear: 1983, isAlive: true, photo: '/demo/julien-peche.webp', frameType: 'rect', note: t('Fils de Claire') },
  { id: 48, firstName: 'Céline', sex: 'female', lastName: 'Vidal', birthYear: 1979, isAlive: true, photo: '/demo/celine-jumelles.webp', frameType: 'polaroid', note: t('Fille d’Alain') },
  { id: 49, firstName: 'Louise', sex: 'female', lastName: 'Garcia', birthYear: 2016, isAlive: true, photo: '/demo/louise.webp', frameType: 'round', note: t('Fille de Camille') },
  { id: 50, firstName: 'Gabriel', sex: 'male', lastName: 'Garcia', birthYear: 2019, isAlive: true, photo: '/demo/gabriel.webp', frameType: 'rect', note: t('Fils de Camille') },
  { id: 51, firstName: 'Rose', sex: 'female', lastName: 'Lefèvre', birthYear: 2024, isAlive: true, photo: '/demo/rose.webp', frameType: 'polaroid', note: t('Fille d’Hugo, la petite dernière') },
  { id: 52, firstName: 'Inès', sex: 'female', lastName: 'Haddad', birthYear: 2003, isAlive: true, photo: '/demo/ines.webp', frameType: 'round', note: t('Fille de Nathalie') },
  { id: 53, firstName: 'Adam', sex: 'male', lastName: 'Haddad', birthYear: 2006, isAlive: true, photo: '/demo/adam.webp', frameType: 'rect', note: t('Fils de Nathalie') },
]

export let medias = [
  { id: 'm1', personId: 1, type: 'photo', url: '/demo/souvenir-mariage-1918-thumb.webp', urlHd: '/demo/souvenir-mariage-1918.webp', label: t('Mariage 1918') },
  { id: 'm2', personId: 1, type: 'photo', url: '/demo/souvenir-atelier-thumb.webp', urlHd: '/demo/souvenir-atelier.webp', label: t('Atelier de menuiserie') },
  { id: 'm4', personId: 2, type: 'photo', url: '/demo/souvenir-jeunesse-thumb.webp', urlHd: '/demo/souvenir-jeunesse.webp', label: t('Jeunesse') },
  { id: 'm5', personId: 2, type: 'photo', url: '/demo/souvenir-portrait-famille-thumb.webp', urlHd: '/demo/souvenir-portrait-famille.webp', label: t('Portrait de famille') },
  { id: 'm6', personId: 3, type: 'photo', url: '/demo/souvenir-service-militaire-thumb.webp', urlHd: '/demo/souvenir-service-militaire.webp', label: t('Service militaire') },
  // Actualités Polygoon 1947, CC BY-SA 3.0 NL, voir public/demo/CREDITS.md
  { id: 'm7', personId: 3, type: 'video', url: '/demo/souvenir-mariage-1947.mp4', mimeType: 'video/mp4', label: t('Mariage Simone 1943') },
  { id: 'm8', personId: 3, type: 'photo', url: '/demo/souvenir-annees-70-thumb.webp', urlHd: '/demo/souvenir-annees-70.webp', label: t('Années 70') },
  { id: 'm10', personId: 8, type: 'photo', url: '/demo/souvenir-plan-cabinet-thumb.webp', urlHd: '/demo/souvenir-plan-cabinet.webp', label: t('Plan du cabinet 1985') },
  { id: 'm12', personId: 6, type: 'photo', url: '/demo/souvenir-redaction-thumb.webp', urlHd: '/demo/souvenir-redaction.webp', label: t('En rédaction') },
  { id: 'm13', personId: 12, type: 'photo', url: '/demo/souvenir-sabotiers-thumb.webp', urlHd: '/demo/souvenir-sabotiers.webp', label: t('Les sabotiers au travail') },
  { id: 'm14', personId: 13, type: 'photo', url: '/demo/souvenir-lavoir-thumb.webp', urlHd: '/demo/souvenir-lavoir.webp', label: t('Au lavoir du pont Saint-Étienne') },
  { id: 'm15', personId: 14, type: 'photo', url: '/demo/souvenir-gare-brive-thumb.webp', urlHd: '/demo/souvenir-gare-brive.webp', label: t('La gare de Brive') },
  { id: 'm16', personId: 17, type: 'photo', url: '/demo/souvenir-sortie-usine-thumb.webp', urlHd: '/demo/souvenir-sortie-usine.webp', label: t('La sortie des usines, Limoges') },
  { id: 'm17', personId: 18, type: 'photo', url: '/demo/souvenir-tranchee-thumb.webp', urlHd: '/demo/souvenir-tranchee.webp', label: t('Le poste de secours') },
  { id: 'm18', personId: 1, type: 'photo', url: '/demo/souvenir-lettre-1915-thumb.webp', urlHd: '/demo/souvenir-lettre-1915.webp', label: t('Carte d’un camarade du front') },
  { id: 'm19', personId: 2, type: 'photo', url: '/demo/souvenir-couture-thumb.webp', urlHd: '/demo/souvenir-couture.webp', label: t('L’atelier de couture') },
  { id: 'm20', personId: 3, type: 'photo', url: '/demo/souvenir-classe-1942-thumb.webp', urlHd: '/demo/souvenir-classe-1942.webp', label: t('La classe de garçons') },
  { id: 'm21', personId: 5, type: 'photo', url: '/demo/souvenir-hopital-thumb.webp', urlHd: '/demo/souvenir-hopital.webp', label: t('À l’hôpital, service des enfants') },
  { id: 'm22', personId: 4, type: 'photo', url: '/demo/souvenir-charpente-thumb.webp', urlHd: '/demo/souvenir-charpente.webp', label: t('La charpente') },
  { id: 'm23', personId: 19, type: 'photo', url: '/demo/souvenir-anse-pecheurs-thumb.webp', urlHd: '/demo/souvenir-anse-pecheurs.webp', label: t('L’anse des pêcheurs, Martinique') },
  { id: 'm24', personId: 20, type: 'photo', url: '/demo/souvenir-marche-fdf-thumb.webp', urlHd: '/demo/souvenir-marche-fdf.webp', label: t('Le marché de Fort-de-France') },
  { id: 'm25', personId: 20, type: 'photo', url: '/demo/souvenir-hotel-de-ville-fdf-thumb.webp', urlHd: '/demo/souvenir-hotel-de-ville-fdf.webp', label: t('L’hôtel de ville de Fort-de-France') },
  { id: 'm26', personId: 23, type: 'photo', url: '/demo/souvenir-bibliotheque-schoelcher-thumb.webp', urlHd: '/demo/souvenir-bibliotheque-schoelcher.webp', label: t('Carte postale, bibliothèque Schœlcher') },
  { id: 'm27', personId: 26, type: 'photo', url: '/demo/souvenir-plage-1960-thumb.webp', urlHd: '/demo/souvenir-plage-1960.webp', label: t('Vacances à la mer') },
  { id: 'm28', personId: 22, type: 'photo', url: '/demo/souvenir-avignon-thumb.webp', urlHd: '/demo/souvenir-avignon.webp', label: t('En vacances à Avignon') },
  { id: 'm29', personId: 12, type: 'video', url: '/demo/souvenir-forge-1895.mp4', mimeType: 'video/mp4', label: t('La forge du village (film)') },
  { id: 'm30', personId: 8, type: 'photo', url: '/demo/souvenir-bordeaux-thumb.webp', urlHd: '/demo/souvenir-bordeaux.webp', label: t('Place de la Bourse, Bordeaux') },
  { id: 'm31', personId: 10, type: 'photo', url: '/demo/souvenir-cheval-thumb.webp', urlHd: '/demo/souvenir-cheval.webp', label: t('Visite aux chevaux') },
  { id: 'm32', personId: 39, type: 'photo', url: '/demo/souvenir-cuisine-thumb.webp', urlHd: '/demo/souvenir-cuisine.webp', label: t('Service du soir') },
  { id: 'm33', personId: 31, type: 'photo', url: '/demo/souvenir-sapin-thumb.webp', urlHd: '/demo/souvenir-sapin.webp', label: t('Le sapin de Noël') },
  { id: 'm34', personId: 53, type: 'photo', url: '/demo/souvenir-chien-thumb.webp', urlHd: '/demo/souvenir-chien.webp', label: t('Caramel, le chien de la famille') },
  { id: 'm35', personId: 29, type: 'photo', url: '/demo/souvenir-plage-annees-70-thumb.webp', urlHd: '/demo/souvenir-plage-annees-70.webp', label: t('Vacances à la mer') },
  { id: 'm36', personId: 33, type: 'photo', url: '/demo/souvenir-diapositive-thumb.webp', urlHd: '/demo/souvenir-diapositive.webp', label: t('Une diapositive de famille') },
  { id: 'm37', personId: 27, type: 'audio', url: '/demo/souvenir-gymnopedie.mp3', mimeType: 'audio/mpeg', label: t('Gymnopédie n° 1, enregistrée à la maison') },
  { id: 'm38', personId: 6, type: 'photo', url: '/demo/souvenir-velo-thumb.webp', urlHd: '/demo/souvenir-velo.webp', label: t('La roue du vélo') },
  { id: 'm39', personId: 11, type: 'photo', url: '/demo/souvenir-combi-thumb.webp', urlHd: '/demo/souvenir-combi.webp', label: t('Le combi rouge, été 73') },
  { id: 'm40', personId: 7, type: 'photo', url: '/demo/souvenir-tente-thumb.webp', urlHd: '/demo/souvenir-tente.webp', label: t('Camping au bord de l’eau') },
  { id: 'm41', personId: 33, type: 'photo', url: '/demo/souvenir-barque-thumb.webp', urlHd: '/demo/souvenir-barque.webp', label: t('Un tour en barque') },
  { id: 'm42', personId: 32, type: 'photo', url: '/demo/souvenir-hamac-thumb.webp', urlHd: '/demo/souvenir-hamac.webp', label: t('La sieste') },
  { id: 'm43', personId: 27, type: 'photo', url: '/demo/souvenir-accordeon-thumb.webp', urlHd: '/demo/souvenir-accordeon.webp', label: t('Réparation de l’accordéon') },
  { id: 'm44', personId: 6, type: 'photo', url: '/demo/souvenir-guitare-thumb.webp', urlHd: '/demo/souvenir-guitare.webp', label: t('Guitare sur la place') },
  { id: 'm45', personId: 25, type: 'photo', url: '/demo/souvenir-potager-thumb.webp', urlHd: '/demo/souvenir-potager.webp', label: t('Au potager') },
  { id: 'm46', personId: 28, type: 'photo', url: '/demo/souvenir-ski-thumb.webp', urlHd: '/demo/souvenir-ski.webp', label: t('Première neige') },
  { id: 'm47', personId: 30, type: 'photo', url: '/demo/souvenir-peche-thumb.webp', urlHd: '/demo/souvenir-peche.webp', label: t('Dimanche à la pêche') },
  { id: 'm48', personId: 5, type: 'photo', url: '/demo/souvenir-linge-thumb.webp', urlHd: '/demo/souvenir-linge.webp', label: t('Jour de lessive') },
]

export let unions = [
  { id: 'u1', partner1Id: 1, partner2Id: 2, unionType: 'mariage', startYear: 1918, endYear: null, displayOrder: 1 },
  { id: 'u2', partner1Id: 3, partner2Id: 5, unionType: 'mariage', startYear: 1943, endYear: 1958, displayOrder: 1 },
  { id: 'u3', partner1Id: 3, partner2Id: 9, unionType: 'mariage', startYear: 1959, endYear: null, displayOrder: 2 },
  { id: 'u5', partner1Id: 12, partner2Id: 13, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u6', partner1Id: 14, partner2Id: 15, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u7', partner1Id: 16, partner2Id: 17, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u8', partner1Id: 19, partner2Id: 20, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u9', partner1Id: 21, partner2Id: 22, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u11', partner1Id: 25, partner2Id: 26, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u12', partner1Id: 8, partner2Id: 27, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u13', partner1Id: 6, partner2Id: 29, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u14', partner1Id: 7, partner2Id: 30, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u15', partner1Id: 10, partner2Id: 31, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u16', partner1Id: 11, partner2Id: 32, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u17', partner1Id: 33, partner2Id: 34, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u18', partner1Id: 37, partner2Id: 38, unionType: 'union_libre', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u19', partner1Id: 39, partner2Id: 40, unionType: 'union_libre', startYear: null, endYear: null, displayOrder: 1 },
  { id: 'u20', partner1Id: 43, partner2Id: 44, unionType: 'mariage', startYear: null, endYear: null, displayOrder: 1 },
]

export let filiations = [
  { id: 'f3', childId: 3, unionId: 'u1', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f4', childId: 4, unionId: 'u1', parentId: null, parentageType: 'biologique', displayOrder: 2 },
  { id: 'f6', childId: 6, unionId: 'u2', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f7', childId: 7, unionId: 'u2', parentId: null, parentageType: 'biologique', displayOrder: 2 },
  { id: 'f8', childId: 8, unionId: 'u3', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f10', childId: 10, unionId: 'u3', parentId: null, parentageType: 'biologique', displayOrder: 2 },
  { id: 'f11', childId: 11, unionId: null, parentId: 4, parentageType: 'inconnu', displayOrder: 1 },
  { id: 'f1', childId: 1, unionId: 'u5', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f16', childId: 16, unionId: 'u5', parentId: null, parentageType: 'biologique', displayOrder: 2 },
  { id: 'f2', childId: 2, unionId: 'u6', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f18', childId: 18, unionId: 'u6', parentId: null, parentageType: 'biologique', displayOrder: 2 },
  { id: 'f21', childId: 21, unionId: 'u7', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f9', childId: 9, unionId: 'u8', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f23', childId: 23, unionId: 'u8', parentId: null, parentageType: 'biologique', displayOrder: 2 },
  { id: 'f33', childId: 33, unionId: 'u9', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f27', childId: 27, unionId: 'u11', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f28', childId: 28, unionId: 'u11', parentId: null, parentageType: 'biologique', displayOrder: 2 },
  { id: 'f37', childId: 37, unionId: 'u12', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f39', childId: 39, unionId: 'u12', parentId: null, parentageType: 'biologique', displayOrder: 2 },
  { id: 'f43', childId: 43, unionId: 'u13', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f45', childId: 45, unionId: 'u13', parentId: null, parentageType: 'biologique', displayOrder: 2 },
  { id: 'f46', childId: 46, unionId: 'u14', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f41', childId: 41, unionId: 'u15', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f42', childId: 42, unionId: 'u15', parentId: null, parentageType: 'biologique', displayOrder: 2 },
  { id: 'f47', childId: 47, unionId: 'u16', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f48', childId: 48, unionId: 'u17', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f49', childId: 49, unionId: 'u18', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f50', childId: 50, unionId: 'u18', parentId: null, parentageType: 'biologique', displayOrder: 2 },
  { id: 'f51', childId: 51, unionId: 'u19', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f52', childId: 52, unionId: 'u20', parentId: null, parentageType: 'biologique', displayOrder: 1 },
  { id: 'f53', childId: 53, unionId: 'u20', parentId: null, parentageType: 'biologique', displayOrder: 2 },
]

export let annotations = []

const INITIAL_PERSONS = JSON.parse(JSON.stringify(persons))
const INITIAL_MEDIAS = JSON.parse(JSON.stringify(medias))
const INITIAL_UNIONS = JSON.parse(JSON.stringify(unions))
const INITIAL_FILIATIONS = JSON.parse(JSON.stringify(filiations))

function parseYearFromDate(value) {
  if (!value || typeof value !== 'string') {
    return null
  }

  const year = Number.parseInt(value.slice(0, 4), 10)
  return Number.isFinite(year) ? year : null
}

function pickFrameType(id) {
  const frameTypes = ['round', 'rect', 'polaroid']
  const text = String(id)
  let hash = 0

  for (let i = 0; i < text.length; i += 1) {
    hash += text.charCodeAt(i)
  }

  return frameTypes[hash % frameTypes.length]
}

// Adresse d'un fichier de l'arbre avec le jeton médias (voir utils/mediaToken.js)
function buildProtectedAssetUrl(pathOrUrl, apiBaseUrl, mediaToken, cacheBust = null) {
  let protectedUrl = buildMediaUrl(pathOrUrl, apiBaseUrl, mediaToken)
  if (!protectedUrl) {
    return null
  }

  if (cacheBust !== null && cacheBust !== undefined) {
    const separator = protectedUrl.includes('?') ? '&' : '?'
    protectedUrl = `${protectedUrl}${separator}v=${encodeURIComponent(String(cacheBust))}`
  }

  return protectedUrl
}

function mapRemotePersonToLocal(person, current = null) {
  const birthYear = parseYearFromDate(person?.birthDate)
  const deathYear = parseYearFromDate(person?.deathDate)

  return {
    id: person?.id ?? current?.id,
    // Prénom inconnu = chaîne vide renvoyée par l'API (pas de repli sur l'ancien nom lors d'un rafraîchissement)
    firstName: person ? (person.firstName ?? '') : (current?.firstName ?? ''),
    lastName: person ? (person.lastName ?? '') : (current?.lastName ?? ''),
    birthName: person?.birthName ?? current?.birthName ?? null,
    nickname: person?.nickname ?? null,
    birthYear,
    birthDate: person?.birthDate || current?.birthDate || null,
    birthDatePrecision: person ? (person.birthDatePrecision ?? null) : (current?.birthDatePrecision ?? null),
    deathDate: person?.deathDate || current?.deathDate || null,
    deathDatePrecision: person ? (person.deathDatePrecision ?? null) : (current?.deathDatePrecision ?? null),
    birthDateEnd: person ? (person.birthDateEnd ?? null) : (current?.birthDateEnd ?? null),
    deathDateEnd: person ? (person.deathDateEnd ?? null) : (current?.deathDateEnd ?? null),
    deathYear,
    // Décédé(e) sans date connue (issue #77)
    isDeceased: Boolean(person?.isDeceased) && !deathYear,
    isAlive: !deathYear && !person?.isDeceased,
    // « À vérifier » : la famille n'est pas sûre de cette personne
    toVerify: person ? Boolean(person.toVerify) : Boolean(current?.toVerify),
    frameType: current?.frameType || pickFrameType(person?.id),
    note: person?.notes || null,
    birthPlace: person?.birthPlace || null,
    deathPlace: person?.deathPlace || null,
    region: person?.region || null,
    profession: person?.profession || null,
    nationality: person?.nationality || null,
    // Le serveur renvoie déjà male/female/other/null ; relu ici aussi (anciennes valeurs M/F)
    sex: normalizeSex(person?.sex ?? current?.sex),
    photo: current?.photo || null,
    photoThumb: current?.photoThumb || null,
    avatarFromImmich: person?.avatarFromImmich ?? false,
    avatarCrop: person ? (person.avatarCrop ?? null) : (current?.avatarCrop ?? null),
    // Aperçu flou du portrait pendant son chargement (utils/blurhash.js)
    avatarBlurhash: person ? (person.avatarBlurhash ?? null) : (current?.avatarBlurhash ?? null),
    discreet: person ? Boolean(person.discreet) : Boolean(current?.discreet),
  }
}

// Frise de vie de la démo (onglet Vie), au format de GET /trees/:id/persons/:personId/life. Personnes fictives.
const DEMO_LIFE = {
  3: {
    person: { birthDatePrecision: null, deathPlace: 'Brive-la-Gaillarde', nickname: null },
    unions: [
      { id: 'u2', startDate: '1943-06-12', startPlace: 'Limoges', startDatePrecision: null },
      { id: 'u3', startDate: '1959-01-01', startPlace: 'Brive-la-Gaillarde', startDatePrecision: null },
    ],
    events: [
      { id: 'd1', type: 'birth', sources: t('Registre des naissances de Limoges, acte n° 412') },
      { id: 'd2', type: 'baptism', date: '1920-03-21', place: 'Saint-Michel-des-Lions, Limoges' },
      { id: 'd3', type: 'education', date: '1938-01-01', dateEnd: '1940-01-01', datePrecision: 'from', description: t('École normale d’instituteurs'), place: 'Limoges' },
      { id: 'd4', type: 'military', date: '1940-01-01', dateEnd: '1942-01-01', datePrecision: 'between', notes: t('Affecté au 63e régiment d’infanterie.') },
      { id: 'd5', type: 'marriage', unionId: 'u2', sources: t('Registre des mariages de Limoges') },
      { id: 'd6', type: 'occupation', date: '1946-01-01', dateEnd: '1981-01-01', datePrecision: 'from', description: t('Instituteur à l’école communale'), place: 'Limoges' },
      { id: 'd7', type: 'retirement', date: '1981-01-01' },
    ],
  },
}

export function getDemoLife(personId) {
  return DEMO_LIFE[personId] || null
}

// Remplace des tableaux du graphe. Ne jamais les muter en place (push, splice) : les index par personne
// ci-dessous ne se reconstruisent que quand le tableau change d'identité
export function replaceGraph(next) {
  if (next.persons) persons = next.persons
  if (next.unions) unions = next.unions
  if (next.filiations) filiations = next.filiations
  if (next.medias) medias = next.medias
}

export function resetToDemoData() {
  persons = JSON.parse(JSON.stringify(INITIAL_PERSONS))
  medias = JSON.parse(JSON.stringify(INITIAL_MEDIAS))
  unions = JSON.parse(JSON.stringify(INITIAL_UNIONS))
  filiations = JSON.parse(JSON.stringify(INITIAL_FILIATIONS))
}

// Adresse de l'API et jeton médias du dernier chargement : pour une miniature ajoutée sans recharger l'arbre
let assetContext = { apiBaseUrl: '', mediaToken: '' }

// Miniature arrivée après le chargement (fichier vidéo complété par qui gère l'arbre) : posée sur le souvenir, sans
// recharger l'arbre ni toucher à la fiche ouverte. Renvoie true si le souvenir était là.
export function setMediaThumbnail(mediaId, thumbUrlPath) {
  const thumbUrl = buildProtectedAssetUrl(thumbUrlPath, assetContext.apiBaseUrl, assetContext.mediaToken)
  if (!thumbUrl || !medias.some((media) => media.id === mediaId)) return false
  medias = medias.map((media) => (media.id === mediaId ? { ...media, thumbUrl } : media))
  return true
}

export function loadGraphData(graph, options = {}) {
  const mediaToken = options.mediaToken || ''
  const apiBaseUrl = (options.apiBaseUrl || '').replace(/\/$/, '')
  assetContext = { apiBaseUrl, mediaToken }
  const avatarCacheBust = options.avatarCacheBust ?? null

  const remotePersons = Array.isArray(graph?.persons) ? graph.persons : []
  const remoteUnions = Array.isArray(graph?.unions) ? graph.unions : []
  const remoteFiliations = Array.isArray(graph?.filiations) ? graph.filiations : []
  const remoteMedias = Array.isArray(graph?.medias) ? graph.medias : []
  const remoteAnnotations = Array.isArray(graph?.annotations) ? graph.annotations : []

  persons = remotePersons.map((person) => {
    const localPerson = mapRemotePersonToLocal(person)
    localPerson.photo = buildProtectedAssetUrl(person.avatarUrlPath || null, apiBaseUrl, mediaToken, avatarCacheBust)
    localPerson.photoThumb = buildProtectedAssetUrl(person.avatarThumbUrlPath || null, apiBaseUrl, mediaToken, avatarCacheBust)
    return localPerson
  })

  const personIdSet = new Set(persons.map((person) => person.id))

  unions = remoteUnions
    .map((union, index) => ({
      id: union.id,
      partner1Id: union.partner1PersonId,
      partner2Id: union.partner2PersonId,
      unionType: union.unionType || null,
      startYear: parseYearFromDate(union.startDate),
      endYear: parseYearFromDate(union.endDate),
      endReason: union.endReason || null,
      displayOrder: Number.isFinite(union.displayOrder) ? union.displayOrder : index + 1,
    }))
    .filter((union) => (
      personIdSet.has(union.partner1Id) &&
      personIdSet.has(union.partner2Id)
    ))

  const unionIdSet = new Set(unions.map((union) => union.id))

  const seenUnionChildKey = new Set()
  const seenDirectKey = new Set()
  filiations = remoteFiliations
    .map((filiation, index) => {
      // Union à un seul parent connu (fréquente dans un GEDCOM) : l'union est écartée plus haut, l'enfant
      // est relié directement à ce parent, sinon il flotterait dans l'arbre sans aucun lien
      const viaKeptUnion = filiation.viaUnionId && unionIdSet.has(filiation.viaUnionId)
      return {
        id: filiation.id,
        childId: filiation.childPersonId,
        unionId: viaKeptUnion ? filiation.viaUnionId : null,
        parentId: viaKeptUnion ? null : filiation.parentPersonId,
        parentageType: filiation.parentageType || 'biologique',
        displayOrder: Number.isFinite(filiation.displayOrder) ? filiation.displayOrder : index + 1,
        orderChosen: filiation.orderChosen,
      }
    })
    .filter((filiation) => {
      if (!personIdSet.has(filiation.childId)) {
        return false
      }

      if (!filiation.unionId) {
        if (!filiation.parentId || !personIdSet.has(filiation.parentId)) return false
        const key = `${filiation.parentId}:${filiation.childId}`
        if (seenDirectKey.has(key)) return false
        seenDirectKey.add(key)
        return true
      }

      if (!unionIdSet.has(filiation.unionId)) {
        return false
      }

      const key = `${filiation.unionId}:${filiation.childId}`
      if (seenUnionChildKey.has(key)) {
        return false
      }

      seenUnionChildKey.add(key)
      return true
    })

  medias = remoteMedias
    .filter((media) => personIdSet.has(media.personId))
    .map((media, index) => {
      const mediaUrl = buildProtectedAssetUrl(media.urlPath || '', apiBaseUrl, mediaToken)

      return {
        id: media.id,
        personId: media.personId,
        type: media.type || 'photo',
        url: mediaUrl,
        urlHd: mediaUrl,
        thumbUrl: media.thumbUrlPath ? buildProtectedAssetUrl(media.thumbUrlPath, apiBaseUrl, mediaToken) : null,
        label: media.caption || t('Média {n}', { n: index + 1 }),
        source: media.source || null,
        displayOrder: Number.isFinite(media.displayOrder) ? media.displayOrder : index + 1,
        isFeatured: Boolean(media.isFeatured),
        mimeType: media.mimeType || null,
        blurhash: media.blurhash || null,
        // Personnes identifiées sur le souvenir, point facultatif sur le visage (0 à 1)
        people: (Array.isArray(media.people) ? media.people : [])
          .filter((tag) => personIdSet.has(tag.personId))
          .map((tag) => ({ personId: tag.personId, x: tag.x ?? null, y: tag.y ?? null })),
      }
    })

  annotations = remoteAnnotations.map((ann) => {
    let content = ann.content || ''
    // Annotation photo : l'adresse est reconstruite ici depuis photoPath, le serveur n'en garde aucune
    if (ann.type === 'photo' && content) {
      try {
        const parsed = typeof content === 'string' ? JSON.parse(content) : content
        if (parsed.photoPath) {
          parsed.url = buildProtectedAssetUrl(parsed.photoPath, apiBaseUrl, mediaToken)
          content = JSON.stringify(parsed)
        }
      } catch { /* ignore */ }
    }
    return {
      id: ann.id,
      type: ann.type || 'text',
      x: ann.x ?? 0,
      y: ann.y ?? 0,
      content,
      style: ann.style || {},
      zIndex: ann.zIndex ?? 0,
      createdBy: ann.createdBy || null,
    }
  })
}

// Index par personne, reconstruits quand le tableau est réassigné (les tableaux ne sont jamais
// mutés en place). Appelés pour chaque nœud à chaque frame par la galaxie : un parcours linéaire
// coûterait nœuds × éléments comparaisons par frame sur un grand arbre.
const EMPTY_MEDIAS = []
let mediasIndexSource = null
let mediasByPerson = new Map()

export function getPersonMedias(personId) {
  if (mediasIndexSource !== medias) {
    mediasIndexSource = medias
    mediasByPerson = new Map()
    for (const media of medias) {
      if (!mediasByPerson.has(media.personId)) mediasByPerson.set(media.personId, [])
      mediasByPerson.get(media.personId).push(media)
    }
    for (const list of mediasByPerson.values()) {
      list.sort((a, b) => {
        const aOrder = Number.isFinite(a.displayOrder) ? a.displayOrder : Number.MAX_SAFE_INTEGER
        const bOrder = Number.isFinite(b.displayOrder) ? b.displayOrder : Number.MAX_SAFE_INTEGER
        return aOrder - bOrder
      })
    }
  }
  return mediasByPerson.get(personId) || EMPTY_MEDIAS
}

// Souvenirs des autres où la personne est identifiée (sa fiche les montre après les siens)
let taggedIndexSource = null
let taggedByPerson = new Map()

export function getPersonTaggedMedias(personId) {
  if (taggedIndexSource !== medias) {
    taggedIndexSource = medias
    taggedByPerson = new Map()
    for (const media of medias) {
      for (const tag of media.people || []) {
        if (tag.personId === media.personId) continue
        if (!taggedByPerson.has(tag.personId)) taggedByPerson.set(tag.personId, [])
        taggedByPerson.get(tag.personId).push(media)
      }
    }
  }
  return taggedByPerson.get(personId) || EMPTY_MEDIAS
}

let personsIndexSource = null
let personsById = new Map()

export function getPersonById(personId) {
  if (personsIndexSource !== persons) {
    personsIndexSource = persons
    personsById = new Map(persons.map((person) => [String(person.id), person]))
  }
  return personsById.get(String(personId)) || null
}

export function getParents(personId) {
  const fil = filiations.filter((filiation) => filiation.childId === personId)
  const result = []
  const seenParentIds = new Set()

  for (const filiation of fil) {
    if (filiation.unionId) {
      const union = unions.find((currentUnion) => currentUnion.id === filiation.unionId)
      if (union) {
        const p1 = persons.find((person) => person.id === union.partner1Id)
        const p2 = persons.find((person) => person.id === union.partner2Id)
        if (p1 && !seenParentIds.has(p1.id)) {
          seenParentIds.add(p1.id)
          result.push(p1)
        }

        if (p2 && !seenParentIds.has(p2.id)) {
          seenParentIds.add(p2.id)
          result.push(p2)
        }
      }
    } else if (filiation.parentId) {
      const parent = persons.find((person) => person.id === filiation.parentId)
      if (parent && !seenParentIds.has(parent.id)) {
        seenParentIds.add(parent.id)
        result.push(parent)
      }
    }
  }

  return result
}

export function getChildren(personId) {
  const childIds = new Set()
  const personUnions = unions.filter((union) => union.partner1Id === personId || union.partner2Id === personId)

  for (const union of personUnions) {
    const childrenInUnion = filiations.filter((filiation) => filiation.unionId === union.id)
    childrenInUnion.forEach((filiation) => childIds.add(filiation.childId))
  }

  const directFiliations = filiations.filter((filiation) => filiation.parentId === personId)
  directFiliations.forEach((filiation) => childIds.add(filiation.childId))

  return [...childIds]
    .map((id) => persons.find((person) => person.id === id))
    .filter(Boolean)
    .sort((a, b) => {
      const aYear = Number.isFinite(a.birthYear) ? a.birthYear : Number.MAX_SAFE_INTEGER
      const bYear = Number.isFinite(b.birthYear) ? b.birthYear : Number.MAX_SAFE_INTEGER
      return aYear - bYear
    })
}

export function getPersonUnions(personId) {
  return unions
    .filter((union) => union.partner1Id === personId || union.partner2Id === personId)
    .sort((a, b) => a.displayOrder - b.displayOrder)
}

// ---- Annotations helpers ----

let annotationIdCounter = 0

export function addAnnotation(ann) {
  annotationIdCounter += 1
  const id = ann.id || `local-ann-${annotationIdCounter}`
  const newAnn = { ...ann, id }
  annotations = [...annotations, newAnn]
  return newAnn
}

export function updateAnnotation(id, changes) {
  const index = annotations.findIndex((a) => a.id === id)
  if (index < 0) return null
  const updated = { ...annotations[index], ...changes }
  annotations = [...annotations.slice(0, index), updated, ...annotations.slice(index + 1)]
  return updated
}

export function removeAnnotation(id) {
  annotations = annotations.filter((a) => a.id !== id)
}
