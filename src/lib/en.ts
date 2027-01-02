/**
 * English for the store (ADR-059). Inline texts carry their English next to Arabic and French;
 * this table covers the French labels that live in shared maps (scent families, notes, moods, sizes, seasons…).
 */
import type { Lang } from './i18n';

const EN: Record<string, string> = {
  'Coffrets': 'Gift sets', 'Mes préférences': 'My preferences', 'Signatures de parfumeurs': 'Perfumer signatures', 'Collection LTHR': 'LTHR collection', 'Collection Musk': 'Musk collection', 'Collection Irth': 'Irth collection',
  'Collection Été': 'Summer collection', 'Collection Tobacco': 'Tobacco collection', 'Collection Diamond': 'Diamond collection',
  'Tabac arabe': 'Arabian tobacco', 'Tabac cubain': 'Cuban tobacco', 'Tabac dominicain': 'Dominican tobacco', 'Tabac jamaïcain': 'Jamaican tobacco', 'Tabac mexicain': 'Mexican tobacco', 'Oud blanc': 'White oud', 'Caramel salé': 'Salted caramel', 'Café fumé': 'Smoked coffee', 'Chocolat noir': 'Dark chocolate', 'Vanille Bourbon': 'Bourbon vanilla', 'Amande douce': 'Sweet almond', 'Lait de coco': 'Coconut milk', 'Fleur d’oranger amer': 'Bitter orange blossom', 'Fleurs d’agrumes': 'Citrus blossoms', 'Fleurs françaises': 'French florals', 'Rose marocaine': 'Moroccan rose', 'Jasmin indien': 'Indian jasmine', 'Citron de Sorrente': 'Sorrento lemon', 'Citron d’Italie': 'Italian lemon', 'Gingembre bleu': 'Blue ginger', 'Safran indien': 'Indian saffron', 'Santal indien': 'Indian sandalwood', 'Vétiver d’Haïti': 'Haitian vetiver', 'Encens de Somalie': 'Somali incense', 'Bois précieux': 'Precious woods', 'Bois de bouleau': 'Birch wood', 'Fleur de bouleau': 'Birch flower', 'Baies de genièvre': 'Juniper berries',
  'Raisin noir': 'Black grape', 'Grenade': 'Pomegranate', 'Fraise': 'Strawberry', 'Nectarine': 'Nectarine', 'Fruits rouges': 'Red berries', 'Groseille': 'Redcurrant', 'Gardénia': 'Gardenia', 'Orchidée': 'Orchid',
  'Lilas': 'Lilac', 'Œillet': 'Carnation', 'Petalia': 'Petalia', 'Herbes aromatiques': 'Aromatic herbs', 'Maté': 'Mate', 'Rhum': 'Rum', 'Pin': 'Pine', 'Chêne': 'Oak', 'Myrrhe': 'Myrrh', 'Élémi': 'Elemi', 'Daim': 'Suede',
  'Abricot': 'Apricot', 'Agrumes': 'Citrus', 'Agrumes, marine, musc blanc': 'Citrus, marine, white musk', 'Amande': 'Almond', 'Ambre': 'Amber', 'Ambre gris': 'Ambergris',
  'Ambroxan': 'Ambroxan', 'Ambré': 'Amber', 'Ananas': 'Pineapple', 'Aromatique': 'Aromatic', 'Automne': 'Autumn', 'Aïd': 'Eid', 'Baies': 'Berries', 'Baies roses': 'Pink pepper',
  'Basilic': 'Basil', 'Benjoin': 'Benzoin', 'Bergamote': 'Bergamot', 'Bois': 'Woods', 'Bois ambré': 'Amber woods', 'Boisé': 'Woody', 'Bouleau': 'Birch', 'Bureau': 'Office',
  'Cacao': 'Cocoa', 'Cadeau': 'Gift', 'Cadeau femme': 'Gift for her', 'Cadeau homme': 'Gift for him', 'Café': 'Coffee', 'Cannelle': 'Cinnamon', 'Caramel': 'Caramel',
  'Cardamome': 'Cardamom', 'Cashmeran': 'Cashmeran', 'Cassis': 'Blackcurrant', 'Citron': 'Lemon', 'Citron vert': 'Lime', 'Cuir': 'Leather', 'Cèdre': 'Cedar', 'Cœur': 'Heart',
  'Davana': 'Davana', 'Décant': 'Decant', 'Encens': 'Incense', 'Feuille de violette': 'Violet leaf', 'Figue': 'Fig', 'Flacon': 'Bottle', 'Flacon complet': 'Full bottle',
  'Fleur de cerisier': 'Cherry blossom', 'Fleur d’oranger': 'Orange blossom', 'Fleurs': 'Flowers', 'Fleurs blanches': 'White flowers', 'Floral': 'Floral', 'Fond': 'Base',
  'Fort': 'Strong', 'Framboise': 'Raspberry', 'Fraîcheur': 'Freshness', 'Freesia': 'Freesia', 'Fruits': 'Fruits', 'Fruité': 'Fruity', 'Fève tonka': 'Tonka bean', 'Gaïac': 'Guaiac',
  'Genièvre': 'Juniper', 'Genêt': 'Broom', 'Gingembre': 'Ginger', 'Gourmand': 'Gourmand', 'Guimauve': 'Marshmallow', 'Géranium': 'Geranium', 'Hespéridé': 'Citrus',
  'Hiver': 'Winter', 'Héliotrope': 'Heliotrope', 'Iris': 'Iris', "J'essaie d'abord (échantillon)": 'Try first (sample)', 'Jasmin': 'Jasmine', 'Jour': 'Day',
  'Labdanum': 'Labdanum', 'Lavande': 'Lavender', 'Lierre': 'Ivy', 'Magnolia': 'Magnolia', 'Mandarine': 'Mandarin', 'Mangue': 'Mango', 'Mariage': 'Wedding', 'Marin': 'Marine',
  'Menthe': 'Mint', 'Miel': 'Honey', 'Mimosa': 'Mimosa', 'Mini': 'Mini', 'Modéré': 'Moderate', 'Mousse de chêne': 'Oakmoss', 'Muguet': 'Lily of the valley', 'Musc': 'Musk',
  'Citronnelle': 'Lemongrass', 'Cerise': 'Cherry', 'Litchi': 'Lychee', 'Lys': 'Lily', 'Romarin': 'Rosemary', 'Clou de girofle': 'Clove', 'Piment': 'Chili', 'Résines': 'Resins', 'Notes fumées': 'Smoky notes',
  'Muscade': 'Nutmeg', 'Musqué': 'Musky', 'Narcisse': 'Narcissus', 'Noix de coco': 'Coconut', 'Notes': 'Notes', 'Notes aromatiques': 'Aromatic notes', 'Notes clés': 'Key notes',
  'Notes marines': 'Marine notes', 'Notes sucrées': 'Sweet notes', 'Néroli': 'Neroli', 'Orange': 'Orange', 'Osmanthus': 'Osmanthus', 'Oud': 'Oud', 'Oud, cuir, ambre': 'Oud, leather, amber',
  'Pamplemousse': 'Grapefruit', 'Patchouli': 'Patchouli', 'Petit-grain': 'Petitgrain', 'Peu importe': 'Doesn’t matter', 'Pivoine': 'Peony', 'Poire': 'Pear', 'Poivre': 'Pepper',
  'Pomme': 'Apple', 'Poudre': 'Powder', 'Poudré': 'Powdery', 'Pour moi (femme)': 'For me (woman)', 'Pour moi (homme)': 'For me (man)', 'Praliné': 'Praline', 'Prestige': 'Prestige',
  'Printemps': 'Spring', 'Proche de la peau': 'Close to the skin', 'Prune': 'Plum', 'Pêche': 'Peach', 'Quotidien': 'Everyday', 'Quotidien frais': 'Fresh everyday',
  'Raisin sec': 'Raisin', 'Rendez-vous': 'Date', 'Rhubarbe': 'Rhubarb', 'Rose': 'Rose', 'Rose blanche': 'White rose', 'Rose, fruits, vanille': 'Rose, fruits, vanilla',
  'Résineux': 'Resinous', 'Safran': 'Saffron', 'Santal': 'Sandalwood', 'Sauge': 'Sage', 'Soir': 'Evening', 'Soirée': 'Evening', 'Soirée chic': 'Elegant evening',
  'Séduction': 'Seduction', 'Tabac': 'Tobacco', 'Thé': 'Tea', 'Tilleul': 'Linden', 'Tubéreuse': 'Tuberose', 'Tête': 'Top', 'Vanille': 'Vanilla', 'Vert': 'Green',
  'Violette': 'Violet', 'Vétiver': 'Vetiver', 'Ylang-ylang': 'Ylang-ylang', 'Échantillon': 'Sample', 'Énorme': 'Enormous', 'Épices': 'Spices', 'Épicé': 'Spicy', 'Été': 'Summer',
  'Baume chaud': 'Warm balsam', 'Bois de cachemire': 'Cashmere wood', 'Brise fraîche': 'Fresh breeze', 'Coriandre': 'Coriander', 'Feuilles vertes': 'Green leaves', 'Fleur de tiaré': 'Tiare flower',
};

/** French label → English when the visitor reads in English; any other language gets the label unchanged. */
export function tr<T extends string | undefined | null>(lang: Lang, s: T): T {
  if (lang !== 'en' || !s) return s;
  return (EN[s as string] ?? s) as T;
}
